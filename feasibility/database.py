"""The query path knows only the local socket and the restricted login."""
from collections.abc import Callable
from contextlib import contextmanager
from contextvars import ContextVar
from pathlib import Path

import psycopg

# A trusted job can register connections for out-of-band cancellation.
on_connect: ContextVar[Callable[[psycopg.Connection], None] | None] = ContextVar("on_connect", default=None)


def track(conn):
    if callback := on_connect.get():
        try:
            callback(conn)
        except BaseException:
            conn.close()
            raise
    return conn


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
        track(conn)
        conn.read_only = True
        conn.isolation_level = psycopg.IsolationLevel.REPEATABLE_READ
        conn.execute("SET LOCAL search_path = pg_catalog, shop")
        yield conn
