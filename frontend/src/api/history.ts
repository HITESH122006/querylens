import { api } from "./client";
import type { Evidence, RecordInfo, Saved } from "../types/api";

const key = "querylens.history.v1";
const bytes = (text: string) => new TextEncoder().encode(text).length;
const invalid =
  "Browser history is unavailable or damaged. Check site storage permissions.";
const full =
  "Browser history is full. Delete a saved record or free site storage.";
const maximum = 2 * 1024 * 1024;

export function describe(evidence: Evidence): RecordInfo {
  const p = evidence.provenance;
  const analysis = "mode" in evidence;
  const id = analysis ? evidence.analysis_id : evidence.experiment_id;
  if (!id || !p || (!analysis && !evidence.completed_at))
    throw new Error("No completed result available.");
  return {
    record_id: id,
    kind: analysis ? "analysis" : "experiment",
    sql: p.sql,
    dataset_id: p.dataset_id,
    saved_at: new Date().toISOString(),
    outcome: analysis
      ? evidence.mode
      : evidence.status === "completed" && evidence.results
        ? evidence.results.outcome
        : evidence.status,
  };
}

function read(): Saved[] {
  try {
    const text = localStorage.getItem(key) ?? "[]";
    if (bytes(text) > maximum) throw new Error();
    const rows: Saved[] = JSON.parse(text);
    if (!Array.isArray(rows) || rows.length > 20) throw new Error();
    for (const row of rows) {
      const meta = describe(row.evidence);
      if (
        row.format_version !== 1 ||
        row.record_id !== meta.record_id ||
        row.kind !== meta.kind ||
        row.sql !== meta.sql ||
        typeof row.sql !== "string" ||
        row.outcome !== meta.outcome ||
        typeof row.dataset_id !== "string" ||
        !Number.isFinite(Date.parse(row.saved_at))
      )
        throw new Error();
    }
    return rows;
  } catch {
    throw new Error(invalid);
  }
}

function write(rows: Saved[]) {
  const text = JSON.stringify(rows);
  if (rows.length > 20 || bytes(text) > maximum) throw new Error(full);
  try {
    localStorage.setItem(key, text);
  } catch (e) {
    throw new Error(
      e instanceof DOMException && e.name === "QuotaExceededError"
        ? full
        : invalid,
    );
  }
}

async function mutate<T>(apply: (rows: Saved[]) => T) {
  return navigator.locks
    ? navigator.locks.request(key, () => apply(read()))
    : apply(read());
}

export interface Repository {
  list(signal: AbortSignal): Promise<RecordInfo[]>;
  get(id: string, signal: AbortSignal): Promise<Saved>;
  remove(id: string): Promise<void>;
  save(evidence: Evidence): Promise<RecordInfo>;
}

export const serverHistory: Repository = {
  list: api.list,
  get: api.record,
  remove: api.remove,
  async save(evidence) {
    const { kind, record_id } = describe(evidence);
    return api.save(kind, record_id);
  },
};
export const browserHistory: Repository = {
  async list() {
    return read();
  },
  async get(id) {
    const record = read().find((r) => r.record_id === id);
    if (!record) throw new Error("This browser copy has been deleted.");
    return record;
  },
  async remove(id) {
    return mutate((rows) => write(rows.filter((r) => r.record_id !== id)));
  },
  async save(evidence) {
    const info = describe(evidence);
    return mutate((rows) => {
      const existing = rows.find((r) => r.record_id === info.record_id);
      if (existing) return existing;
      const record: Saved = { ...info, format_version: 1, evidence };
      if (bytes(JSON.stringify(record)) > 1048576)
        throw new Error(
          "The complete record exceeds 1 MiB. Nothing was saved.",
        );
      write([record, ...rows]);
      return info;
    });
  },
};
