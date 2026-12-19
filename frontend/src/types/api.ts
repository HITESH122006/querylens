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
  supported: string[];
  unsupported: string[];
  limits: Record<string, number>;
};
