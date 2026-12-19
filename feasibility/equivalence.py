"""Compare complete, bounded typed rows, never a prefix or digest."""
from collections import Counter
from time import monotonic

import psycopg

from .sql_validation import Unsupported, validate

ROWS = 100_000
BYTES = 16 * 1024 * 1024
TYPES = {16, 20, 21, 23, 25, 1043, 1082, 1700}


class Exhausted(Exception):
    pass


def collect(conn, query, row_limit=ROWS, byte_limit=BYTES):
    if not (0 <= row_limit <= ROWS and 0 <= byte_limit <= BYTES):
        raise ValueError("collection bounds may only be tightened")
    deadline = monotonic() + 15
    ordered = bool(validate(query).args.get("order"))
    rows, size = [], 0
    with conn.cursor(name="bounded") as cursor:
        cursor.execute(query)
        schema = tuple(c.type_code for c in cursor.description)
        if not set(schema) <= TYPES:
            raise Unsupported("result type")
        while batch := cursor.fetchmany(min(128, row_limit + 1 - len(rows))):
            if monotonic() > deadline:
                raise Exhausted
            for i, row in enumerate(batch):
                # Text protocol DataRow payload: field count, lengths (including NULL), values.
                size += 2 + 4 * len(row) + sum(
                    len(cursor.pgresult.get_value(i, j) or b"") for j in range(len(row)))
                if len(rows) >= row_limit or size > byte_limit:
                    raise Exhausted
                rows.append(row)
    return schema, ordered, rows, size


def compare(left, right, original, candidate, **limits):
    try:
        a, ordered, x, sx = collect(left, original, **limits)
        b, other_order, y, sy = collect(right, candidate, **limits)
    except Unsupported:
        return {"status": "unsupported"}
    except (Exhausted, psycopg.Error, OverflowError) as error:
        return {"status": "inconclusive", "reason": type(error).__name__}
    if a != b or ordered != other_order:
        return {"status": "unsupported"}
    same = x == y if ordered else Counter(x) == Counter(y)
    return {"status": "equivalent_on_dataset" if same else "different",
            "ordered": ordered, "types": a, "rows": [len(x), len(y)], "bytes": [sx, sy]}


def except_all(conn, original, candidate):
    """Supplementary check for already bounded, compatible unordered SELECTs."""
    for query in (original, candidate):
        if validate(query).args.get("order"):
            raise Unsupported("EXCEPT ALL ignores ordering")
    stmt = f"""WITH a AS ({original}), b AS ({candidate})
          SELECT NOT EXISTS ((TABLE a EXCEPT ALL TABLE b) UNION ALL
                             (TABLE b EXCEPT ALL TABLE a))"""
    return conn.execute(stmt, prepare=True).fetchone()[0]
