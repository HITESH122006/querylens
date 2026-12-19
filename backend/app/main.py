import logging

import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .api.routes import router
from .core.boundary import Boundary
from .core.config import VERSION, Settings
from .core.errors import install_errors
from .services.experiments import Issued


def create_app(settings: Settings) -> FastAPI:
    app = FastAPI(title="QueryLens", version=VERSION, docs_url=None, redoc_url=None)
    app.state.settings = settings
    app.state.issued = Issued()
    install_errors(app)
    app.include_router(router)
    app.add_middleware(Boundary, settings=settings)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.origins,
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type"],
    )
    return app


if __name__ == "__main__":
    logging.getLogger("sqlglot").setLevel(logging.ERROR)
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    # Only Compose publishes this private container port, on host loopback.
    uvicorn.run(
        create_app(Settings.load()),
        host="0.0.0.0",
        port=8000,
        proxy_headers=False,
        access_log=False,
        limit_concurrency=32,
    )
