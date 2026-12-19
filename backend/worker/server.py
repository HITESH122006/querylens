"""Single local consumer, two waiting slots and bounded volatile results."""

import fcntl
import logging
import os
import signal
from collections import deque
from datetime import UTC, datetime
from socketserver import StreamRequestHandler, UnixStreamServer
from threading import Condition, Thread
from time import monotonic
from uuid import UUID, uuid4

import psycopg
from pydantic import ValidationError

from backend.app.core.config import RESPONSE_BYTES
from backend.app.schemas.models import Error, Experiment, Stage, Submission
from backend.app.services.experiments import ADMISSION, SOCKET
from feasibility.benchmark import PROTOCOL
from feasibility.provision import exclusive

from .engine import CleanupFailed, Interrupted, Run, Stale, restore


def now() -> str:
    return datetime.now(UTC).isoformat()


class Manager:
    def __init__(self) -> None:
        self.jobs: dict[str, Experiment] = {}
        self.waiting: deque[Run] = deque()
        self.condition = Condition()
        self.active: Run | None = None
        Thread(target=self.consume, daemon=True).start()

    def handle(self, message: bytes) -> Experiment | Error:
        with self.condition:
            if message.startswith(b"{"):
                submission = Submission.model_validate_json(message)
                if len(self.waiting) + int(self.active is not None) >= 3:
                    return Error(code="busy", message="Experiment queue is full.")
                job = Experiment(
                    experiment_id=str(uuid4()),
                    candidate_id=submission.candidate_id,
                    created_at=now(),
                )
                self.jobs[job.experiment_id] = job
                self.waiting.append(
                    Run(job, submission, monotonic() + PROTOCOL["seconds"])
                )
                self.condition.notify()
                return job.model_copy()
            action, key = message.decode().strip().split(" ")
            if action not in ("get", "cancel"):
                raise ValueError
            found = self.jobs.get(str(UUID(key)))
            if not found:
                return Error(
                    code="unknown_experiment", message="Experiment expired or unknown."
                )
            if action == "cancel" and not found.completed_at:
                found.cancel_requested = True
                for run in self.waiting:
                    if run.job is found:
                        self.waiting.remove(run)
                        self.finish(run, "cancelled", None)
                        break
            return found.model_copy()

    def finish(self, run: Run, status: Stage, error: str | None) -> None:
        job = run.job
        if job.status != "queued":
            job.results = run.result
        job.status = status
        job.error = error
        job.completed_at = now()
        if len(job.model_dump_json(by_alias=True).encode()) >= RESPONSE_BYTES:
            run.result.estimates = []
            run.result.profiles = []
            job.error = "response_limit"
            job.status = "failed"
        if (
            job.status != "completed"
            and job.results
            and job.results.outcome.startswith("measured_")
        ):
            job.results.outcome = "inconclusive"
            job.results.explanation = "Experiment did not complete successfully."
        completed = [key for key, item in self.jobs.items() if item.completed_at]
        for key in completed[:-16]:
            del self.jobs[key]

    def consume(self) -> None:
        while True:
            with self.condition:
                self.condition.wait_for(lambda: bool(self.waiting))
                self.active = run = self.waiting.popleft()
            error = None
            try:
                run.execute()
            except Stale:
                error = "stale_candidate"
            except CleanupFailed:
                error = "cleanup_failed"
            except Interrupted:
                error = "interrupted"
            except psycopg.Error as exc:
                error = (
                    "statement_timeout" if exc.sqlstate == "57014" else "database_error"
                )
            except Exception as exc:  # noqa: BLE001 - keep the next job runnable
                logging.error("Experiment failed (%s)", type(exc).__name__)
                error = "worker_error"
            with self.condition:
                status: Stage = "failed" if error else "completed"
                if error != "cleanup_failed":
                    if run.job.cancel_requested:
                        status, error = "cancelled", None
                    elif monotonic() >= run.deadline or error == "statement_timeout":
                        status, error = "timed_out", "timeout"
                self.finish(run, status, error)
                self.active = None
                self.condition.notify_all()

    def drain(self) -> None:
        # Stop accepting requests first. Cleanup still runs outside cancellation.
        with self.condition:
            self.waiting.clear()
            if self.active:
                self.active.job.cancel_requested = True
                self.condition.wait_for(lambda: self.active is None, timeout=35)


class Handler(StreamRequestHandler):
    manager: Manager

    def handle(self) -> None:
        self.connection.settimeout(2)
        try:
            message = self.rfile.readline(20000)
            if not message.endswith(b"\n"):
                raise ValueError
            reply = self.manager.handle(message)
        except (ValueError, ValidationError, RecursionError):
            reply = Error(code="invalid_request", message="Invalid worker request.")
        self.wfile.write(reply.model_dump_json(by_alias=True).encode() + b"\n")


def serve() -> None:
    os.umask(0o077)
    ADMISSION.touch()
    with ADMISSION.open("rb") as gate:
        fcntl.flock(gate, fcntl.LOCK_EX)
        with exclusive() as cluster:
            restore(cluster)
        SOCKET.unlink(missing_ok=True)
        Handler.manager = Manager()
        server = UnixStreamServer(str(SOCKET), Handler)

    def shutdown(signum: int, frame: object) -> None:
        Thread(target=server.shutdown, daemon=True).start()

    signal.signal(signal.SIGTERM, shutdown)
    signal.signal(signal.SIGINT, shutdown)
    with server:
        server.serve_forever()
    Handler.manager.drain()


if __name__ == "__main__":
    serve()
