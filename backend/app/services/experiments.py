"""The only interface to the offline worker. Never transmit a proposed DDL or rewrite."""

import socket
from collections import OrderedDict
from pathlib import Path
from threading import Lock

from pydantic import ValidationError

from ..core.config import RESPONSE_BYTES
from ..core.errors import Failure
from ..schemas.models import Error, Experiment, Proposals, Query, Submission

SOCKET = Path("/coord/worker.sock")
ADMISSION = Path("/coord/admission")


class Issued:
    def __init__(self) -> None:
        self.entries: OrderedDict[str, Query] = OrderedDict()
        self.lock = Lock()

    def remember(self, query: Query, proposals: Proposals) -> Proposals:
        with self.lock:
            for candidate in proposals.candidates:
                self.entries[candidate.candidate_id] = query
                self.entries.move_to_end(candidate.candidate_id)
                if len(self.entries) > 128:
                    self.entries.popitem(last=False)
        return proposals

    def resolve(self, key: str) -> Submission:
        with self.lock:
            if key not in self.entries:
                raise Failure(
                    409,
                    "stale_candidate",
                    "Analyze again to obtain a current candidate.",
                )
            return Submission(candidate_id=key, query=self.entries[key])


def rpc(command: bytes) -> Experiment:
    try:
        with socket.socket(socket.AF_UNIX) as client:
            client.settimeout(3)
            client.connect(str(SOCKET))
            client.sendall(command + b"\n")
            with client.makefile("rb") as stream:
                payload = stream.readline(RESPONSE_BYTES + 1)
        if len(payload) > RESPONSE_BYTES:
            raise Failure(413, "too_large", "Experiment exceeds the response limit.")
        try:
            return Experiment.model_validate_json(payload)
        except ValidationError:
            error = Error.model_validate_json(payload)
            raise Failure(
                {"busy": 429, "unknown_experiment": 404}.get(error.code, 503),
                error.code,
                error.message,
            ) from None
    except (OSError, ValidationError) as exc:
        raise Failure(
            503, "worker_unavailable", "Local experiment worker unavailable."
        ) from exc
