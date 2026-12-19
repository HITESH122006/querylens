import threading
from time import monotonic

import psycopg
import pytest

from feasibility.database import reader
from feasibility.datasets.generator import manifest
from feasibility.equivalence import compare, except_all
from feasibility.plan_analyzer import operations
from feasibility.plan_extractor import explain, normalize
from feasibility.provision import admin, build_index, clone, exclusive
from feasibility.run_experiments import CASES
from feasibility.sql_validation import year_range

pytestmark = pytest.mark.integration
SLOW = ("SELECT count(*) FROM order_items a INNER JOIN order_items b "
        "ON a.quantity=b.quantity")
CITY = "SELECT city FROM customers"
DUP = "SELECT status FROM orders WHERE id IN (2,3,4)"


@pytest.mark.parametrize("query,other,expected", [
    (CITY, CITY, "equivalent_on_dataset"),
    (DUP, DUP.replace("2,3,4", "2,3"), "different"),
    (CITY, CITY+" WHERE city IS NOT NULL", "different"),
    ("SELECT city FROM customers WHERE id=9", "SELECT city FROM customers WHERE id=1", "different"),
    ("SELECT id FROM orders ORDER BY id LIMIT 3",
     "SELECT id FROM orders ORDER BY id DESC LIMIT 3", "different"),
    ("SELECT id FROM customers", CITY, "unsupported"),
    (CITY, "SELECT city, city FROM customers", "unsupported"),
    (CITY, CITY+" ORDER BY id", "unsupported"),
    (CITY, CITY+" ORDER BY city", "unsupported"),
    (CITY, "SELECT random() FROM customers", "unsupported"),
    ("SELECT 1e999 FROM categories", "SELECT 1e999 FROM categories", "equivalent_on_dataset"),
    ("SELECT 1.0::float FROM categories", CITY, "unsupported"),
    ("SELECT id, active, joined_on, city FROM customers",
     "SELECT id, active, joined_on, city FROM customers", "equivalent_on_dataset"),
    ("SELECT amount FROM orders WHERE id < 100", "SELECT amount FROM orders WHERE id < 100",
     "equivalent_on_dataset"),
    ("SELECT id FROM order_items", "SELECT id FROM order_items", "inconclusive"),
    ("SELECT count(*) FROM orders", "SELECT count(id) FROM orders", "equivalent_on_dataset"),
    ("SELECT orders FROM orders", CITY, "unsupported"),
])
def test_equivalence(query, other, expected):
    with reader("baseline") as a, reader("candidate") as b:
        assert compare(a, b, query, other)["status"] == expected


def test_limits():
    with reader("baseline") as a, reader("candidate") as b:
        for limits in (dict(row_limit=1), dict(byte_limit=8)):
            assert compare(a, b, CITY, CITY, **limits)["status"] == "inconclusive"
        big = "SELECT '" + "x"*512 + "' FROM orders"
        assert compare(a, b, big, big)["status"] == "inconclusive"


def test_same_snapshot():
    with reader("baseline") as conn:
        q = CASES["C"][0]
        oid = conn.execute("SELECT created_on FROM shop.orders LIMIT 0").description[0].type_code
        assert except_all(conn, q, year_range(q, oid))
        assert not except_all(conn, DUP, DUP.replace("2,3,4", "2,3"))
        assert not except_all(conn, CITY, CITY+" WHERE city IS NOT NULL")


def test_boundary_dates():
    with admin("candidate") as conn:
        with conn.transaction(force_rollback=True):
            conn.execute("SET LOCAL search_path=shop")
            conn.execute("""UPDATE orders SET created_on =
                (ARRAY[NULL,'2022-12-31','2023-01-01','2023-12-31','2024-01-01']::date[])[id]
                WHERE id<=5""")
            conn.execute("SET LOCAL ROLE lens")
            q = CASES["C"][0]
            assert except_all(conn, q, year_range(q, 1082))
            assert conn.execute("SELECT id FROM orders WHERE id<=5 AND "
                                "created_on >= '2023-01-01' AND created_on < '2024-01-01' "
                                "ORDER BY id").fetchall() == [(3,), (4,)]


@pytest.mark.parametrize("sql", [
    "UPDATE shop.orders SET status='paid' WHERE FALSE",
    "DELETE FROM shop.customers WHERE FALSE", "CREATE TABLE shop.x (id int)",
    "CREATE TEMP TABLE x (id int)", "CREATE SCHEMA scratch",
    "SELECT * FROM pg_catalog.pg_class", "SELECT * FROM information_schema.tables",
    "SELECT pg_sleep(0)", "SELECT set_config('work_mem','8MB',false)",
    "SELECT random()", "SELECT pg_read_file('PG_VERSION')", "SET ROLE postgres",
    "SET temp_file_limit='128MB'", "CREATE INDEX unwanted ON shop.orders(amount)",
])
def test_permissions_even_in_writable_transaction(sql):
    # Deliberately bypass the policy and default read-only protection.
    with pytest.raises(psycopg.errors.InsufficientPrivilege), reader("candidate") as conn:
        conn.execute("SET TRANSACTION READ WRITE")
        conn.execute(sql)


