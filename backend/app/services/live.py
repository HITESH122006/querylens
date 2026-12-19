"""Ephemeral ownership and server provenance. Never persist session identifiers."""

from collections import OrderedDict
from datetime import UTC, datetime
from threading import Lock
from time import monotonic
from typing import Literal
from uuid import uuid4

from ..core.config import RESPONSE_BYTES
from ..core.errors import Failure
from ..schemas.models import (
    Analysis,
    Catalog,
    LiveAnalysis,
    LiveExperiment,
    Proposals,
    Provenance,
    Query,
    Submission,
)
from .candidates import schema_id
from .experiments import rpc


def timestamp() -> str:
    return datetime.now(UTC).isoformat()


def provenance(query: Query, catalog: Catalog, version: str) -> Provenance:
    return Provenance(
        dataset_id=query.dataset_id,
        dataset_version=catalog.version,
        schema_version=catalog.version,
        schema_fingerprint=schema_id(catalog),
        postgres_version=version,
        sql=query.sql,
        captured_at=timestamp(),
    )


class Recent[T]:
    def __init__(self, limit: int, seconds: int):
        self.entries: OrderedDict[tuple[str, str], tuple[float, T]] = OrderedDict()
        self.lock = Lock()
        self.limit = limit
        self.seconds = seconds

    def add(self, owner: str, key: str, value: T) -> None:
        with self.lock:
            self.entries[owner, key] = (monotonic() + self.seconds, value)
            self.entries.move_to_end((owner, key))
            if len(self.entries) > self.limit:
                self.entries.popitem(last=False)

    def get(self, owner: str, key: str) -> T | None:
        with self.lock:
            item = self.entries.get((owner, key))
            if item and item[0] > monotonic():
                return item[1]
            self.entries.pop((owner, key), None)
            return None


class Live:
    def __init__(self) -> None:
        self.analyses = Recent[bytes](32, 900)
        self.issued = Recent[Provenance](128, 900)
        self.jobs = Recent[Provenance](128, 7200)

    def remember(
        self, owner: str, details: Provenance, analysis: Analysis
    ) -> LiveAnalysis:
        value = LiveAnalysis(
            **dict(analysis), analysis_id=str(uuid4()), provenance=details
        )
        payload = value.model_dump_json(by_alias=True).encode()
        if len(payload) > RESPONSE_BYTES:
            raise Failure(413, "too_large", "Analysis exceeds the response limit.")
        self.analyses.add(owner, value.analysis_id, payload)
        return value

    def analysis(self, owner: str, key: str) -> LiveAnalysis:
        payload = self.analyses.get(owner, key)
        if not payload:
            raise Failure(
                404,
                "unknown_analysis",
                "Analysis expired or unknown. Run the query again.",
            )
        return LiveAnalysis.model_validate_json(payload)

    def issue(self, owner: str, details: Provenance, proposals: Proposals) -> Proposals:
        for candidate in proposals.candidates:
            self.issued.add(
                owner,
                candidate.candidate_id,
                details.model_copy(update={"proposal": candidate}),
            )
        return proposals

    def start(self, owner: str, key: str) -> LiveExperiment:
        details = self.issued.get(owner, key)
        if not details:
            raise Failure(
                409, "stale_candidate", "Analyze again to obtain a current candidate."
            )
        submission = Submission(
            candidate_id=key,
            query=Query(dataset_id=details.dataset_id, sql=details.sql),
        )
        job = rpc(submission.model_dump_json().encode())
        self.jobs.add(owner, job.experiment_id, details)
        return LiveExperiment(**dict(job), provenance=details)

    def job(
        self, owner: str, key: str, action: Literal["get", "cancel"] = "get"
    ) -> LiveExperiment:
        details = self.jobs.get(owner, key)
        if not details:
            raise Failure(404, "unknown_experiment", "Experiment expired or unknown.")
        job = rpc(f"{action} {key}".encode())
        if (
            job.experiment_id != key
            or not details.proposal
            or job.candidate_id != details.proposal.candidate_id
        ):
            raise Failure(503, "worker_unavailable", "Unexpected worker response.")
        return LiveExperiment(**dict(job), provenance=details)
