import type { PGlite, Transaction } from "@electric-sql/pglite";
import { fingerprints, inspect, type Scale } from "./dataset.ts";
import { explain, reader } from "./plan.ts";

const year =
  "SELECT id, created_on FROM shop.orders WHERE EXTRACT(YEAR FROM created_on) = 2023";
const cases = {
  A: {
    sql: "SELECT id, amount FROM shop.orders WHERE customer_id = 814",
    ddl: "CREATE INDEX candidate_key ON shop.orders(customer_id)",
  },
  B: {
    sql: "SELECT id FROM shop.orders WHERE status = 'paid'",
    ddl: "CREATE INDEX candidate_key ON shop.orders(status)",
  },
  C: {
    sql: year,
    rewrite:
      "SELECT id, created_on FROM shop.orders WHERE created_on >= '2023-01-01' AND created_on < '2024-01-01'",
  },
  mismatch: {
    sql: year,
    rewrite:
      "SELECT id, created_on FROM shop.orders WHERE created_on >= '2022-01-01' AND created_on < '2023-01-01'",
  },
};
export type Case = keyof typeof cases;
const now = () => performance.now();
const textOids = [16, 20, 21, 23, 25, 1043, 1082, 1700];
type Result = { types: number[]; rows: (string | null)[][] };
export function equivalent(a: Result, b: Result, ordered = false) {
  if (
    a.rows.length !== b.rows.length ||
    JSON.stringify(a.types) !== JSON.stringify(b.types)
  )
    return false;
  if (!a.types.every((t) => textOids.includes(t)))
    throw new Error("Unsupported comparison type");
  const keys = (r: Result) => {
    const k = r.rows.map((row) => JSON.stringify(row));
    return ordered ? k : k.sort();
  };
  const left = keys(a),
    right = keys(b);
  return left.every((v, i) => v === right[i]);
}

// Trusted SELECTs above are bounded by orders cardinality. Text format preserves
// exact decimal, integer and date values. Objects keyed by column name would lose duplicates.
async function capture(tx: Transaction, sql: string) {
  const estimated = await explain(tx, sql, "estimated");
  const actual = await explain(tx, sql, "actual");
  const start = now();
  const result = await tx.query<(string | null)[]>(sql, [], {
    rowMode: "array",
    parsers: Object.fromEntries(textOids.map((oid) => [oid, (v: string) => v])),
  });
  const data = {
    types: result.fields.map((f) => f.dataTypeID),
    rows: result.rows,
  };
  if (data.rows.length > 20000)
    throw new Error("Comparison row limit exceeded");
  return { estimated, actual, data, collectionMs: now() - start };
}

export function stats(input: number[]) {
  const values = [...input].sort((a, b) => a - b);
  function q(p: number) {
    const i = p * (values.length - 1),
      j = Math.floor(i);
    return values[j] + (i - j) * (values[Math.ceil(i)] - values[j]);
  }
  return {
    median: q(0.5),
    iqr: q(0.75) - q(0.25),
    min: values[0],
    max: values.at(-1),
  };
}

async function trial(tx: Transaction, sql: string) {
  const start = now();
  const plan = await explain(tx, sql, "trial");
  const ms = plan["Execution Time"];
  if (ms == null) throw new Error("No trial clock");
  return {
    ms,
    wallMs: now() - start,
    planningMs: plan["Planning Time"],
    hits: plan.Plan["Shared Hit Blocks"],
    reads: plan.Plan["Shared Read Blocks"],
    tempReads: plan.Plan["Temp Read Blocks"],
    tempWrites: plan.Plan["Temp Written Blocks"],
  };
}

async function pairs(
  a: Transaction,
  b: Transaction,
  sql: string,
  other: string,
  n: number,
) {
  const results = [];
  for (let i = 0; i < n; i++) {
    const order = i % 2 ? "BA" : "AB";
    const first = order === "AB" ? await trial(a, sql) : await trial(b, other);
    const second = order === "AB" ? await trial(b, other) : await trial(a, sql);
    results.push({
      order,
      base: i % 2 ? second : first,
      candidate: i % 2 ? first : second,
    });
  }
  return results;
}