def test_limits_and_read_only():
    with reader("baseline") as conn:
        for setting, value in (("transaction_read_only", "on"), ("work_mem", "4MB"),
                               ("temp_file_limit", "32MB"), ("statement_timeout", "5s"),
                               ("lock_timeout", "500ms")):
            assert conn.execute("SHOW "+setting).fetchone()[0] == value
        with pytest.raises(psycopg.errors.ReadOnlySqlTransaction):
            conn.execute("DELETE FROM shop.orders WHERE FALSE")


def test_unregistered_targets():
    for target in ("source", "postgres", "example.com", "dbname=other", ""):
        with pytest.raises(ValueError), reader(target):
            pytest.fail("unexpected connection")
    with pytest.raises(ValueError):
        build_index("orders", ["id); DROP TABLE orders;--"])


def healthy():
    with reader("baseline") as conn:
        assert conn.execute("SELECT id FROM shop.orders WHERE id=1").fetchone() == (1,)


@pytest.mark.parametrize("cancel", [False, True])
def test_interrupt(cancel):
    with reader("baseline") as conn:
        timer = threading.Timer(.2, conn.cancel_safe)
        start = monotonic()
        if cancel:
            timer.start()
        try:
            with pytest.raises(psycopg.errors.QueryCanceled) as failure:
                explain(conn, SLOW, "trial")
            elapsed = monotonic() - start
            if cancel:
                assert "user request" in str(failure.value) and elapsed < 4
            else:
                assert "statement timeout" in str(failure.value) and 4.8 < elapsed < 8
            print(f"cancel={cancel}, elapsed={elapsed:.3f}s, SQLSTATE={failure.value.sqlstate}")
        finally:
            if cancel:
                timer.join()
        conn.rollback()
        assert conn.execute("SELECT 1").fetchone() == (1,)
    healthy()


def test_lock_timeout():
    with admin("candidate") as owner, owner.transaction():
        owner.execute("LOCK shop.orders IN ACCESS EXCLUSIVE MODE")
        with pytest.raises(psycopg.errors.LockNotAvailable), reader("candidate") as conn:
            explain(conn, CASES["A"][0])
    healthy()


def test_temp_file_limit():
    with pytest.raises(psycopg.errors.ConfigurationLimitExceeded), reader("candidate") as conn:
        conn.execute("SET LOCAL work_mem='64kB'")
        conn.execute("SET LOCAL max_parallel_workers_per_gather=0")
        # Direct resource fixture only. Force a bounded spill past the reader quota.
        conn.execute("EXPLAIN (ANALYZE, TIMING OFF) SELECT a.*, b.* FROM shop.order_items a "
                     "JOIN shop.order_items b ON a.order_id=b.order_id ORDER BY a.quantity, b.id")
    healthy()


def test_isolation_and_real_plans():
    with exclusive() as cluster:
        before = manifest("baseline")
        clone(cluster, "candidate")
        try:
            assert manifest("candidate") == before
            assert build_index("orders", ["customer_id"])["bytes"] > 0
            assert manifest("candidate")["tables"] == before["tables"]
            assert manifest("baseline") == before
            with reader("candidate") as conn:
                query = CASES["A"][0]
                plan = normalize(explain(conn, query))
                assert plan["execution_ms"] is plan["root"]["Actual Rows"] is None
                assert {"Index Scan", "Bitmap Index Scan"} & set(operations(plan))
                assert explain(conn, query, "profile")["Plan"]["Actual Total Time"] >= 0
                trial = explain(conn, query, "trial")
                assert "Actual Total Time" not in trial["Plan"] and "Execution Time" in trial
        finally:
            clone(cluster, "candidate")


def test_cannot_relax_collection_bounds():
    with pytest.raises(ValueError):
        compare(None, None, CITY, CITY, row_limit=100001)


def test_exclusive_session():
    with exclusive(), pytest.raises(RuntimeError):
        exclusive()


def test_role_has_no_other_database_access():
    with admin() as conn:
        assert conn.execute("""SELECT datname FROM pg_database
            WHERE datallowconn AND has_database_privilege('lens', oid, 'CONNECT')
            ORDER BY datname""").fetchall() == [("baseline",), ("candidate",)]


@pytest.mark.parametrize("case", sorted(CASES))
def test_experiment_plans_and_results(case):
    q = CASES[case][0]
    with reader("baseline") as conn:
        assert explain(conn, q)["Plan"]
        profile = normalize(explain(conn, q, "profile"))
        assert profile["execution_ms"] is not None and profile["root"]["Shared Hit Blocks"] is not None
        assert explain(conn, q, "trial")["Execution Time"] >= 0
