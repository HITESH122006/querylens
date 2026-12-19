import logging
import os
from pathlib import Path

import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .api.history import router as history_router
from .api.routes import router
from .core.boundary import Boundary
from .core.config import VERSION, Settings
from .core.errors import install_errors
from .services.history import History
from .services.live import Live


def create_app(settings: Settings) -> FastAPI:
    app = FastAPI(
        title="QueryLens",
        version=VERSION,
        docs_url=None,
        redoc_url=None,
        openapi_url=None if settings.hosted else "/openapi.json",
    )
    app.state.settings = settings
    app.state.live = Live()
    if not settings.hosted:
        app.state.history = History(settings.history_path)
        app.include_router(history_router)
    install_errors(app)
    app.include_router(router)
    app.add_middleware(Boundary, settings=settings)
    if settings.hosted:
        return app
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.origins,
        allow_methods=["GET", "POST", "DELETE"],
        allow_headers=["Content-Type", "X-QueryLens"],
    )
    return app


def verify_mounts(settings: Settings) -> None:
    if settings.hosted:
        mounts = [
            line.split() for line in Path("/proc/mounts").read_text().splitlines()
        ]
        if not any(row[1:3] == ["/history", "tmpfs"] for row in mounts):
            raise RuntimeError(
                "Hosted API requires isolated temporary history storage."
            )
        if any(
            Path(p).exists()
            for p in (
                "/run/secrets/admin",
                "/var/run/docker.sock",
                settings.history_path,
            )
        ):
            raise RuntimeError("Unexpected privileged or persistent API mount.")


if __name__ == "__main__":
    logging.getLogger("sqlglot").setLevel(logging.ERROR)
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    os.umask(0o077)
    settings = Settings.load()
    verify_mounts(settings)
    # Only local Compose publishes the container port on host loopback.
    uvicorn.run(
        create_app(settings),
        host="0.0.0.0",
        port=8000,
        proxy_headers=False,
        access_log=False,
        limit_concurrency=32,
        timeout_graceful_shutdown=15,
    )
