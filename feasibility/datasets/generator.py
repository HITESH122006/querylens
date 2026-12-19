"""Deterministic server-side synthetic data, no external data sources."""
import argparse
import hashlib
import json
from pathlib import Path

from psycopg import sql

from ..database import TABLES, TARGETS
from ..provision import admin, clone, exclusive, protect_source, restrict

SEED = 20261219
SCALES = {"small": 1000, "standard": 10000}
SCHEMA = Path(__file__).with_name("schema.sql")


def manifest(target):
    tables = {}
    with admin(target) as conn:
        for table in TABLES:
            digest = hashlib.sha256()
            stmt = sql.SQL("COPY (SELECT * FROM shop.{} ORDER BY id) TO STDOUT").format(
                sql.Identifier(table))
            with conn.cursor().copy(stmt) as stream:
                for line in stream:
                    digest.update(line)
            count = conn.execute(sql.SQL("SELECT count(*) FROM shop.{}").format(
                sql.Identifier(table))).fetchone()[0]
            tables[table] = {"rows": count, "sha256": digest.hexdigest()}
        indexes = conn.execute("""SELECT indexdef FROM pg_indexes
                                  WHERE schemaname='shop' ORDER BY indexname""").fetchall()
        return dict(seed=SEED, schema_version=1, tables=tables,
                    schema_sha256=hashlib.sha256(SCHEMA.read_bytes()).hexdigest(),
                    indexes=[row[0] for row in indexes])


def generate(cluster, scale):
    n = SCALES[scale]
    restrict(cluster)
    cluster.execute("DROP DATABASE IF EXISTS source")
    cluster.execute("CREATE DATABASE source TEMPLATE template0")
    cluster.execute("REVOKE ALL ON DATABASE source FROM PUBLIC")
    with admin("source") as conn:
        conn.execute(SCHEMA.read_text())
        # Only fixed integers are interpolated. Integer hashes avoid locale and clock inputs.
        conn.execute(f"""
            CREATE FUNCTION pg_temp.draw(i int, salt int) RETURNS bigint
              LANGUAGE SQL IMMUTABLE AS $$
                SELECT ('x'||left(md5(i::text||':'||salt::text||':{SEED}'),8))::bit(32)::bigint
              $$;
            INSERT INTO categories SELECT i, 'Category '||i FROM generate_series(1,25) i;
            INSERT INTO products SELECT i, 1+i%25, 'Product '||i,
              (100+pg_temp.draw(i,1)%25000)/100.0 FROM generate_series(1,{n//2}) i;
            INSERT INTO customers SELECT i, 'c'||i||'@example.invalid',
              CASE WHEN i%9<>0 THEN 'City '||(i%40) END, i%7<>0,
              date '2000-01-01'+(i%1000) FROM generate_series(1,{n}) i;
            CREATE TEMP TABLE lines AS
              SELECT i id, (i-1)/3+1 order_id, (1+pg_temp.draw(i,2)%{n//2})::int product_id,
                     (1+pg_temp.draw(i,3)%4)::smallint quantity
              FROM generate_series(1,{30*n}) i;
            INSERT INTO orders
              SELECT order_id, CASE WHEN order_id%5=0 THEN 1
                            ELSE 1+pg_temp.draw(order_id,4)%{n} END,
                CASE WHEN order_id%37<>0 THEN
                  date '2005-01-01'+(pg_temp.draw(order_id,5)%7305)::int END,
                CASE WHEN order_id%50=0 THEN 'refunded'
                     WHEN order_id%10=1 THEN 'pending' ELSE 'paid' END,
                order_id%50=0, sum(quantity*price)
              FROM lines JOIN products p ON p.id=product_id GROUP BY order_id ORDER BY order_id;
            INSERT INTO order_items
              SELECT l.*, p.price FROM lines l JOIN products p ON l.product_id=p.id ORDER BY l.id;
        """)
        protect_source(conn)
        conn.execute("VACUUM (ANALYZE) shop.orders, shop.customers, shop.categories, shop.products, shop.order_items")
    for target in TARGETS:
        clone(cluster, target)
    result = manifest("source")
    if any(manifest(t) != result for t in TARGETS):
        raise RuntimeError("clone mismatch")
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("scale", choices=SCALES)
    parser.add_argument("--verify", action="store_true")
    args = parser.parse_args()
    with exclusive() as cluster:
        runs = [generate(cluster, args.scale) for _ in range(2 if args.verify else 1)]
        if runs[0] != runs[-1]:
            raise RuntimeError("independent builds differ")
        print(json.dumps(runs, indent=2))
