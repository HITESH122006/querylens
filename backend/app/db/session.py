import fcntl
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from threading import Event

import psycopg
from fastapi import Request
from pydantic import ValidationError

from feasibility.database import TABLES, reader

from ..core.errors import Failure
from ..schemas.models import Catalog
from ..services.experiments import ADMISSION


class Cancellation:
    def __init__(self) -> None:
        self.disconnected = Event()
        self.connection: psycopg.Connection | None = None

    def cancel(self) -> None:
        self.disconnected.set()
        conn = self.connection
        if conn and not conn.closed:
            conn.cancel_safe(timeout=1)

    def check(self) -> None:
        if self.disconnected.is_set():
            raise Failure(499, "cancelled", "Client disconnected.")


def catalog(conn: psycopg.Connection) -> Catalog:
    try:
        data = Catalog.model_validate_json(Path("/catalog/schema.json").read_bytes())
        counts = {table.name: table.rows for table in data.tables}
        row = conn.execute("SELECT count(*) FROM shop.customers").fetchone()
        if row and row[0] == counts.get("customers") and set(counts) == set(TABLES):
            return data
    except (OSError, ValidationError):
        pass
    raise Failure(
        503, "catalog_unavailable", "Refresh the local catalog with scripts/api."
    )


@contextmanager
def session(
    request: Request, dataset_id: str | None = None
) -> Iterator[tuple[psycopg.Connection, Catalog]]:
    cancellation: Cancellation = request.state.cancellation
    cancellation.check()
    try:
        with ADMISSION.open("rb") as gate:
            try:
                fcntl.flock(gate, fcntl.LOCK_SH | fcntl.LOCK_NB)
            except BlockingIOError as exc:
                raise Failure(
                    429,
                    "benchmark_active",
                    "Experiment in progress. Retry after cleanup.",
                ) from exc
            with reader("baseline") as conn:
                cancellation.connection = conn
                try:
                    cancellation.check()
                    data = catalog(conn)
                    if dataset_id and data.dataset_id != dataset_id:
                        raise Failure(404, "unknown_dataset", "Dataset is not active.")
                    cancellation.check()
                    yield conn, data
                finally:
                    cancellation.connection = None
    except OSError as exc:
        raise Failure(
            503, "database_unavailable", "Local database is unavailable."
        ) from exc
