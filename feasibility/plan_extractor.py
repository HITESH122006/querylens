from .sql_validation import validate

OPTIONS = {
    "estimated": "FORMAT JSON",
    "profile": "ANALYZE, BUFFERS, TIMING ON, FORMAT JSON",
    "trial": "ANALYZE, BUFFERS, TIMING OFF, FORMAT JSON",
}
FIELDS = (
    "Node Type", "Parent Relationship", "Relation Name", "Index Name", "Startup Cost",
    "Total Cost", "Plan Rows", "Actual Rows", "Actual Loops", "Actual Startup Time",
    "Actual Total Time", "Rows Removed by Filter", "Rows Removed by Join Filter",
    "Shared Hit Blocks", "Shared Read Blocks", "Temp Read Blocks", "Temp Written Blocks",
    "Filter", "Hash Cond", "Merge Cond", "Join Filter", "Index Cond", "Recheck Cond",
    "Sort Key", "Strategy", "Parallel Aware", "Workers Planned", "Workers Launched",
)


def explain(conn, query, mode="estimated"):
    validate(query)
    # Extended protocol also disallows multiple statements. PostgreSQL parses the original.
    return conn.execute(f"EXPLAIN ({OPTIONS[mode]}) {query}", prepare=True).fetchone()[0][0]


def normalize(raw):
    def visit(node, key, parent):
        return {
            "id": key, "parent": parent, **{k: node.get(k) for k in FIELDS},
            "children": [visit(child, f"{key}.{i}", key)
                         for i, child in enumerate(node.get("Plans", []))],
        }
    return {"planning_ms": raw.get("Planning Time"), "execution_ms": raw.get("Execution Time"),
            "root": visit(raw["Plan"], "0", None)}
