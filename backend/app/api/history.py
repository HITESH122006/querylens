from uuid import UUID

from fastapi import APIRouter, Request

from ..schemas.models import Cancel, Record, RecordInfo

router = APIRouter(prefix="/api/v1/history")


@router.post("/analyses/{analysis_id}")
def save_analysis(request: Request, analysis_id: UUID, body: Cancel) -> RecordInfo:
    state = request.app.state
    return state.history.save(
        state.live.analysis(request.state.owner, str(analysis_id))
    )


@router.post("/experiments/{experiment_id}")
def save_experiment(request: Request, experiment_id: UUID, body: Cancel) -> RecordInfo:
    state = request.app.state
    return state.history.save(state.live.job(request.state.owner, str(experiment_id)))


@router.get("")
def records(request: Request) -> list[RecordInfo]:
    return request.app.state.history.list()


@router.get("/{record_id}")
def record(request: Request, record_id: UUID) -> Record:
    return request.app.state.history.get(str(record_id))


@router.delete("/{record_id}", status_code=204)
def delete(request: Request, record_id: UUID) -> None:
    request.app.state.history.delete(str(record_id))
