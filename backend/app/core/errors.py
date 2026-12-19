from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from psycopg import Error as DatabaseError

from ..schemas.models import Error


class Failure(Exception):
    def __init__(self, status: int, code: str, message: str, retry: int = 1):
        self.retry = retry
        self.status = status
        self.detail = Error(code=code, message=message)


def error(status: int, code: str, message: str) -> JSONResponse:
    return JSONResponse(Error(code=code, message=message).model_dump(), status)


def database_error(exc: DatabaseError) -> Failure:
    state = exc.sqlstate or ""
    if state in ("57014", "55P03"):
        return Failure(504, "timeout", "Query cancelled or time limit reached.")
    if state.startswith(("53", "54")):
        return Failure(503, "resource_limit", "Database resource limit reached.")
    if state.startswith(("22", "42")) and state != "42501":
        messages = {
            "42703": "Unknown column.",
            "42601": "Invalid SQL syntax.",
            "42803": "Check grouping and aggregate expressions.",
            "42702": "Qualify ambiguous column names.",
        }
        return Failure(
            422,
            "invalid_sql",
            messages.get(state, "Check SQL names, values and types."),
        )
    return Failure(503, "database_unavailable", "Lab database is unavailable.")


def install_errors(app: FastAPI) -> None:
    @app.exception_handler(Failure)
    async def failure(_: Request, exc: Failure) -> JSONResponse:
        return JSONResponse(
            exc.detail.model_dump(),
            exc.status,
            headers={"Retry-After": str(exc.retry)} if exc.status == 429 else None,
        )

    @app.exception_handler(RequestValidationError)
    async def invalid(_: Request, exc: RequestValidationError) -> JSONResponse:
        return error(
            422,
            "invalid_request",
            "Check the request fields, identifiers and SQL length.",
        )

    @app.exception_handler(DatabaseError)
    async def database(request: Request, exc: DatabaseError) -> JSONResponse:
        return await failure(request, database_error(exc))
