import { expect, it } from "vitest";
import { api } from "../src/api/client";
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
