"""Trusted orchestration. Every client query runs under the lens reader."""

import fcntl
import json
from contextlib import suppress
from pathlib import Path
from threading import Event, Thread
from time import monotonic
from typing import Any

import psycopg

from backend.app.schemas.models import (
    Analysis,
    BuiltIndex,
    Candidate,
    Catalog,
    Check,
    Experiment,
    Results,
    Submission,
    Summary,
    Trial,
)
from backend.app.services.analysis import check_policy, profile
from backend.app.services.candidates import propose, schema_id
from backend.app.services.experiments import ADMISSION
from feasibility.benchmark import PROTOCOL, run_pairs, summarize
from feasibility.database import on_connect, reader
from feasibility.datasets.generator import manifest
from feasibility.equivalence import compare, except_all
from feasibility.export_catalog import read_catalog
from feasibility.plan_extractor import explain
from feasibility.provision import build_index, clone, exclusive

Pairs = list[list[dict[str, Any]]]


class Stale(Exception):
    pass


class Interrupted(Exception):
    pass


class CleanupFailed(Exception):
    pass


def samples(raw: Pairs) -> list[list[Trial]]:
    def sample(trial: dict[str, Any]) -> Trial:
        node = trial.get("Plan", {})
        return Trial(
            execution_ms=trial.get("Execution Time"),
            planning_ms=trial.get("Planning Time"),
            shared_hits=node.get("Shared Hit Blocks"),
            shared_reads=node.get("Shared Read Blocks"),
            temp_reads=node.get("Temp Read Blocks"),
            temp_writes=node.get("Temp Written Blocks"),
            error=trial.get("error") if trial else "interrupted",
            sqlstate=trial.get("sqlstate"),
        )

    return [[sample(t) for t in pair] for pair in raw]


def verdict(result: Results, pairs: Pairs) -> None:
    status = result.equivalence.status if result.equivalence else "inconclusive"
    summary = Summary.model_validate(summarize(pairs, status))
    result.summary = summary
    if summary.baseline and summary.candidate:
        a, b = summary.baseline.median, summary.candidate.median
        summary.delta_ms = b - a
        if min(a, b) <= 0.001:
            summary.speedup = summary.change_pct = None
            summary.classification = "inconclusive"
    if status == "different":
        result.outcome = "rejected"
        result.explanation = "Complete results differ on this dataset."
    elif status != "equivalent_on_dataset":
        result.explanation = (
            "Equivalence could not be established within the supported bounds."
        )
    elif summary.classification == "inconclusive":
        result.explanation = "Requires 20 complete pairs, ≥10% and >1 ms median change and ≥16 paired wins or losses."
    else:
        result.outcome = (
            "measured_improvement"
            if summary.classification == "improvement"
            else "measured_regression"
        )
        result.explanation = "Equivalent on this dataset. All 20 pairs completed and the 10%, >1 ms and 16-pair thresholds passed."


def approved(submission: Submission, catalog: Catalog, analysis: Analysis) -> Candidate:
    if catalog.dataset_id == submission.query.dataset_id:
        for item in propose(submission.query, catalog, analysis).candidates:
            if item.candidate_id == submission.candidate_id:
                return item
    raise Stale


def restore(cluster: psycopg.Connection) -> None:
    # Leave the pristine disposable clone expected by the offline Phase 0 tests.
    cluster.execute("DROP DATABASE IF EXISTS candidate WITH (FORCE)")
    clone(cluster, "candidate")


