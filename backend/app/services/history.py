"""Explicit local saves from a live result. One short SQLite transaction per request."""

import sqlite3
from collections.abc import Iterator
from contextlib import closing, contextmanager

from pydantic import ValidationError

from ..core.config import RESPONSE_BYTES
from ..core.errors import Failure
from ..schemas.models import LiveAnalysis, LiveExperiment, Record, RecordInfo
from .live import timestamp

MAX_RECORDS = 48
MAX_STORAGE = 24 * 1024 * 1024
MIGRATIONS = (
    "CREATE TABLE history (id TEXT PRIMARY KEY, info BLOB NOT NULL, evidence BLOB NOT NULL)",
)


class History:
    def __init__(self, path: str):
        self.path = path

    @contextmanager
    def transaction(self) -> Iterator[sqlite3.Connection]:
        try:
            with closing(sqlite3.connect(self.path, timeout=2)) as db, db:
                db.execute("PRAGMA secure_delete=ON")
                db.execute("PRAGMA max_page_count=8192")
                db.execute("BEGIN IMMEDIATE")
                (version,) = db.execute("PRAGMA user_version").fetchone()
                if not 0 <= version <= len(MIGRATIONS):
                    raise Failure(
                        503, "history_version", "Unsupported history version."
                    )
                for i, sql in enumerate(MIGRATIONS[version:], start=version + 1):
                    db.execute(sql)
                    db.execute(f"PRAGMA user_version={i}")
                yield db
        except (sqlite3.Error, ValidationError) as exc:
            raise Failure(
                503,
                "history_unavailable",
                "Cannot access local history. Check storage and permissions.",
            ) from exc

    def save(self, evidence: LiveAnalysis | LiveExperiment) -> RecordInfo:
        outcome: str
        p = evidence.provenance
        if isinstance(evidence, LiveAnalysis):
            key, outcome = evidence.analysis_id, evidence.mode
        else:
            if not evidence.completed_at:
                raise Failure(
                    409, "not_terminal", "Wait for experiment cleanup before saving."
                )
            key = evidence.experiment_id
            outcome = (
                evidence.results.outcome
                if evidence.status == "completed" and evidence.results
                else evidence.status
            )
        info = RecordInfo(
            record_id=key,
            kind="analysis" if isinstance(evidence, LiveAnalysis) else "experiment",
            dataset_id=p.dataset_id,
            sql=p.sql,
            saved_at=timestamp(),
            outcome=outcome,
        )
        raw = (
            Record(**dict(info), evidence=evidence)
            .model_dump_json(by_alias=True)
            .encode()
        )
        if len(raw) > RESPONSE_BYTES:
            raise Failure(
                413,
                "record_too_large",
                "The complete record exceeds 1 MiB. Nothing was saved.",
            )
        with self.transaction() as db:
            row = db.execute("SELECT info FROM history WHERE id=?", (key,)).fetchone()
            if row:
                return RecordInfo.model_validate_json(row[0])
            count, total = db.execute(
                "SELECT COUNT(*),COALESCE(SUM(length(evidence)),0) FROM history"
            ).fetchone()
            if count >= MAX_RECORDS or total + len(raw) > MAX_STORAGE:
                raise Failure(
                    507,
                    "history_full",
                    "History full. Delete a saved record and retry.",
                )
            db.execute(
                "INSERT INTO history VALUES(?,?,?)",
                (key, info.model_dump_json().encode(), raw),
            )
        return info

    def list(self) -> list[RecordInfo]:
        with self.transaction() as db:
            return [
                RecordInfo.model_validate_json(row[0])
                for row in db.execute("SELECT info FROM history ORDER BY rowid DESC")
            ]

    def get(self, key: str) -> Record:
        with self.transaction() as db:
            row = db.execute(
                "SELECT evidence FROM history WHERE id=?", (key,)
            ).fetchone()
            if row:
                return Record.model_validate_json(row[0])
            raise Failure(404, "unknown_record", "Saved record not found.")

    def delete(self, key: str) -> None:
        with self.transaction() as db:
            if not db.execute("DELETE FROM history WHERE id=?", (key,)).rowcount:
                raise Failure(404, "unknown_record", "Saved record not found.")
