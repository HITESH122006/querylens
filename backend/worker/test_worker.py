"""Offline tests only. No test hooks in production handlers or client payloads."""

import json
import os
from pathlib import Path
from socketserver import UnixStreamServer
from threading import Event, Thread
from time import monotonic, sleep

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from backend.app.core.config import Settings
from backend.app.db import session
from backend.app.main import create_app
from backend.app.schemas.models import Catalog, Check, Results, Submission
from backend.app.services import experiments
from backend.tests.test_experiments import SQL, propose, wait
from backend.worker import engine
from backend.worker.server import Handler, Manager
from feasibility import benchmark
from feasibility.datasets.generator import manifest
from feasibility.export_catalog import snapshot
from feasibility.provision import build_index, exclusive


@pytest.fixture
def manager():
    return Manager()


@pytest.fixture
def api(manager, tmp_path, monkeypatch):
    catalog = Catalog.model_validate(snapshot())
    monkeypatch.setattr(session, "catalog", lambda _: catalog)
    monkeypatch.setattr(experiments, "SOCKET", tmp_path / "test.sock")
    monkeypatch.setattr(Handler, "manager", manager, raising=False)
    with UnixStreamServer(str(experiments.SOCKET), Handler) as server:
        thread = Thread(target=server.serve_forever, args=(0.02,), daemon=True)
        thread.start()
        try:
            with TestClient(
                create_app(Settings(history_path=str(tmp_path / "history.sqlite3"))),
                base_url="http://localhost:8000/api/v1/",
            ) as client:
                yield client
        finally:
            server.shutdown()
            thread.join()


def start(api, sql=SQL):
    (candidate,) = propose(api, sql)["candidates"]
    response = api.post("experiments", json={"candidate_id": candidate["candidate_id"]})
    assert response.status_code == 202
    return "experiments/" + response.json()["experiment_id"]


def record(case, job):
    if os.getenv("CAPTURE_PHASE2") == "1":
        with Path(f"/tmp/{case}.json").open("x") as file:
            json.dump(job, file, indent=2)


def assert_saved(api, job):
    key = job["experiment_id"]
    assert api.post("history/experiments/" + key, json={}).is_success
    assert api.get("history/" + key).json()["evidence"] == job


def pristine():
    expected = json.loads(Path("/manifests/standard.json").read_text())[0]
    assert manifest("baseline") == manifest("candidate") == expected


def test_worker_rejects_injected_fields_and_ddl(manager):
    with pytest.raises(ValidationError):
        manager.handle(
            json.dumps(
                {
                    "candidate_id": "a" * 64,
                    "query": {"dataset_id": "standard", "sql": SQL},
                    "ddl": "CREATE INDEX bad",
                }
            ).encode()
        )
    for table, columns in [
        ("orders", ["id"]),
        ("orders", ["customer_id; DROP TABLE orders"]),
        ("other", ["customer_id"]),
    ]:
        with pytest.raises(ValueError):
            build_index(table, columns)
    with pytest.raises(ValidationError):
        Submission(candidate_id="b" * 64, query={"sql": SQL, "dataset_id": "external"})


def test_stale_schema(api, monkeypatch):
    read = engine.read_catalog

    def changed(target):
        catalog = read(target)
        catalog["tables"][0]["columns"][0]["nullable"] = True
        return catalog

    monkeypatch.setattr(engine, "read_catalog", changed)
    job = wait(api, start(api))
    assert job["error"] == "stale_candidate" and job["results"]["index"] is None
    pristine()


def test_non_equivalent(api, monkeypatch):
    # Substitute a valid but wrong year only after the real trusted checks.
    approve = engine.approved

    def wrong_year(*args):
        item = approve(*args)
        item.rewritten_sql = (
            "SELECT id, created_on FROM orders WHERE created_on >= '2024-01-01'"
        )
        return item

    monkeypatch.setattr(engine, "approved", wrong_year)
    sql = "SELECT id, created_on FROM orders WHERE EXTRACT(YEAR FROM created_on) = 2023"
    job = wait(api, start(api, sql))
    record(
        "different",
        {
            "original": sql,
            "test_substitution": "created_on >= '2024-01-01'",
            "job": job,
        },
    )
    assert job["status"] == "completed" and job["measured_trials"] == 40
    assert job["results"]["equivalence"]["status"] == "different"
    assert job["results"]["outcome"] == "rejected"
    assert_saved(api, job)
    assert job["results"]["cleanup_verified"]
    pristine()