class Run:
    def __init__(self, job: Experiment, submission: Submission, deadline: float):
        self.job = job
        self.submission = submission
        self.deadline = deadline
        self.connections: list[psycopg.Connection] = []
        self.clone_started = False
        self.done = Event()
        self.result = Results()
        self.pairs: Pairs = []
        self.warmups: Pairs = []

    def check(self) -> None:
        self.job.measured_trials = sum(bool(t) for pair in self.pairs for t in pair)
        if self.job.cancel_requested or monotonic() >= self.deadline:
            raise Interrupted

    def register(self, conn: psycopg.Connection) -> None:
        self.check()
        self.connections.append(conn)

    def interrupt(self) -> None:
        # Retry across races between cancellation and dispatch to libpq.
        while not self.done.wait(0.05):
            if self.job.cancel_requested or monotonic() >= self.deadline:
                for conn in self.connections.copy():
                    if not conn.closed:
                        with suppress(psycopg.Error):
                            conn.cancel_safe(timeout=1)

    def execute(self) -> None:
        started = monotonic()
        self.job.status = "preparing"
        self.job.total_trials = 2 * PROTOCOL["pairs"]
        try:
            with ADMISSION.open("rb") as gate:
                while True:
                    self.check()
                    try:
                        fcntl.flock(gate, fcntl.LOCK_EX | fcntl.LOCK_NB)
                        break
                    except BlockingIOError:
                        self.done.wait(0.05)
                with exclusive() as cluster:
                    token = on_connect.set(self.register)
                    watcher = Thread(target=self.interrupt, daemon=True)
                    watcher.start()
                    try:
                        self.register(cluster)
                        self.measure(cluster)
                        self.check()
                    finally:
                        self.done.set()
                        watcher.join()
                        on_connect.reset(token)
                        try:
                            if self.clone_started:
                                restore(cluster)
                            self.result.cleanup_verified = manifest(
                                "candidate"
                            ) == manifest("source")
                            if not self.result.cleanup_verified:
                                raise CleanupFailed
                        except Exception as exc:  # noqa: BLE001
                            raise CleanupFailed from exc
        finally:
            self.result.pairs = samples(self.pairs)
            self.result.warmups = samples(self.warmups)
            self.result.wall_ms = (monotonic() - started) * 1000
        self.check()
        verdict(self.result, self.pairs)

    def measure(self, cluster: psycopg.Connection) -> None:
        query = self.submission.query
        check_policy(query.sql)
        data = Catalog.model_validate(read_catalog("baseline"))
        with reader("baseline") as conn:
            analysis = profile(conn, query.sql, data, "actual")
        candidate = approved(self.submission, data, analysis)
        before = manifest("baseline")
        expected = json.loads(Path(f"/manifests/{data.dataset_id}.json").read_bytes())[
            0
        ]
        if before != expected or expected["schema_version"] != data.version:
            raise Stale
        self.check()
        self.clone_started = True
        clone(cluster, "candidate")
        if (
            manifest("candidate") != before
            or schema_id(Catalog.model_validate(read_catalog("candidate")))
            != candidate.schema_fingerprint
        ):
            raise Stale
        self.check()
        if candidate.kind == "btree":
            self.result.index = BuiltIndex.model_validate(
                build_index(candidate.relation, candidate.columns)
            )
        after = Catalog.model_validate(read_catalog("candidate"))
        queries = [query.sql, candidate.rewritten_sql or query.sql]
        with reader("baseline") as left, reader("candidate") as right:
            self.result.estimates = [
                explain(left, queries[0]),
                explain(right, queries[1]),
            ]
            self.result.profiles = [
                profile(left, queries[0], data, "actual"),
                profile(right, queries[1], after, "actual"),
            ]
            self.check()
            self.job.status = "verifying"
            start = monotonic()
            # Keep a server error during comparison from poisoning later trials.
            with (
                left.transaction(force_rollback=True),
                right.transaction(force_rollback=True),
            ):
                check = compare(left, right, *queries)
            if (
                candidate.kind == "date_range"
                and check["status"] == "equivalent_on_dataset"
                and not check["ordered"]
            ):
                check["same_snapshot_except_all"] = except_all(left, *queries)
                if not check["same_snapshot_except_all"]:
                    check["status"] = "different"
            self.result.equivalence = Check(
                wall_ms=(monotonic() - start) * 1000, **check
            )
            self.check()
            self.job.status = "warming_up"
            run_pairs(
                (left, right), queries, PROTOCOL["warmups"], self.warmups, self.check
            )
            self.job.status = "benchmarking"
            run_pairs((left, right), queries, PROTOCOL["pairs"], self.pairs, self.check)
        self.job.status = "verifying"
        self.result.baseline_intact = (
            manifest("baseline") == before
            and schema_id(Catalog.model_validate(read_catalog("baseline")))
            == candidate.schema_fingerprint
        )
        self.result.candidate_data_intact = (
            manifest("candidate")["tables"] == before["tables"]
        )
        if not self.result.baseline_intact or not self.result.candidate_data_intact:
            raise Stale
