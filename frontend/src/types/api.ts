export type Dataset = {
  id: string;
  version: number;
  description: string;
  table_count: number;
  row_count: number;
};
export type Catalog = {
  dataset_id: string;
  tables: {
    name: string;
    rows: number;
    estimated_rows: number | null;
    pages: number | null;
    columns: {
      name: string;
      type: string;
      nullable: boolean;
      primary_key: boolean;
    }[];
    foreign_keys: {
      column: string;
      target_table: string;
      target_column: string;
    }[];
    indexes: { name: string; definition: string; keys: string[] }[];
  }[];
};
export type PlanNode = {
  id: string;
  parent: string | null;
  children: PlanNode[];
  "Node Type": string;
  "Relation Name": string | null;
  "Index Name": string | null;
  "Total Cost": number | null;
  "Startup Cost": number | null;
  "Plan Rows": number | null;
  "Actual Rows": number | null;
  "Actual Loops": number | null;
  "Actual Total Time": number | null;
  "Shared Hit Blocks": number | null;
  "Shared Read Blocks": number | null;
  "Temp Read Blocks": number | null;
  "Temp Written Blocks": number | null;
  "Actual Startup Time"?: number | null;
  "Rows Removed by Filter"?: number | null;
  "Rows Removed by Join Filter"?: number | null;
  "Merge Cond"?: string | null;
  "Join Filter"?: string | null;
  "Recheck Cond"?: string | null;
  "Sort Key"?: string[] | null;
  Strategy?: string | null;
  Filter: string | null;
  "Hash Cond": string | null;
  "Index Cond": string | null;
};
export type Mode = "estimated" | "actual";
export type Finding = {
  rule: string;
  node: string;
  explanation: string;
  action: string;
  preconditions: string;
  limitations: string;
  tradeoff: string | null;
  status: "unverified";
  evidence: Record<string, unknown>;
};
export type Analysis = {
  analysis_id?: string;
  provenance?: Provenance;
  dataset_id: string;
  mode: Mode;
  source: "PostgreSQL";
  raw: Record<string, unknown>;
  operations: string[];
  normalized: {
    root: PlanNode;
    execution_ms: number | null;
    planning_ms: number | null;
  };
  recommendations: Finding[];
};
export type Validation = {
  status: "supported" | "invalid" | "unsupported";
  semantic: "passed" | "failed" | "not_checked";
  findings: { code: string; message: string }[];
};
export type Capabilities = {
  profile: "hosted" | "local";
  experiments: boolean;
  supported: string[];
  unsupported: string[];
  limits: Record<string, number>;
};
export type Candidate = {
  candidate_id: string;
  rule: string;
  dataset_id: string;
  dataset_version: number;
  relation: string;
  columns: string[];
  rewritten_sql: string | null;
  preconditions: string;
  tradeoff: string;
  limitations: string;
  evidence: Record<string, unknown>;
};
export type Proposals = { candidates: Candidate[]; unsupported: string[] };
type Stats = { median: number; minimum: number; maximum: number; iqr: number };
type Trial = {
  execution_ms: number | null;
  planning_ms: number | null;
  shared_hits: number | null;
  shared_reads: number | null;
  temp_reads: number | null;
  temp_writes: number | null;
  error: string | null;
};
export type Results = {
  outcome:
    | "measured_improvement"
    | "measured_regression"
    | "inconclusive"
    | "rejected";
  explanation: string;
  summary: {
    baseline: Stats | null;
    candidate: Stats | null;
    change_pct: number | null;
    speedup: number | null;
    delta_ms: number | null;
    wins: number;
    losses: number;
    ties?: number;
    failed_pairs: number;
  } | null;
  index: { ddl: string; build_ms: number; bytes: number } | null;
  equivalence: {
    status: string;
    reason: string | null;
    rows: number[] | null;
    wall_ms: number;
    ordered: boolean | null;
    same_snapshot_except_all: boolean | null;
  } | null;
  estimates?: Record<string, unknown>[];
  profiles: Analysis[];
  warmups?: Trial[][];
  pairs: Trial[][];
  cleanup_verified: boolean;
  baseline_intact: boolean | null;
  wall_ms: number;
};
export type Experiment = {
  created_at?: string;
  provenance?: Provenance;
  experiment_id: string;
  status:
    | "queued"
    | "preparing"
    | "warming_up"
    | "benchmarking"
    | "verifying"
    | "completed"
    | "failed"
    | "cancelled"
    | "timed_out";
  measured_trials: number;
  total_trials: number;
  completed_at: string | null;
  cancel_requested: boolean;
  error: string | null;
  results: Results | null;
};

export type Provenance = {
  sql: string;
  dataset_id: string;
  dataset_version: number;
  schema_version: number;
  schema_fingerprint: string;
  postgres_version: string;
  captured_at: string;
  proposal: Candidate | null;
};
export type Evidence = Analysis | Experiment;
export type RecordInfo = {
  record_id: string;
  kind: "analysis" | "experiment";
  outcome: string;
  dataset_id: string;
  sql: string;
  saved_at: string;
};
export type Saved = RecordInfo & { format_version: 1; evidence: Evidence };