export function summarize(p: Awaited<ReturnType<typeof pairs>>) {
  const base = stats(p.map((t) => t.base.ms)),
    candidate = stats(p.map((t) => t.candidate.ms));
  const wins = p.filter((t) => t.base.ms > t.candidate.ms).length;
  const losses = p.filter((t) => t.base.ms < t.candidate.ms).length;
  const delta = candidate.median - base.median;
  const percent = base.median ? (100 * delta) / base.median : null;
  const enough =
    base.median > 0 &&
    candidate.median > 0 &&
    p.length === 20 &&
    percent !== null &&
    Math.abs(percent) >= 10 &&
    Math.abs(delta) > 1;
  const threshold =
    enough && wins >= 16 && delta < 0
      ? "improvement"
      : enough && losses >= 16 && delta > 0
        ? "regression"
        : "inconclusive";
  return {
    base,
    candidate,
    delta,
    percent,
    wins,
    losses,
    ties: p.length - wins - losses,
    threshold,
  };
}

export async function clone(
  db: PGlite,
  open: (data: Blob) => Promise<PGlite>,
  scale: Scale,
) {
  if (scale === "standard") throw new Error("No clone at standard scale");
  const start = now();
  const dump = await db.dumpDataDir("gzip");
  const dumped = now();
  const copy = await open(dump);
  const loaded = now();
  try {
    await copy.exec("SET search_path=shop");
    const manifest = await inspect(copy, scale);
    const hashes = await fingerprints(copy);
    if (
      JSON.stringify(hashes) !== JSON.stringify(await fingerprints(db)) ||
      JSON.stringify(manifest) !== JSON.stringify(await inspect(db, scale))
    )
      throw new Error("Snapshot differs");
    return {
      copy,
      snapshot: {
        bytes: dump.size,
        dumpMs: dumped - start,
        loadMs: loaded - dumped,
        manifest,
        hashes,
      },
    };
  } catch (error) {
    await copy.close();
    throw error;
  }
}

export async function compare(
  db: PGlite,
  open: (data: Blob) => Promise<PGlite>,
  scale: Scale,
  key: Case,
) {
  if (!Object.hasOwn(cases, key)) throw new Error("Unknown comparison");
  const spec =
    key === "A" && scale === "small"
      ? {
          ...cases.A,
          sql: "SELECT id, amount FROM shop.orders WHERE customer_id = 17",
        }
      : cases[key];
  const other = "rewrite" in spec ? spec.rewrite : spec.sql;
  const { copy, snapshot } = await clone(db, open, scale);
  try {
    const experiment = await db.transaction(async (a) => {
      await a.exec(reader);
      const baseline = await capture(a, spec.sql);
      let index = null;
      if ("ddl" in spec) {
        const start = now();
        await copy.exec(spec.ddl);
        const buildMs = now() - start;
        const { rows } = await copy.query<{ bytes: number }>(
          "SELECT pg_relation_size('shop.candidate_key')::int AS bytes",
        );
        index = { ddl: spec.ddl, buildMs, bytes: rows[0].bytes };
      }
      return copy.transaction(async (b) => {
        await b.exec(reader);
        const candidate = await capture(b, other);
        const start = now();
        const equal = equivalent(baseline.data, candidate.data);
        const common = {
          key,
          sql: spec.sql,
          other,
          index,
          baseline,
          candidate,
          equal,
          comparisonMs: now() - start,
        };
        if (!equal) return { ...common, outcome: "rejected" as const };
        const warmups = await pairs(a, b, spec.sql, other, 3);
        const measured = await pairs(a, b, spec.sql, other, 20);
        return {
          ...common,
          outcome: "measured" as const,
          warmups,
          measured,
          summary: summarize(measured),
        };
      });
    });
    if ("ddl" in spec) await copy.exec("DROP INDEX shop.candidate_key");
    for (const state of [db, copy]) {
      if (
        JSON.stringify(await inspect(state, scale)) !==
          JSON.stringify(snapshot.manifest) ||
        JSON.stringify(await fingerprints(state)) !==
          JSON.stringify(snapshot.hashes)
      )
        throw new Error("Cleanup mismatch");
    }
    return { ...experiment, snapshot, cleanupVerified: true };
  } finally {
    await copy.close();
  }
}
