"""Trusted orchestration only. Never accepts SQL from the query path."""
from pathlib import Path
from time import perf_counter

import psycopg
from psycopg import sql

from .database import SOCKET, TARGETS

INDEXES = {
    ("orders", ("customer_id",)), ("orders", ("status",)),
    ("orders", ("amount", "id")), ("order_items", ("order_id",)),
}


def admin(target="postgres"):
    if target not in (*TARGETS, "postgres", "source"):
        raise ValueError(target)
    return psycopg.connect(host=SOCKET, user="postgres", dbname=target,
                           password=Path("/run/secrets/admin").read_text().strip(),
                           autocommit=True, connect_timeout=3,
                           options="-c statement_timeout=60000 -c lock_timeout=1000")


def exclusive():
    conn = admin()
    if not conn.execute("SELECT pg_try_advisory_lock(170017)").fetchone()[0]:
        conn.close()
        raise RuntimeError("another lab operation is active")
    return conn


def restrict(cluster):
    for name in ("template1", "postgres"):
        cluster.execute(sql.SQL("REVOKE ALL ON DATABASE {} FROM PUBLIC").format(
            sql.Identifier(name)))
    if not cluster.execute("SELECT 1 FROM pg_roles WHERE rolname='lens'").fetchone():
        secret = Path("/run/secrets/reader").read_text().strip()
        cluster.execute(sql.SQL("CREATE ROLE lens LOGIN CONNECTION LIMIT 4 PASSWORD {}")
                        .format(sql.Literal(secret)))
    cluster.execute("""
        ALTER ROLE lens SET default_transaction_read_only = on;
        ALTER ROLE lens SET statement_timeout = '5s';
        ALTER ROLE lens SET lock_timeout = '500ms';
        ALTER ROLE lens SET idle_in_transaction_session_timeout = '15s';
        ALTER ROLE lens SET work_mem = '4MB';
        ALTER ROLE lens SET temp_file_limit = '32MB';
    """)


def protect_source(conn):
    conn.execute("""
        REVOKE ALL ON SCHEMA public FROM PUBLIC;
        REVOKE ALL ON SCHEMA information_schema FROM PUBLIC;
        REVOKE SELECT ON ALL TABLES IN SCHEMA pg_catalog FROM PUBLIC;
        REVOKE EXECUTE ON ALL ROUTINES IN SCHEMA pg_catalog FROM PUBLIC;
        GRANT USAGE ON SCHEMA shop TO lens;
        GRANT SELECT ON ALL TABLES IN SCHEMA shop TO lens;
        DO $body$
        DECLARE f regprocedure;
        BEGIN
          FOR f IN SELECT oid::regprocedure FROM pg_proc
                    WHERE pronamespace = 'pg_catalog'::regnamespace
                    AND (proname IN ('count','sum','avg','min','max','extract','int8','numeric','int4','int2')
                         OR oid IN (SELECT oprcode FROM pg_operator
                                    WHERE oprname IN ('=','<>','<','<=','>','>=')))
          LOOP EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO lens', f);
          END LOOP;
        END $body$;
    """)


def clone(cluster, target):
    if target not in TARGETS:
        raise ValueError(target)
    name = sql.Identifier(target)
    for statement in ("DROP DATABASE IF EXISTS {}", "CREATE DATABASE {} TEMPLATE source",
                      "REVOKE ALL ON DATABASE {} FROM PUBLIC", "GRANT CONNECT ON DATABASE {} TO lens"):
        cluster.execute(sql.SQL(statement).format(name))


def build_index(table, columns):
    if (table, tuple(columns)) not in INDEXES:
        raise ValueError("not a registered candidate")
    stmt = sql.SQL("CREATE INDEX lens_trial ON shop.{} ({})").format(
        sql.Identifier(table), sql.SQL(", ").join(map(sql.Identifier, columns)))
    with admin("candidate") as conn:
        start = perf_counter()
        conn.execute(stmt)
        elapsed = (perf_counter() - start) * 1000
        size = conn.execute("SELECT pg_relation_size('shop.lens_trial')").fetchone()[0]
        return dict(ddl=stmt.as_string(conn), build_ms=elapsed, bytes=size)
