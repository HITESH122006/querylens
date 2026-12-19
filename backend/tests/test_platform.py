import sqlite3
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from backend.app.core import visitors
from backend.app.core.config import Settings
from backend.app.main import create_app, verify_mounts
from backend.app.services import history
from backend.app.services.live import Recent
from backend.tests.test_api import ACTUAL, QUERY
from backend.tests.test_experiments import propose, wait

ORIGIN = "https://127.0.0.1:8443"


def hosted(**settings):
    return create_app(
        Settings(profile="hosted", origin=ORIGIN, environment="production", **settings)
    )


def visitor(app):
    return TestClient(
        app,
        base_url=ORIGIN + "/api/v1/",
        headers={"Origin": ORIGIN, "X-QueryLens": "1"},
    )


def local(path):
    return TestClient(
        create_app(Settings(history_path=str(path))),
        base_url="http://localhost:8000/api/v1/",
    )


@pytest.mark.parametrize("mode", ["actual", "estimated"])
def test_explicit_sqlite_and_restart(tmp_path, mode):
    path = tmp_path / "history.db"
    with local(path) as api:
        result = api.post("analyses", json={**ACTUAL, "mode": mode}).json()
        key = result["analysis_id"]
        assert not path.exists()
        assert result["provenance"]["postgres_version"].startswith("17")
        save = "history/analyses/" + key
        assert api.post(save, json={"execution_ms": 0}).status_code == 422
        assert api.post("history/analyses/" + str(uuid4()), json={}).status_code == 404
        assert api.get("history").json() == []
        first = api.post(save, json={}).json()
        assert api.post(save, json={}).json() == first
        assert api.get("history").json() == [first]
    with sqlite3.connect(path) as db:
        assert db.execute("PRAGMA user_version").fetchone() == (1,)
    with local(path) as api:
        assert api.get("analyses/" + key).status_code == 404
        assert api.get("history/" + key).json()["evidence"] == result
        assert api.delete("history/" + key).status_code == 204
        assert api.get("history/" + key).status_code == 404
        assert api.get("history").json() == []


def test_future_migration_refused(tmp_path):
    path = tmp_path / "future"
    with sqlite3.connect(path) as db:
        db.execute("PRAGMA user_version=99")
    assert local(path).get("history").json()["code"] == "history_version"


def test_size_and_capacity(tmp_path, monkeypatch):
    with local(tmp_path / "history") as api:
        save = (
            "history/analyses/"
            + api.post("analyses", json=ACTUAL).json()["analysis_id"]
        )
        with monkeypatch.context() as patch:
            patch.setattr(history, "RESPONSE_BYTES", 256)
            assert api.post(save, json={}).status_code == 413
        monkeypatch.setattr(history, "MAX_STORAGE", 128)
        assert api.post(save, json={}).status_code == 507
        assert api.get("history").json() == []


@pytest.mark.parametrize("cancel", [False, True])
def test_terminal_evidence(tmp_path, cancel):
    with local(tmp_path / "history") as api:
        c = propose(api)["candidates"][0]
        key = api.post("experiments", json={"candidate_id": c["candidate_id"]}).json()[
            "experiment_id"
        ]
        route = "experiments/" + key
        assert api.post("history/" + route, json={}).status_code == 409
        if cancel:
            api.post(route + "/cancel", json={})
        job = wait(api, route)
        assert job["status"] == ("cancelled" if cancel else "completed")
        assert api.post("history/" + route, json={}).is_success
        assert api.get("history/" + key).json()["evidence"] == job


@pytest.mark.parametrize(
    "args",
    [
        {},
        {"environment": "production"},
        {"origin": ORIGIN},
        {"environment": "production", "origin": "http://example.com"},
        {"environment": "production", "origin": "https://example.com/path"},
        {"environment": "production", "origin": ORIGIN, "concurrency": 3},
        {"environment": "production", "origin": "https://example..test"},
    ],
)
def test_hosted_fails_closed(args):
    with pytest.raises(ValidationError):
        Settings(profile="hosted", **args)


@pytest.mark.parametrize("flag", ["on", "yes", "1", "TRUE", ""])
def test_public_gate_requires_explicit_boolean(monkeypatch, flag):
    monkeypatch.setenv("QUERYLENS_PROFILE", "hosted")
    monkeypatch.setenv("QUERYLENS_ENV", "production")
    monkeypatch.setenv("QUERYLENS_ORIGIN", ORIGIN)
    monkeypatch.setenv("QUERYLENS_PUBLIC_EXPERIMENTS", flag)
    with pytest.raises(ValueError, match="QUERYLENS_PUBLIC_EXPERIMENTS"):
        Settings.load()


def test_gate_and_no_public_history():
    app = hosted()
    assert not hasattr(app.state, "history")
    with visitor(app) as api:
        assert api.get("datasets").status_code == 401
        reply = api.get("capabilities")
        assert all(
            k in reply.headers["set-cookie"]
            for k in ["__Host-", "HttpOnly", "Secure", "SameSite=strict", "Path=/"]
        )
        assert reply.json()["experiments"] is False
        assert api.get("history").status_code == 404
        assert api.get("/openapi.json").status_code == 404
        assert api.post("analyses", json=ACTUAL).json()["recommendations"]
        assert (
            api.post("experiments", json={"candidate_id": "0" * 64}).status_code == 403
        )
        assert api.post("history/analyses/" + str(uuid4()), json={}).status_code == 404


