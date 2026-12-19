from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

Mode = Literal["estimated", "actual"]
DatasetId = Literal["standard", "small"]


class Query(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    dataset_id: DatasetId
    sql: str = Field(min_length=1, max_length=8192)


class AnalysisRequest(Query):
    mode: Mode


class Error(BaseModel):
    code: str
    message: str


class Validation(BaseModel):
    status: Literal["supported", "unsupported", "invalid"]
    semantic: Literal["passed", "failed", "not_checked"]
    findings: list[Error]


class Health(BaseModel):
    status: Literal["ok"] = "ok"
    version: str


class Readiness(BaseModel):
    database: bool
    analysis: bool


class Capabilities(BaseModel):
    profile: Literal["local", "hosted"]
    experiments: bool
    supported: list[str]
    unsupported: list[str]
    modes: list[Mode]
    limits: dict[str, int]


class Dataset(BaseModel):
    id: DatasetId
    version: int
    description: str
    table_count: int
    row_count: int


class Column(BaseModel):
    name: str
    type: str
    type_oid: int
    primary_key: bool
    nullable: bool


class ForeignKey(BaseModel):
    column: str
    target_table: str
    target_column: str


class Index(BaseModel):
    name: str
    definition: str
    keys: list[str]
    plain_btree: bool


class Table(BaseModel):
    name: str
    rows: int
    estimated_rows: float | None
    pages: int | None
    columns: list[Column]
    foreign_keys: list[ForeignKey]
    indexes: list[Index]


class Catalog(BaseModel):
    dataset_id: DatasetId
    version: int
    tables: list[Table]


class Node(BaseModel):
    # Keep every field from the shared normalizer, including future operator metadata.
    model_config = ConfigDict(extra="allow")
    id: str
    parent: str | None
    children: list["Node"]
    operation: str = Field(alias="Node Type")
    relation: str | None = Field(alias="Relation Name")
    cost: float | None = Field(alias="Total Cost")
    rows: float | None = Field(alias="Plan Rows")
    actual: float | None = Field(alias="Actual Rows")
    loops: int | None = Field(alias="Actual Loops")
    elapsed: float | None = Field(alias="Actual Total Time")
    hits: int | None = Field(alias="Shared Hit Blocks")
    reads: int | None = Field(alias="Shared Read Blocks")


class Plan(BaseModel):
    planning_ms: float | None
    execution_ms: float | None
    root: Node


class Recommendation(BaseModel):
    rule: Literal["SCAN01", "DUP01", "BROAD01", "CARD01"]
    node: str
    evidence: dict[str, Any]
    explanation: str
    action: str
    preconditions: str
    limitations: str
    tradeoff: str | None
    status: Literal["unverified"]


class Analysis(BaseModel):
    dataset_id: DatasetId
    source: Literal["PostgreSQL"] = "PostgreSQL"
    mode: Mode
    raw: dict[str, Any]
    normalized: Plan
    operations: list[str]
    recommendations: list[Recommendation]


class Candidate(BaseModel):
    candidate_id: str
    query_fingerprint: str
    dataset_id: DatasetId
    dataset_version: int
    schema_fingerprint: str
    rule: Literal["SCAN01", "BROAD01", "DATE01", "ORDER01"]
    kind: Literal["btree", "date_range"]
    relation: str
    columns: list[str]
    index_method: Literal["btree"] | None
    rewritten_sql: str | None
    preconditions: str
    evidence: dict[str, Any]
    tradeoff: str
    limitations: str
    validation: Literal["eligible"] = "eligible"


class Proposals(BaseModel):
    candidates: list[Candidate] = []
    unsupported: list[str] = []


class Start(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    candidate_id: str = Field(pattern=r"^[a-f0-9]{64}$")


class Submission(Start):
    query: Query


class Save(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Cancel(BaseModel):
    model_config = ConfigDict(extra="forbid")


Stage = Literal[
    "queued",
    "preparing",
    "warming_up",
    "benchmarking",
    "verifying",
    "completed",
    "failed",
    "cancelled",
    "timed_out",
]


class Trial(BaseModel):
    execution_ms: float | None = None
    planning_ms: float | None = None
    shared_hits: int | None = None
    shared_reads: int | None = None
    temp_reads: int | None = None
    temp_writes: int | None = None
    error: str | None = None
    sqlstate: str | None = None


class Statistics(BaseModel):
    median: float
    minimum: float
    maximum: float
    iqr: float


class Summary(BaseModel):
    baseline: Statistics | None = None
    candidate: Statistics | None = None
    wins: int
    losses: int
    ties: int
    failed_pairs: int
    change_pct: float | None = None
    speedup: float | None = None
    delta_ms: float | None = None
    classification: Literal["improvement", "regression", "inconclusive"]


class Check(BaseModel):
    status: Literal["equivalent_on_dataset", "different", "inconclusive", "unsupported"]
    reason: str | None = None
    rows: list[int] | None = None
    bytes: list[int] | None = None
    ordered: bool | None = None
    types: list[int] | None = None
    same_snapshot_except_all: bool | None = None
    wall_ms: float


class BuiltIndex(BaseModel):
    ddl: str
    build_ms: float
    bytes: int


class Results(BaseModel):
    outcome: Literal[
        "measured_improvement", "measured_regression", "inconclusive", "rejected"
    ] = "inconclusive"
    explanation: str = "Experiment interrupted before a verdict."
    summary: Summary | None = None
    equivalence: Check | None = None
    index: BuiltIndex | None = None
    estimates: list[dict[str, Any]] = []
    profiles: list[Analysis] = []
    warmups: list[list[Trial]] = []
    pairs: list[list[Trial]] = []
    baseline_intact: bool | None = None
    candidate_data_intact: bool | None = None
    cleanup_verified: bool = False
    wall_ms: float = 0


class Experiment(BaseModel):
    experiment_id: str
    candidate_id: str
    status: Stage = "queued"
    measured_trials: int = 0
    total_trials: int = 40
    created_at: str
    completed_at: str | None = None
    cancel_requested: bool = False
    error: str | None = None
    results: Results | None = None


class Provenance(BaseModel):
    dataset_id: DatasetId
    dataset_version: int
    schema_version: int
    schema_fingerprint: str
    postgres_version: str
    sql: str
    captured_at: str
    proposal: Candidate | None = None


class LiveAnalysis(Analysis):
    analysis_id: str
    provenance: Provenance


class LiveExperiment(Experiment):
    provenance: Provenance


class RecordInfo(BaseModel):
    record_id: str
    kind: Literal["analysis", "experiment"]
    dataset_id: DatasetId
    outcome: str
    sql: str
    saved_at: str


class Record(RecordInfo):
    format_version: Literal[1] = 1
    evidence: LiveAnalysis | LiveExperiment
