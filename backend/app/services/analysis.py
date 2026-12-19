import psycopg
from fastapi import Request

from feasibility.plan_analyzer import operations
from feasibility.plan_extractor import explain, normalize
from feasibility.recommendations import recommend
from feasibility.sql_validation import Unsupported, validate

from ..core.errors import Failure, database_error
from ..db.session import session
from ..schemas.models import (
    Analysis,
    AnalysisRequest,
    Catalog,
    LiveAnalysis,
    Mode,
    Query,
    Validation,
)
from .live import provenance


def check_policy(sql: str) -> None:
    try:
        validate(sql)
    except Unsupported as exc:
        if str(exc) == "parse failed":
            raise Failure(422, "invalid_sql", "SQL could not be parsed.") from exc
        raise Failure(
            422,
            "unsupported_sql",
            "Use one supported SELECT without a semicolon or comments.",
        ) from exc
    except ValueError as exc:
        raise Failure(422, "invalid_sql", "Invalid SQL literal.") from exc


def validate_query(request: Request, query: Query) -> Validation:
    try:
        check_policy(query.sql)
    except Failure as failure:
        return Validation(
            status="unsupported"
            if failure.detail.code == "unsupported_sql"
            else "invalid",
            semantic="not_checked",
            findings=[failure.detail],
        )
    try:
        with session(request, query.dataset_id) as (conn, _):
            explain(conn, query.sql)
    except psycopg.Error as exc:
        db_failure = database_error(exc)
        if db_failure.status != 422:
            raise db_failure from exc
        return Validation(
            status="invalid", semantic="failed", findings=[db_failure.detail]
        )
    return Validation(status="supported", semantic="passed", findings=[])


def analyze(request: Request, query: AnalysisRequest) -> LiveAnalysis:
    check_policy(query.sql)
    with session(request, query.dataset_id) as (conn, data):
        result = profile(conn, query.sql, data, query.mode)
        details = provenance(
            query,
            data,
            conn.info.parameter_status("server_version")
            or str(conn.info.server_version),
        )
    return request.app.state.live.remember(request.state.owner, details, result)


def profile(conn: psycopg.Connection, sql: str, data: Catalog, mode: Mode) -> Analysis:
    raw = explain(conn, sql, "profile" if mode == "actual" else "estimated")
    plan = normalize(raw)
    indexes = {
        t.name: [i.keys for i in t.indexes if i.plain_btree and i.keys]
        for t in data.tables
    }
    return Analysis.model_validate(
        {
            "dataset_id": data.dataset_id,
            "mode": mode,
            "raw": raw,
            "normalized": plan,
            "operations": operations(plan),
            "recommendations": recommend(sql, plan, indexes),
        }
    )
