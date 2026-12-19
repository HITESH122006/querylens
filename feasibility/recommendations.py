from sqlglot import exp

from .plan_analyzer import walk
from .sql_validation import validate


def recommend(query, plan, indexes):
    """indexes maps relation names to plain, valid, non-partial B-tree key tuples."""
    tree = validate(query)
    where = tree.args.get("where")
    single = not tree.args.get("joins") and not tree.find(exp.Subquery)
    eq = where.this if where and type(where.this) is exp.EQ and single else None
    column = (eq.left.name.lower() if eq and type(eq.left) is exp.Column
              and type(eq.right) is exp.Literal else None)
    results = []
    # Under LIMIT a child may stop long before consuming its estimated rows.
    if tree.args.get("limit"):
        return results

    def add(rule, node, reason, action, condition, caveat, tradeoff=None):
        results.append(dict(rule=rule, node=node["id"], evidence={
            k: node[k] for k in ("Relation Name", "Filter", "Plan Rows", "Actual Rows",
                                 "Actual Loops", "Rows Removed by Filter")},
            explanation=reason, action=action, preconditions=condition, limitations=caveat,
            tradeoff=tradeoff, status="unverified"))

    for node in walk(plan["root"]):
        rows, estimate = node["Actual Rows"], node["Plan Rows"]
        if not node["Actual Loops"] or rows is None or node["Parallel Aware"]:
            continue
        if estimate is not None and max(rows, estimate) >= 100 and (
                max(rows, estimate) >= 10 * max(1, min(rows, estimate))):
            add("CARD01", node, "Per-loop estimate differs by at least tenfold.",
                "Inspect statistics and cross-column correlation.", "Representative data",
                "Rounded per-loop averages can hide skew.")
        table = node["Relation Name"]
        if not column or table != tree.args["from_"].this.name.lower():
            continue
        present = [key for key in indexes.get(table, []) if key[0] == column]
        if present:
            add("DUP01", node, f"Existing leading key {present[0]}.",
                "Inspect the existing index before adding another.", "Compatible operator class",
                "A prefix match need not cover the query.", "Duplicate indexes amplify writes.")
            results[-1]["evidence"]["index_keys"] = present
        removed = node["Rows Removed by Filter"]
        if node["Node Type"] != "Seq Scan" or removed is None or rows + removed < 1000:
            continue
        if rows <= .05 * (rows + removed) and not present:
            add("SCAN01", node, "At most 5% of examined rows passed the equality filter.",
                f"Benchmark a B-tree on {table}({column}).", "Selective equality on a plain column",
                "Heap access and cache state affect the benefit.", "Consumes disk and slows writes.")
        elif rows >= .5 * (rows + removed):
            add("BROAD01", node, "At least half of examined rows qualify.",
                "Retain the scan as a control.", "Representative filter value",
                "Other values or covering indexes can behave differently.",
                "An unused index still costs storage and writes.")
    return results