@pytest.mark.parametrize("cancel", [False, True])
def test_interrupt_active_trial(api, manager, monkeypatch, cancel):
    running = Event()
    original = benchmark.explain

    def slow(conn, sql, mode):
        if manager.active.job.status == "benchmarking":
            if not cancel:
                manager.active.deadline = monotonic() + 0.2
            running.set()
            sql = "SELECT count(*) FROM order_items a JOIN order_items b ON a.quantity=b.quantity"
        return original(conn, sql, mode)

    monkeypatch.setattr(benchmark, "explain", slow)
    path = start(api)
    assert running.wait(15)
    started = monotonic()
    if cancel:
        sleep(0.1)
        api.post(path + "/cancel", json={})
    job = wait(api, path)
    record("active_cancel" if cancel else "timeout", job)
    assert job["status"] == ("cancelled" if cancel else "timed_out")
    assert job["results"]["pairs"][0][0]["sqlstate"] == "57014"
    assert job["results"]["cleanup_verified"] and monotonic() - started < 5
    assert_saved(api, job)
    pristine()


def test_failure_recovery(api, monkeypatch):
    original = engine.build_index

    def fail(*args):
        original(*args)
        raise RuntimeError("sensitive detail")

    monkeypatch.setattr(engine, "build_index", fail)
    job = wait(api, start(api))
    assert job["status"] == "failed" and job["error"] == "worker_error"
    assert "sensitive" not in str(job) and job["results"]["cleanup_verified"]
    assert_saved(api, job)
    pristine()
    monkeypatch.setattr(engine, "build_index", original)
    job = wait(api, start(api))
    assert job["status"] == "completed"
    pristine()


def test_orphan_recovery():
    with exclusive() as cluster:
        try:
            assert (
                build_index("orders", ["customer_id"])["ddl"]
                == 'CREATE INDEX lens_trial ON shop."orders" ("customer_id")'
            )
        finally:
            engine.restore(cluster)
    pristine()


@pytest.mark.parametrize(
    ("a", "b", "outcome"),
    [
        (10, 8, "measured_improvement"),
        (8, 10, "measured_regression"),
        (10, 9, "inconclusive"),
        (0, 0, "inconclusive"),
        (0.001, 0.001, "inconclusive"),
    ],
)
def test_classification(a, b, outcome):
    result = Results(equivalence=Check(status="equivalent_on_dataset", wall_ms=1))
    engine.verdict(result, [[{"Execution Time": a}, {"Execution Time": b}]] * 20)
    assert result.outcome == outcome
    if a <= 0.001:
        assert result.summary.speedup is result.summary.change_pct is None


def test_ordered_control(api):
    job = wait(
        api, start(api, "SELECT id, amount FROM orders ORDER BY amount, id LIMIT 100")
    )
    result = job["results"]
    assert result["equivalence"]["ordered"] is True
    assert result["equivalence"]["rows"] == [100, 100]
    assert result["cleanup_verified"] and result["baseline_intact"]
    assert '("amount", "id")' in result["index"]["ddl"]


def test_changed_dataset(api, monkeypatch):
    actual = engine.manifest

    def changed(target):
        data = actual(target)
        if target == "baseline":
            data["tables"]["orders"]["sha256"] = "changed"
        return data

    monkeypatch.setattr(engine, "manifest", changed)
    job = wait(api, start(api))
    assert job["error"] == "stale_candidate"
    assert not job["results"]["profiles"] and not job["results"]["index"]
    pristine()


def test_failed_trial_retains_evidence(api, monkeypatch):
    original = benchmark.explain
    count = 0

    def failing(conn, sql, mode):
        nonlocal count
        count += 1
        if count == 7:
            sql = "SELECT nonexistent FROM orders"
        return original(conn, sql, mode)

    monkeypatch.setattr(benchmark, "explain", failing)
    job = wait(api, start(api))
    assert job["status"] == "completed"
    result = job["results"]
    assert result["outcome"] == "inconclusive"
    assert result["summary"]["failed_pairs"] == 1
    assert result["pairs"][0][0]["sqlstate"] == "42703"
    assert result["pairs"][-1][0]["execution_ms"] is not None
    assert_saved(api, job)
    pristine()


def test_comparison_database_error_preserves_trials(api, monkeypatch):
    compare = engine.compare

    def invalid_output(left, right, original, candidate):
        return compare(left, right, original, "SELECT missing FROM orders")

    monkeypatch.setattr(engine, "compare", invalid_output)
    job = wait(api, start(api))
    result = job["results"]
    assert result["equivalence"]["status"] == "inconclusive"
    assert result["equivalence"]["reason"] == "UndefinedColumn"
    assert result["outcome"] == "inconclusive"
    assert job["measured_trials"] == 40 and result["summary"]["failed_pairs"] == 0
    assert result["cleanup_verified"]
    pristine()
