import { expect, it, vi } from "vitest";
import { api } from "../src/api/client";
const fetchLocal = globalThis.fetch;
vi.stubGlobal("fetch", (path: string, init: RequestInit) =>
  fetchLocal(new URL(path, "http://127.0.0.1:8000"), init),
);
it("discovers, validates, estimates and executes through the real loopback API", async () => {
  const signal = AbortSignal.timeout(10000);
  const [dataset] = await api.datasets(signal);
  const schema = await api.schema(dataset.id, signal);
  expect(schema.tables.map((t) => t.name)).toContain("orders");
  const sql = "SELECT id FROM orders WHERE customer_id = 814";
  expect((await api.validate(dataset.id, sql, signal)).semantic).toEqual(
    "passed",
  );
  const estimate = await api.analyze(dataset.id, sql, "estimated", signal);
  expect(estimate.normalized.root["Actual Rows"]).toBeNull();
  const result = await api.analyze(dataset.id, sql, "actual", signal);
  expect(result.normalized.execution_ms).toBeGreaterThanOrEqual(0);
  expect(result.recommendations.map((f) => f.rule)).toContain("SCAN01");
});
it("polls a real DATE rewrite through completion", async () => {
  const signal = AbortSignal.timeout(30000);
  const { candidates } = await api.candidates(
    "standard",
    "SELECT id, created_on FROM orders WHERE EXTRACT(YEAR FROM created_on) = 2023",
    signal,
  );
  expect(candidates[0].rule).toBe("DATE01");
  let job = await api.start(candidates[0].candidate_id);
  while (!job.completed_at) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    job = await api.experiment(job.experiment_id, signal);
  }
  expect(job.status).toBe("completed");
  expect(job.results?.pairs).toHaveLength(20);
  expect(job.results?.equivalence?.same_snapshot_except_all).toBe(true);
  expect(job.results?.cleanup_verified).toBe(true);
}, 35000);
