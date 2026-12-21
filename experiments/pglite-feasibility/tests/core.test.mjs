import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { validate } from "../src/policy.ts";
import { equivalent, compare, stats } from "../src/bench.ts";
import { prepare, fingerprints, generate } from "../src/dataset.ts";
import { adapt, analyze } from "../src/plan.ts";
import { examples, errors } from "./queries.mjs";

test("parser admits examples and rejects outside the closed subset", async () => {
  for (const sql of Object.values(examples)) await validate(sql);
  for (const sql of [
    errors.table,
    errors.syntax,
    ...Object.values(errors).slice(4),
    "SELECT * INTO t FROM orders",
    "SELECT * FROM products, orders",
    "SELECT id FROM orders UNION SELECT id FROM products",
    "SELECT count(*) FILTER (WHERE true) FROM orders",
    "SELECT * FROM orders WHERE EXISTS (SELECT 1 FROM orders)",
    "SELECT * FROM orders o JOIN customers c ON c.id=c.id",
    "SELECT active::text FROM customers",
    "SELECT id FROM orders LIMIT 2000",
    "WITH t AS (DELETE FROM orders) SELECT * FROM orders",
  ])
    await assert.rejects(validate(sql), undefined, sql.slice(0, 80));
  assert.throws(() => generate("invalid"));
});

test("duplicate multiplicity, order, NULL, positional OIDs and exact values", () => {
  const a = {
    types: [25, 1700],
    rows: [
      [null, "1.10"],
      [null, "1.10"],
      ["null", "1.10"],
    ],
  };
  const b = { ...a, rows: a.rows.toReversed() };
  assert(equivalent(a, b));
  assert(!equivalent(a, b, true));
  assert(!equivalent(a, { ...b, rows: [b.rows[0], b.rows[0], b.rows[1]] }));
  assert(!equivalent(a, { ...b, types: [1700, 25] }));
  assert(
    !equivalent(a, { ...b, rows: [...b.rows.slice(0, 2), [null, "1.11"]] }),
  );
  assert.deepEqual(stats([3, 1, 4, 2]), {
    median: 2.5,
    iqr: 1.5,
    min: 1,
    max: 4,
  });
  assert.throws(() => adapt({}, "actual", "small"));
});

test("independent shop builds, live plans, controlled DDL and mismatch", async (t) => {
  let previous;
  for (let i = 0; i < 2; i++) {
    const db = await PGlite.create();
    try {
      const meta = await prepare(db, "small");
      assert.equal(meta.rows, 10400);
      const digest = await fingerprints(db);
      if (previous) assert.deepEqual(previous, digest);
      previous = digest;
      if (i) continue;
      const r = await analyze(db, examples.multi, "small", true);
      assert.equal(r.rows.length, 25);
      assert.equal(r.estimated.normalized.execution_ms, null);
      assert(r.actual.operations.includes("Aggregate"));
      assert(
        r.actual.operations.some(
          (x) => x.includes("Join") || x === "Nested Loop",
        ),
      );
      assert.equal(r.actual.normalized.root.children[0].parent, "0");
      assert.equal(r.unbufferedOption.Plan["Actual Rows"], 25);
      const open = (loadDataDir) => PGlite.create({ loadDataDir });
      for (const key of ["B", "mismatch"]) {
        const result = await compare(db, open, "small", key);
        assert(result.cleanupVerified);
        assert.equal(result.equal, key === "B");
        assert.equal(result.measured?.length, key === "B" ? 20 : undefined);
        if (key === "B") assert(result.index.bytes > 0);
      }
    } finally {
      await db.close();
    }
  }
});
