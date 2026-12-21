import type {
  Analysis,
  PlanNode,
  Mode,
} from "../../../frontend/src/types/api.ts";
import type { PGlite, Transaction } from "@electric-sql/pglite";
import { validate } from "./policy.ts";

const known = new Set([
  "Seq Scan",
  "Index Scan",
  "Index Only Scan",
  "Bitmap Index Scan",
  "Bitmap Heap Scan",
  "Nested Loop",
  "Hash Join",
  "Merge Join",
  "Sort",
  "Incremental Sort",
  "Aggregate",
  "HashAggregate",
  "GroupAggregate",
]);

type RawNode = Partial<Omit<PlanNode, "children" | "id" | "parent">> & {
  Plans?: RawNode[];
};
type Raw = {
  Plan: RawNode;
  "Planning Time"?: number;
  "Execution Time"?: number;
};

export function adapt(raw: Raw, mode: Mode, scale: string): Analysis {
  const operations = new Set<string>();
  function visit(node: RawNode, id: string, parent: string | null): PlanNode {
    if (!node || typeof node["Node Type"] !== "string")
      throw new Error("Missing plan node");
    if (known.has(node["Node Type"])) operations.add(node["Node Type"]);
    const { Plans = [], ...fields } = node;
    return {
      "Relation Name": null,
      "Index Name": null,
      "Total Cost": null,
      "Startup Cost": null,
      "Plan Rows": null,
      "Actual Rows": null,
      "Actual Loops": null,
      "Actual Total Time": null,
      "Shared Hit Blocks": null,
      "Shared Read Blocks": null,
      "Temp Read Blocks": null,
      "Temp Written Blocks": null,
      Filter: null,
      "Hash Cond": null,
      "Index Cond": null,
      "Rows Removed by Filter": null,
      "Rows Removed by Join Filter": null,
      "Actual Startup Time": null,
      "Merge Cond": null,
      "Join Filter": null,
      "Recheck Cond": null,
      "Sort Key": null,
      Strategy: null,
      ...fields,
      "Node Type": node["Node Type"],
      id,
      parent,
      children: Plans.map((c, i) => visit(c, id + "." + i, id)),
    };
  }
  const root = visit(raw.Plan, "0", null);
  return {
    mode,
    source: "PostgreSQL",
    dataset_id: "browser-" + scale,
    raw,
    normalized: {
      root,
      planning_ms: raw["Planning Time"] ?? null,
      execution_ms: raw["Execution Time"] ?? null,
    },
    operations: [...operations].sort(),
    recommendations: [],
  };
}

const options = {
  estimated: "FORMAT JSON",
  analyze: "ANALYZE, FORMAT JSON",
  actual: "ANALYZE, BUFFERS, FORMAT JSON",
  trial: "ANALYZE, BUFFERS, TIMING OFF, FORMAT JSON",
};
export async function explain(
  db: Transaction | PGlite,
  sql: string,
  mode: keyof typeof options,
) {
  const { rows } = await db.query<{ "QUERY PLAN": Raw[] }>(
    `EXPLAIN (${options[mode]}) ${sql}`,
  );
  const raw = rows[0]?.["QUERY PLAN"]?.[0];
  if (!raw?.Plan) throw new Error("Expected one PostgreSQL JSON plan");
  return raw;
}

export const reader = `SET TRANSACTION READ ONLY;
  SET LOCAL ROLE viewer;
  SET LOCAL search_path = pg_catalog,shop;
  SET LOCAL work_mem='4MB';
  SET LOCAL statement_timeout='3000ms';`;

export async function analyze(
  db: PGlite,
  sql: string,
  scale: string,
  plain = false,
) {
  await validate(sql);
  return db.transaction(async (tx) => {
    await tx.exec(reader);
    const estimated = adapt(
      await explain(tx, sql, "estimated"),
      "estimated",
      scale,
    );
    const actual = adapt(await explain(tx, sql, "actual"), "actual", scale);
    const unbufferedOption = plain
      ? await explain(tx, sql, "analyze")
      : undefined;
    // Cap result materialization independently. Both plans profile the original SQL.
    const result = await tx.query(
      `SELECT * FROM (${sql}) AS sample LIMIT 100`,
      [],
      { rowMode: "array" },
    );
    return {
      estimated,
      actual,
      unbufferedOption,
      fields: result.fields,
      rows: result.rows,
    };
  });
}
