import asyncio
import json
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from pathlib import Path
from threading import Event

import psycopg
import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from backend.app.core.config import Settings
from backend.app.db import session
from backend.app.main import create_app
from backend.app.services import analysis
from feasibility.database import reader

SQL = "SELECT id, amount FROM orders WHERE customer_id = 814"
BASE = "/api/v1"
QUERY = {"dataset_id": "standard", "sql": SQL}
ACTUAL = {**QUERY, "mode": "actual"}


@pytest.fixture
def client():
    with TestClient(
        create_app(Settings(concurrency=1)), base_url="http://127.0.0.1:8000"
    ) as api:
        yield api


def test_status(client):
    assert client.get(BASE + "/health").json() == {"status": "ok", "version": "0.1.0"}
    assert client.get(BASE + "/readiness").json() == {
        "database": True,
        "analysis": True,
    }
    assert client.get(BASE + "/capabilities").json()["limits"]["concurrent"] == 1
    assert len(client.get("/openapi.json").json()["paths"]) == 11
    assert not Path("/run/secrets/admin").exists()
    assert not Path("/lab/feasibility/provision.py").exists()


def test_environment(monkeypatch):
    monkeypatch.setenv("QUERYLENS_CONCURRENCY", "5")
    with pytest.raises(ValidationError):
        Settings.load()
    assert "http://localhost:5173" not in Settings(environment="production").origins


def test_metadata(client):
    (data,) = client.get(BASE + "/datasets").json()
    assert (data["id"], data["table_count"], data["row_count"]) == (
        "standard",
        5,
        415025,
    )
    catalog = client.get(BASE + "/datasets/standard/schema").json()
    orders = next(t for t in catalog["tables"] if t["name"] == "orders")
    assert orders["rows"] == 100000 and orders["pages"] > 0
    assert orders["columns"][0]["primary_key"]
    assert orders["columns"][-1]["type"] == "numeric(12,2)"
    assert orders["foreign_keys"][0]["target_table"] == "customers"
    assert any(i["keys"] == ["created_on"] for i in orders["indexes"])
    assert client.get(BASE + "/datasets/candidate/schema").status_code == 404
    assert (
        client.post(
            BASE + "/analyses", json={**ACTUAL, "dataset_id": "small"}
        ).status_code
        == 404
    )


@pytest.mark.parametrize(
    "change",
    [
        {"sql": ""},
        {"sql": "x" * 8193},
        {"mode": "trial"},
        {"dataset_id": "candidate"},
        {"dsn": "secret"},
        {"ddl": "secret"},
    ],
)
def test_request(client, change):
    res = client.post(BASE + "/analyses", json={**ACTUAL, **change})
    assert res.status_code == 422 and "secret" not in res.text


def test_http(client):
    url = BASE + "/analyses"
    assert (
        client.post(
            url, content=b"x" * 16385, headers={"content-type": "application/json"}
        ).status_code
        == 413
    )
    assert client.post(url, content=b"x").status_code == 415
    assert (
        client.post(
            url, json=ACTUAL, headers={"Origin": "https://invalid.example"}
        ).status_code
        == 403
    )
    assert (
        client.post(url, json=ACTUAL, headers={"Host": "invalid.example"}).status_code
        == 400
    )
    origin = "http://127.0.0.1:5173"
    res = client.options(
        url, headers={"Origin": origin, "Access-Control-Request-Method": "POST"}
    )
    assert res.headers["access-control-allow-origin"] == origin


@pytest.mark.parametrize(
    "sql",
    [
        "DELETE FROM orders",
        "SELECT * FROM orders; SELECT * FROM customers",
        "SELECT * FROM pg_catalog.pg_class",
        "SELECT pg_sleep(1) FROM orders",
        "CREATE INDEX bad ON orders(amount)",
    ],
)
def test_rejected_before_connection(client, sql, monkeypatch):
    monkeypatch.setattr(
        session, "reader", lambda _: pytest.fail("unexpected database connection")
    )
    res = client.post(BASE + "/queries/validate", json={**QUERY, "sql": sql}).json()
    assert res["status"] == "unsupported" and res["semantic"] == "not_checked"
    assert (
        client.post(BASE + "/analyses", json={**ACTUAL, "sql": sql}).json()["code"]
        == "unsupported_sql"
    )


def test_validation(client):
    url = BASE + "/queries/validate"
    assert client.post(url, json=QUERY).json() == {
        "status": "supported",
        "semantic": "passed",
        "findings": [],
    }
    result = client.post(
        url, json={**QUERY, "sql": "SELECT missing FROM orders"}
    ).json()
    assert result["status"] == "invalid" and result["semantic"] == "failed"
    assert result["findings"][0]["message"] == "Unknown column."
    assert (
        client.post(url, json={**QUERY, "sql": "SELECT * FROM orders WHERE"}).json()[
            "status"
        ]
        == "invalid"
    )


def test_estimate_and_exact_input(client, monkeypatch):
    seen = []
    original = analysis.explain

    def capture(conn, sql, mode):
        seen.append(sql)
        return original(conn, sql, mode)

    monkeypatch.setattr(analysis, "explain", capture)
    sql = "  " + SQL + "\n"
    data = client.post(
        BASE + "/analyses", json={**ACTUAL, "mode": "estimated", "sql": sql}
    ).json()
    assert seen == [sql]
    plan = data["normalized"]
    assert data["raw"]["Plan"]["Total Cost"] == plan["root"]["Total Cost"]
    assert (
        plan["execution_ms"]
        is plan["root"]["Actual Rows"]
        is plan["root"]["Shared Hit Blocks"]
        is None
    )
    assert data["recommendations"] == []


