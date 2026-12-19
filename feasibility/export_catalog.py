"""Trusted, read-only export for the API. Never mounted into the API container."""
import json

from psycopg import sql
from psycopg.rows import dict_row

from .database import TABLES
from .datasets.generator import SCALES
from .provision import admin, exclusive


def snapshot():
    with exclusive():
        return read_catalog("baseline")


def read_catalog(target):
    """Caller holds the provisioning lock."""
    tables = []
    with admin(target) as conn, conn.transaction():
        conn.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY")
        with conn.cursor(row_factory=dict_row) as cur:
            for name in TABLES:
                relation = f"shop.{name}"
                table = cur.execute("""
                    SELECT relname AS name, reltuples AS estimated_rows, relpages AS pages
                    FROM pg_class WHERE oid = %s::regclass
                """, (relation,)).fetchone()
                table["rows"] = conn.execute(sql.SQL("SELECT count(*) FROM shop.{}")
                                              .format(sql.Identifier(name))).fetchone()[0]
                table["columns"] = cur.execute("""
                    SELECT a.attname AS name, format_type(a.atttypid, a.atttypmod) AS type,
                           NOT a.attnotnull AS nullable, a.atttypid AS type_oid,
                           EXISTS (SELECT FROM pg_index i WHERE i.indrelid=a.attrelid
                             AND i.indisprimary AND a.attnum=ANY(i.indkey)) AS primary_key
                    FROM pg_attribute a WHERE a.attrelid=%s::regclass
                      AND a.attnum>0 AND NOT a.attisdropped ORDER BY a.attnum
                """, (relation,)).fetchall()
                table["foreign_keys"] = cur.execute("""
                    SELECT a.attname AS "column", r.relname AS target_table,
                           b.attname AS target_column
                    FROM pg_constraint c JOIN pg_class r ON r.oid=c.confrelid
                    CROSS JOIN LATERAL unnest(c.conkey, c.confkey) k(src,dst)
                    JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=k.src
                    JOIN pg_attribute b ON b.attrelid=r.oid AND b.attnum=k.dst
                    WHERE c.contype='f' AND c.conrelid=%s::regclass ORDER BY a.attnum
                """, (relation,)).fetchall()
                table["indexes"] = cur.execute("""
                    SELECT x.relname AS name, pg_get_indexdef(x.oid) AS definition,
                           m.amname='btree' AND i.indisvalid AND i.indpred IS NULL
                               AND i.indexprs IS NULL AS plain_btree,
                           ARRAY(SELECT a.attname FROM unnest(i.indkey) WITH ORDINALITY k(num,ord)
                             JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=k.num
                             WHERE k.ord<=i.indnkeyatts ORDER BY k.ord) AS keys
                    FROM pg_index i JOIN pg_class x ON x.oid=i.indexrelid
                    JOIN pg_am m ON x.relam=m.oid WHERE i.indrelid=%s::regclass ORDER BY x.relname
                """, (relation,)).fetchall()
                tables.append(table)
    counts = {t["name"]: t["rows"] for t in tables}
    scale = next(key for key, size in SCALES.items() if size == counts["customers"])
    return dict(dataset_id=scale, version=1, tables=tables)


if __name__ == "__main__":
    print(json.dumps(snapshot()))
