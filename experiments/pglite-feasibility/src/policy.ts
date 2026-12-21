import { PgParser, unwrapParseResult } from "@supabase/pg-parser";
import type { Node } from "@supabase/pg-parser/17/types";
import { tables } from "./dataset.ts";

export const parser = new PgParser({ version: 17 });

function allow(test: unknown): asserts test {
  if (!test) throw new Error("Outside the supported shop SELECT subset");
}
function names(parts: Node[] = []) {
  return parts.map((p) => ("String" in p ? p.String.sval : "")).join(".");
}

// Traverse only the grammar admitted here. Reject other statements, subqueries,
// utility nodes, locks, arbitrary operators, functions and implicit cross joins.
export async function validate(sql: string) {
  allow(typeof sql === "string" && sql.length > 0 && sql.length <= 8192);
  allow(!/[^\t\n\r -~]|;|--|\/\*|["$\\]|::/.test(sql));
  const parsed = await unwrapParseResult(parser.parse(sql));
  const stmt = parsed.stmts?.[0]?.stmt;
  allow(parsed.stmts?.length === 1 && stmt && "SelectStmt" in stmt);
  const q = stmt.SelectStmt;
  allow(
    q.fromClause?.length === 1 && q.targetList?.length && q.op === "SETOP_NONE",
  );
  allow(
    !q.withClause &&
      !q.intoClause &&
      !q.lockingClause &&
      !q.windowClause &&
      !q.distinctClause &&
      !q.limitOffset &&
      !q.valuesLists &&
      !q.larg &&
      !q.rarg,
  );
  if (q.limitCount)
    allow(
      "A_Const" in q.limitCount &&
        q.limitCount.A_Const.ival &&
        (q.limitCount.A_Const.ival.ival ?? 0) <= 1000 &&
        q.limitOption === "LIMIT_OPTION_COUNT",
    );

  const aliases = new Map<string, string>();
  const links = [
    "orders.customer_id=customers.id",
    "products.category_id=categories.id",
    "order_items.order_id=orders.id",
    "order_items.product_id=products.id",
  ];
  function from(node?: Node): string {
    allow(node && aliases.size < 3);
    if ("RangeVar" in node) {
      const t = node.RangeVar;
      allow(
        !t.catalogname &&
          (!t.schemaname || t.schemaname === "shop") &&
          t.relname &&
          tables.some((name) => name === t.relname) &&
          !t.alias?.colnames,
      );
      const name = t.alias?.aliasname || t.relname;
      allow(!aliases.has(name) && ![...aliases.values()].includes(t.relname));
      aliases.set(name, t.relname);
      return name;
    }
    allow("JoinExpr" in node);
    const j = node.JoinExpr;
    allow(
      j.jointype === "JOIN_INNER" &&
        j.quals &&
        "A_Expr" in j.quals &&
        j.rarg &&
        "RangeVar" in j.rarg &&
        !j.alias &&
        !j.isNatural &&
        !j.usingClause,
    );
    from(j.larg);
    const right = from(j.rarg);
    const e = j.quals.A_Expr;
    allow(e.kind === "AEXPR_OP" && names(e.name) === "=");
    const keys = [e.lexpr, e.rexpr].map((column) => {
      allow(
        column &&
          "ColumnRef" in column &&
          column.ColumnRef.fields?.length === 2,
      );
      return names(column.ColumnRef.fields).split(".");
    });
    allow(keys.some(([alias]) => alias === right));
    const pair = keys.map(([alias, field]) => aliases.get(alias) + "." + field);
    allow(
      links.includes(pair.join("=")) ||
        links.includes(pair.reverse().join("=")),
    );
    return right;
  }
  from(q.fromClause[0]);

  let budget = 240;
  function expr(node: Node | undefined, depth = 0): void {
    allow(node && --budget >= 0 && depth <= 24);
    const next = (child?: Node) => expr(child, depth + 1);
    if ("A_Const" in node) return;
    if ("ColumnRef" in node) {
      allow(node.ColumnRef.fields && node.ColumnRef.fields.length <= 2);
      return;
    }
    if ("NullTest" in node) return next(node.NullTest.arg);
    if ("BoolExpr" in node) return node.BoolExpr.args?.forEach(next);
    if ("FuncCall" in node) {
      const f = node.FuncCall;
      allow(
        ["count", "sum", "min", "max", "avg", "pg_catalog.extract"].includes(
          names(f.funcname),
        ) &&
          !f.over &&
          !f.agg_order &&
          !f.agg_filter &&
          !f.func_variadic &&
          !f.agg_within_group,
      );
      return f.args?.forEach(next);
    }
    allow("A_Expr" in node);
    const e = node.A_Expr;
    next(e.lexpr);
    if (e.kind === "AEXPR_BETWEEN") {
      allow(e.rexpr && "List" in e.rexpr);
      return e.rexpr.List.items?.forEach(next);
    }
    allow(
      e.kind === "AEXPR_OP" &&
        ["=", "<>", "<", ">", "<=", ">="].includes(names(e.name)),
    );
    next(e.rexpr);
  }
  for (const t of q.targetList) {
    allow("ResTarget" in t && !t.ResTarget.indirection);
    expr(t.ResTarget.val);
  }
  if (q.whereClause) expr(q.whereClause);
  if (q.havingClause) expr(q.havingClause);
  for (const g of q.groupClause ?? []) expr(g);
  for (const s of q.sortClause ?? []) {
    allow("SortBy" in s && !s.SortBy.useOp);
    expr(s.SortBy.node);
  }
}
