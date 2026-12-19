OPERATIONS = {"Seq Scan", "Index Scan", "Index Only Scan", "Bitmap Index Scan",
              "Bitmap Heap Scan", "Nested Loop", "Hash Join", "Merge Join",
              "Sort", "Incremental Sort", "Aggregate", "GroupAggregate", "HashAggregate"}


def walk(node):
    yield node
    for child in node["children"]:
        yield from walk(child)


def operations(plan):
    return sorted({n["Node Type"] for n in walk(plan["root"])} & OPERATIONS)
