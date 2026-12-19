"""The only interface to the offline worker. Never transmit a proposed DDL or rewrite."""

import socket
from pathlib import Path

from pydantic import ValidationError

from ..core.config import RESPONSE_BYTES
from ..core.errors import Failure
from ..schemas.models import Error, Experiment

SOCKET = Path("/coord/worker.sock")
ADMISSION = Path("/coord/admission")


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
            503, "worker_unavailable", "Lab experiment worker unavailable."
        ) from exc
