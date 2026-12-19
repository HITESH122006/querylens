from pathlib import Path
from time import monotonic, sleep
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from backend.app.core.config import Settings
from backend.app.main import create_app

BASE = "/api/v1"
SQL = "SELECT id FROM orders WHERE customer_id=814"


@pytest.fixture
def client():
    with TestClient(
        create_app(Settings()), base_url="http://localhost:8000/api/v1/"
    ) as api:
        yield api


def propose(client, sql=SQL):
    return client.post(
        "optimization/candidates", json={"dataset_id": "standard", "sql": sql}
    ).json()


@pytest.mark.parametrize(
    ("query", "rule", "keys"),
    [
        (SQL, "SCAN01", ["customer_id"]),
        ("SELECT id FROM orders WHERE status='paid'", "BROAD01", ["status"]),
        (
            "SELECT id FROM orders WHERE EXTRACT(YEAR FROM created_on)=2023",
            "DATE01",
            ["created_on"],
        ),
        (
            "SELECT id, amount FROM orders ORDER BY amount, id LIMIT 100",
            "ORDER01",
            ["amount", "id"],
        ),
    ],
)
def test_eligible(client, query, rule, keys):
    (candidate,) = propose(client, query)["candidates"]
    assert (
        candidate["candidate_id"]
        == propose(client, query)["candidates"][0]["candidate_id"]
    )
    assert candidate["columns"] == keys and candidate["rule"] == rule
    assert candidate["evidence"] and candidate["dataset_version"] == 1
    if rule == "DATE01":
        assert "2024-01-01" in candidate["rewritten_sql"]


@pytest.mark.parametrize(
    "sql",
    [
        "SELECT id FROM orders WHERE id=1",
        "SELECT id FROM orders ORDER BY amount,id LIMIT 10",
        "SELECT id FROM orders WHERE amount=999",
        "SELECT id FROM orders WHERE EXTRACT(YEAR FROM created_on)=9999",
    ],
)
def test_unsupported(client, sql):
    response = propose(client, sql)
    assert response["unsupported"] and not response["candidates"]


def test_restricted(client):
    assert not Path("/lab/backend/worker").exists()
    assert not Path("/run/secrets/admin").exists()
    assert not Path("/var/run/docker.sock").exists()
    for key in ("ddl", "dsn", "sql", "columns", "seconds", "pairs"):
        assert (
            client.post(
                "experiments",
                json={"candidate_id": "a" * 64, key: "CREATE INDEX bad ON orders(id)"},
            ).status_code
            == 422
        )
    assert (
        client.post("experiments", json={"candidate_id": "a" * 64}).status_code == 409
    )
    assert client.post("experiments", json={"candidate_id": "bad"}).status_code == 422
    assert (
        client.post(
            "optimization/candidates", json={"dataset_id": "small", "sql": SQL}
        ).status_code
        == 404
    )
    assert (
        client.post(
            "optimization/candidates",
            json={"dataset_id": "standard", "sql": "CREATE INDEX bad ON orders(id)"},
        ).status_code
        == 422
    )
    assert client.get(f"experiments/{uuid4()}").status_code == 404
    assert (
        client.post(
            "experiments",
            content=b" " * 17000,
            headers={"Content-Type": "application/json"},
        ).status_code
        == 413
    )


def wait(client, path):
    deadline = monotonic() + 45
    while monotonic() < deadline:
        job = client.get(path).json()
        if job["completed_at"]:
            return job
        sleep(0.05)
    pytest.fail("job did not finish")


def test_queue_and_cancel(client):
    (candidate,) = propose(client)["candidates"]
    body = {"candidate_id": candidate["candidate_id"]}
    paths = [
        "experiments/" + client.post("experiments", json=body).json()["experiment_id"]
        for _ in range(3)
    ]
    assert client.post("experiments", json=body).status_code == 429
    for path in reversed(paths[1:]):
        assert client.post(path + "/cancel", json={}).json()["status"] == "cancelled"
    assert (
        client.post(
            "optimization/candidates", json={"dataset_id": "standard", "sql": SQL}
        ).status_code
        == 429
    )
    assert client.post(paths[0] + "/cancel", json={}).json()["cancel_requested"]
    job = wait(client, paths[0])
    assert job["status"] == "cancelled" and job["results"]["cleanup_verified"]
    assert client.get("readiness").is_success


def test_repeated_and_serialized(client):
    (candidate,) = propose(client)["candidates"]
    start = client.post("experiments", json={"candidate_id": candidate["candidate_id"]})
    assert start.status_code == 202 and start.json()["status"] == "queued"
    path = "experiments/" + start.json()["experiment_id"]
    job = wait(client, path)
    assert job["status"] == "completed" and job["measured_trials"] == 40
    assert client.post(path + "/cancel", json={}).json() == job
    result = job["results"]
    assert (
        result["baseline_intact"]
        and result["cleanup_verified"]
        and result["candidate_data_intact"]
    )
    assert len(result["estimates"]) == 2
    assert len(result["profiles"]) == 2 and result["index"]["bytes"] > 0
    assert result["equivalence"]["status"] == "equivalent_on_dataset"
    assert len(result["warmups"]) == 3 and len(result["pairs"]) == 20
    for pair in result["pairs"]:
        assert len(pair) == 2
        for trial in pair:
            assert (
                trial["execution_ms"] >= 0
                and trial["planning_ms"] >= 0
                and trial["shared_hits"] >= 0
            )
