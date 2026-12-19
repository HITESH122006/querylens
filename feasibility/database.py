"""The query path knows only the local socket and the restricted login."""
from contextlib import contextmanager
from pathlib import Path

import psycopg

SOCKET = "/var/run/postgresql"
TARGETS = ("baseline", "candidate")
TABLES = ("categories", "products", "customers", "orders", "order_items")


@contextmanager
def reader(target):
    if target not in TARGETS:
        raise ValueError("unknown lab database")
    with psycopg.connect(host=SOCKET, dbname=target, user="lens",
                         password=Path("/run/secrets/reader").read_text().strip(),
                         connect_timeout=3, prepare_threshold=None) as conn:
        conn.read_only = True
        conn.isolation_level = psycopg.IsolationLevel.REPEATABLE_READ
        conn.execute("SET LOCAL search_path = pg_catalog, shop")
        yield conn
