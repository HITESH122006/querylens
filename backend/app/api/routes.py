from fastapi import APIRouter, Request

from feasibility.plan_extractor import explain

from ..core.config import REQUEST_BYTES, RESPONSE_BYTES, VERSION
from ..db.session import session
from ..schemas.models import Capabilities, Catalog, Dataset, Error, Health, Readiness
from ..services.analysis import analyze, validate_query

router = APIRouter(
    prefix="/api/v1",
    responses={
        s: {"model": Error}
        for s in (400, 403, 404, 408, 413, 415, 422, 429, 500, 503, 504)
    },
)


@router.get("/health")
def health() -> Health:
    return Health(version=VERSION)


@router.get("/readiness")
def readiness(request: Request) -> Readiness:
    with session(request) as (conn, _):
        explain(conn, "SELECT id FROM shop.orders WHERE id=1", "profile")
    return Readiness(database=True, analysis=True)


@router.get("/capabilities")
def capabilities(request: Request) -> Capabilities:
    return Capabilities(
        supported=[
            "Single ASCII SELECT",
            "Equality joins and restricted LEFT JOIN",
            "WHERE, BETWEEN, IN including one subquery",
            "GROUP BY and HAVING",
            "COUNT, MIN, MAX, SUM, AVG, EXTRACT(YEAR)",
            "Single-table ORDER BY including id and optional LIMIT",
        ],
        unsupported=[
            "Writes and DDL",
            "Multiple statements or semicolons",
            "Comments",
            "Quoted identifiers",
            "CTEs, windows, set operations and locks",
            "Other functions, casts and external relations",
        ],
        modes=["estimated", "actual"],
        limits={
            "sql_bytes": 8192,
            "ast_nodes": 300,
            "depth": 32,
            "limit_rows": 10000,
            "statement_ms": 5000,
            "lock_ms": 500,
            "work_mem_mib": 4,
            "temp_file_mib": 32,
            "concurrent": request.app.state.settings.concurrency,
            "request_bytes": REQUEST_BYTES,
            "response_bytes": RESPONSE_BYTES,
        },
    )


@router.get("/datasets")
def datasets(request: Request) -> list[Dataset]:
    with session(request) as (_, data):
        return [
            Dataset(
                id=data.dataset_id,
                version=data.version,
                description="Synthetic shop with skewed orders and correlated refunds.",
                table_count=len(data.tables),
                row_count=sum(t.rows for t in data.tables),
            )
        ]


@router.get("/datasets/{dataset_id}/schema")
def schema(request: Request, dataset_id: str) -> Catalog:
    with session(request, dataset_id) as (_, data):
        return data


router.post("/queries/validate")(validate_query)
router.post("/analyses")(analyze)
