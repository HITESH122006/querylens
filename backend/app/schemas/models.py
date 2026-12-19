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