@pytest.mark.parametrize(
    ("predicate", "rule"),
    [
        ("customer_id=814", "SCAN01"),
        ("id=1", "DUP01"),
        ("status='paid'", "BROAD01"),
        ("status='refunded' AND refunded=TRUE", "CARD01"),
    ],
)
def test_actual(client, predicate, rule):
    result = client.post(
        BASE + "/analyses",
        json={**ACTUAL, "sql": f"SELECT id FROM orders WHERE {predicate}"},
    ).json()
    assert result["normalized"]["execution_ms"] >= 0
    assert result["normalized"]["root"]["Shared Hit Blocks"] is not None
    finding = next(f for f in result["recommendations"] if f["rule"] == rule)
    assert (
        finding["status"] == "unverified" and finding["evidence"]["Actual Loops"] >= 1
    )
    assert all(
        finding[k] for k in ("action", "explanation", "limitations", "preconditions")
    )


def test_limit_and_tree(client):
    result = client.post(
        BASE + "/analyses",
        json={**ACTUAL, "sql": "SELECT id FROM orders ORDER BY amount,id LIMIT 5"},
    ).json()
    assert not result["recommendations"]

    def compare(raw, node, parent):
        assert node["parent"] == parent and node["Node Type"] == raw["Node Type"]
        for child, n in zip(raw.get("Plans", []), node["children"], strict=True):
            compare(child, n, node["id"])

    compare(result["raw"]["Plan"], result["normalized"]["root"], None)


def test_offline(client, monkeypatch):
    def unavailable(_):
        raise psycopg.OperationalError("private credentials")

    monkeypatch.setattr(session, "reader", unavailable)
    for res in (
        client.get(BASE + "/readiness"),
        client.post(BASE + "/analyses", json=ACTUAL),
    ):
        assert res.status_code == 503 and "private" not in res.text
    assert client.get(BASE + "/health").status_code == 200


def test_timeout_cleanup_and_recovery(client, monkeypatch):
    connections = []

    @contextmanager
    def tracked(target):
        with reader(target) as conn:
            connections.append(conn)
            yield conn

    monkeypatch.setattr(session, "reader", tracked)
    slow = (
        "SELECT count(*) FROM order_items a JOIN order_items b ON a.quantity=b.quantity"
    )
    result = client.post(BASE + "/analyses", json={**ACTUAL, "sql": slow})
    assert result.status_code == 504 and result.json()["code"] == "timeout"
    assert client.post(BASE + "/analyses", json=ACTUAL).status_code == 200
    assert len(connections) == 2 and all(c.closed for c in connections)


def test_busy(client, monkeypatch):
    entered, release = Event(), Event()

    @contextmanager
    def hold(target):
        with reader(target) as conn:
            entered.set()
            assert release.wait(5)
            yield conn

    monkeypatch.setattr(session, "reader", hold)
    with ThreadPoolExecutor(1) as pool:
        future = pool.submit(client.post, BASE + "/analyses", json=ACTUAL)
        try:
            assert entered.wait(3)
            origin = "http://127.0.0.1:5173"
            res = client.post(
                BASE + "/analyses", json=ACTUAL, headers={"Origin": origin}
            )
            assert res.status_code == 429
            assert res.headers["access-control-allow-origin"] == origin
            assert client.get(BASE + "/health").status_code == 200
        finally:
            release.set()
        assert future.result().status_code == 200


def test_size_limit_and_recovery(client, monkeypatch):
    monkeypatch.setattr("backend.app.core.boundary.RESPONSE_BYTES", 512)
    result = client.post(BASE + "/analyses", json=ACTUAL)
    assert result.status_code == 413
    assert result.json()["code"] == "too_large"
    assert client.get(BASE + "/readiness").is_success


def test_stale_catalog(client, monkeypatch):
    data = json.loads(Path("/catalog/schema.json").read_bytes())
    next(t for t in data["tables"] if t["name"] == "customers")["rows"] = 0
    monkeypatch.setattr(Path, "read_bytes", lambda _: json.dumps(data).encode())
    assert client.get(BASE + "/datasets").json()["code"] == "catalog_unavailable"


def test_disconnect_cancels_postgres(monkeypatch):
    """An ASGI disconnect interrupts a real profile before the statement timeout."""
    started = Event()
    connections = []
    original = analysis.explain

    def capture(conn, sql, mode):
        connections.append(conn)
        started.set()
        return original(conn, sql, mode)

    monkeypatch.setattr(analysis, "explain", capture)
    slow = (
        "SELECT count(*) FROM order_items a JOIN order_items b ON a.quantity=b.quantity"
    )
    body = json.dumps({**ACTUAL, "sql": slow}).encode()
    messages = []

    async def simulate():
        app = create_app(Settings())
        sent = False

        async def receive():
            nonlocal sent
            if not sent:
                sent = True
                return {"type": "http.request", "body": body}
            assert await asyncio.to_thread(started.wait, 2)
            await asyncio.sleep(0.2)
            return {"type": "http.disconnect"}

        async def send(message):
            messages.append(message)

        scope = {
            "type": "http",
            "method": "POST",
            "scheme": "http",
            "path": BASE + "/analyses",
            "headers": [
                (b"host", b"localhost"),
                (b"content-type", b"application/json"),
            ],
            "query_string": b"",
            "http_version": "1.1",
        }
        await asyncio.wait_for(app(scope, receive, send), timeout=4)

    asyncio.run(simulate())
    assert messages[0]["status"] == 504
    assert len(connections) == 1 and connections[0].closed