def test_origin_and_host():
    with visitor(hosted()) as api:
        assert api.get("capabilities", headers={"Host": "evil.test"}).status_code == 400
        assert (
            api.get(
                "capabilities", headers={"sec-fetch-site": "cross-site"}
            ).status_code
            == 403
        )
        api.get("capabilities")
        assert (
            api.post(
                "analyses", json=ACTUAL, headers={"origin": "https://other.example"}
            ).status_code
            == 403
        )
        del api.headers["Origin"]
        assert api.post("analyses", json=ACTUAL).status_code == 403
        del api.headers["X-QueryLens"]
        assert api.get("datasets").status_code == 403


def test_cross_visitor_and_cancellation():
    app = hosted(public_experiments=True, polls_minute=1)
    with visitor(app) as a, visitor(app) as b:
        for client in (a, b):
            client.get("capabilities")
        key = a.post("analyses", json=ACTUAL).json()["analysis_id"]
        assert b.get("analyses/" + key).status_code == 404
        assert a.get("analyses/" + key).status_code == 200
        body = {"candidate_id": propose(a)["candidates"][0]["candidate_id"]}
        assert b.post("experiments", json=body).status_code == 409
        job = a.post("experiments", json=body).json()
        route = "experiments/" + job["experiment_id"]
        assert b.get(route).status_code == 404
        assert b.post(route + "/cancel", json={}).status_code == 404
        assert not a.get(route).json()["cancel_requested"]
        assert a.get(route).status_code == 429
        assert a.post(route + "/cancel", json={}).json()["cancel_requested"]
        # Drain via the private test app to avoid spending additional poll quota.
        from time import sleep

        from backend.app.services.experiments import rpc

        for _ in range(300):
            if rpc(("get " + job["experiment_id"]).encode()).completed_at:
                return
            sleep(0.05)
        pytest.fail("worker did not stop")


def test_quotas_and_expiration(monkeypatch):
    app = hosted(
        analysis_minute=1, global_analysis_minute=2, new_sessions=2, session_seconds=600
    )
    now = 1000
    monkeypatch.setattr(visitors, "monotonic", lambda: now)
    with visitor(app) as a, visitor(app) as b, visitor(app) as c:
        a.get("capabilities")
        b.get("capabilities")
        assert c.get("capabilities").status_code == 429
        assert a.post("queries/validate", json=QUERY).is_success
        denied = a.post("analyses", json=ACTUAL)
        assert denied.status_code == 429 and denied.headers["retry-after"] == "60"
        assert denied.json()["code"] == "rate_limit"
        assert b.post("analyses", json=ACTUAL).is_success
        now += 601
        assert a.get("datasets").status_code == 401
        assert c.get("capabilities").is_success


def test_global_and_submission_limits():
    app = hosted(global_analysis_minute=1, public_experiments=True, experiments_hour=1)
    with visitor(app) as a, visitor(app) as b:
        a.get("capabilities")
        b.get("capabilities")
        assert a.post("analyses", json=ACTUAL).is_success
        denied = b.post("analyses", json=ACTUAL)
        assert denied.status_code == 429 and denied.json()["code"] == "rate_limit"
        body = {"candidate_id": "1" * 64}
        assert a.post("experiments", json=body).status_code == 409
        assert a.post("experiments", json=body).status_code == 429
        assert b.post("experiments", json=body).status_code == 409


def test_registry_bounds():
    recent = Recent[int](1, 60)
    recent.add("a", "id", 1)
    recent.add("b", "id", 2)
    assert recent.get("a", "id") is None
    assert recent.get("b", "id") == 2
    expired = Recent[int](1, 0)
    expired.add("a", "id", 1)
    assert expired.get("a", "id") is None


def test_hosted_refuses_reused_local_mount():
    with pytest.raises(RuntimeError, match="temporary history"):
        verify_mounts(hosted().state.settings)


def test_session_capacity_and_expiring_job_guard(monkeypatch):
    app = hosted(sessions=1, session_seconds=600, public_experiments=True)
    now = 1000
    monkeypatch.setattr(visitors, "monotonic", lambda: now)
    with visitor(app) as a, visitor(app) as b:
        a.get("capabilities")
        assert b.get("capabilities").status_code == 429
        now += 300
        assert (
            a.post("experiments", json={"candidate_id": "1" * 64}).json()["code"]
            == "session_expiring"
        )
        now += 301
        assert b.get("capabilities").is_success


def test_hosted_queue_is_global():
    app = hosted(public_experiments=True, experiments_hour=3)
    with visitor(app) as a, visitor(app) as b:
        for client in (a, b):
            client.get("capabilities")
        body = {"candidate_id": propose(a)["candidates"][0]["candidate_id"]}
        assert propose(b)["candidates"][0]["candidate_id"] == body["candidate_id"]
        jobs = [
            (
                client,
                "experiments/"
                + client.post("experiments", json=body).json()["experiment_id"],
            )
            for client in (a, b, a)
        ]
        response = b.post("experiments", json=body)
        assert response.status_code == 429 and response.json()["code"] == "busy"
        for client, path in reversed(jobs):
            assert client.post(path + "/cancel", json={}).is_success
        assert wait(*jobs[0])["status"] == "cancelled"
