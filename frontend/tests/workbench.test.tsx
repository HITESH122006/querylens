import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { Workbench, examples } from "../src/pages/Workbench";
import { layout, metric, Plan } from "../src/features/Plan";
import { Schema } from "../src/pages/Catalog";
import type { Analysis, PlanNode } from "../src/types/api";
import { api } from "../src/api/client";

vi.mock("../src/components/SqlEditor", () => ({
  default: ({
    value,
    onChange,
  }: {
    value: string;
    onChange: (s: string) => void;
  }) => (
    <textarea
      aria-label="SQL query"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  ),
}));
function node(
  id: string,
  parent: string | null,
  children: PlanNode[] = [],
): PlanNode {
  return {
    id,
    parent,
    children,
    "Node Type": children.length ? "Hash Join" : "Seq Scan",
    "Plan Rows": 12,
    "Total Cost": 34.5,
    "Relation Name": children.length ? null : "orders",
    "Index Name": null,
    "Startup Cost": 0,
    "Actual Rows": null,
    "Actual Loops": null,
    "Actual Total Time": null,
    "Shared Hit Blocks": null,
    "Shared Read Blocks": null,
    "Temp Written Blocks": null,
    "Temp Read Blocks": null,
    Filter: null,
    "Hash Cond": null,
    "Index Cond": null,
  };
}
const root = node("0", null, [
  node("0.0", "0"),
  node("0.1", "0", [node("0.1.0", "0.1")]),
]);
const estimate: Analysis = {
  dataset_id: "standard",
  mode: "estimated",
  source: "PostgreSQL",
  raw: { Plan: { "Node Type": "Hash Join" } },
  operations: ["Hash Join", "Seq Scan"],
  recommendations: [],
  normalized: { root, execution_ms: null, planning_ms: null },
};
const actual: Analysis = {
  ...estimate,
  mode: "actual",
  normalized: { ...estimate.normalized, execution_ms: 7.25 },
  recommendations: [
    {
      node: "0.0",
      rule: "SCAN01",
      status: "unverified",
      action: "Benchmark a B-tree",
      evidence: { rows: 12 },
      explanation: "Selective scan",
      limitations: "Skew",
      preconditions: "Equality",
      tradeoff: "Disk space",
    },
  ],
};
const reply = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status });
function workbench() {
  render(
    <Workbench
      datasets={[
        {
          id: "standard",
          version: 1,
          table_count: 5,
          row_count: 415025,
          description: "Shop",
        },
      ]}
      id="standard"
      select={() => {}}
    />,
  );
}
it("preserves every edge and lays out siblings apart", () => {
  const { nodes, edges } = layout(root);
  expect(nodes.map((n) => n.id).sort()).toEqual(["0", "0.0", "0.1", "0.1.0"]);
  expect(edges.map((e) => e.source + ">" + e.target).sort()).toEqual([
    "0.1>0.1.0",
    "0>0.0",
    "0>0.1",
  ]);
  expect(new Set(nodes.map((n) => JSON.stringify(n.position))).size).toBe(4);
});
it("renders React Flow operations, unknown metrics and raw JSON", () => {
  render(<Plan result={estimate} />);
  expect(screen.getAllByText("Seq Scan")).toHaveLength(2);
  expect(screen.getAllByText("—").length).toBeGreaterThan(3);
  expect(metric(0, " ms")).toBe("0 ms");
  expect(screen.getByText("PostgreSQL · Estimated")).toBeVisible();
  fireEvent.click(screen.getByText("Raw JSON"));
  expect(screen.getByText(/"Node Type": "Hash Join"/)).toBeVisible();
});
it("loads an estimate, submits exact SQL for validation and actual execution and shows evidence", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(reply(estimate))
    .mockResolvedValueOnce(
      reply({ status: "supported", semantic: "passed", findings: [] }),
    )
    .mockResolvedValueOnce(reply(actual));
  vi.stubGlobal("fetch", fetch);
  workbench();
  expect(screen.getByText("Estimating plan")).toBeVisible();
  expect(screen.getByText("Run actual")).toBeDisabled();
  await screen.findByText("Plan estimated");
  expect(fetch.mock.calls[0][0]).toBe("/api/v1/analyses");
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({
    dataset_id: "standard",
    sql: examples[0][1],
    mode: "estimated",
  });
  fireEvent.change(screen.getByLabelText("SQL example"), {
    target: { value: "Selective scan" },
  });
  expect(screen.queryByText("Node inspector")).toBeNull();
  fireEvent.click(screen.getByText("Validate"));
  await screen.findByText("SQL validated");
  expect(fetch.mock.calls[1][0]).toMatch(/queries\/validate$/);
  fireEvent.click(screen.getByText("Run actual"));
  expect(await screen.findByText("7.25 ms")).toBeVisible();
  expect(JSON.parse(fetch.mock.calls[2][1].body)).toEqual({
    dataset_id: "standard",
    sql: examples[1][1],
    mode: "actual",
  });
  fireEvent.click(screen.getByText("Recommendations"));
  expect(screen.getByText("Untested candidate")).toBeVisible();
  fireEvent.click(screen.getByText("Inspect node"));
  expect(screen.getByRole("heading", { name: "Seq Scan" })).toBeVisible();
});
it("shows database and validation errors and clears stale results", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(reply({ message: "Query timed out" }, 504))
      .mockResolvedValueOnce(
        reply({
          status: "invalid",
          semantic: "failed",
          findings: [{ code: "invalid_sql", message: "Unknown column." }],
        }),
      ),
  );
  workbench();
  expect(await screen.findByRole("alert")).toHaveTextContent("Query timed out");
  fireEvent.change(await screen.findByLabelText("SQL query"), {
    target: { value: "SELECT missing FROM orders" },
  });
  fireEvent.click(screen.getByText("Validate"));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Unknown column. PostgreSQL check failed.",
  );
  expect(screen.queryByText("Node inspector")).toBeNull();
});
it("cancels in-flight requests and ignores late responses", async () => {
  let resolve!: (res: Response) => void;
  const fn = vi.fn(
    () =>
      new Promise<Response>((r) => {
        resolve = r;
      }),
  );
  vi.stubGlobal("fetch", fn);
  workbench();
  fireEvent.click(screen.getByText("Cancel"));
  resolve(reply(estimate));
  await waitFor(() =>
    expect(screen.getByText("Ready to validate")).toBeVisible(),
  );
  expect(screen.queryByText("Plan estimated")).toBeNull();
});
it("renders catalog metadata returned by the server", async () => {
  const fetch = vi.fn().mockResolvedValue(
    reply({
      tables: [
        {
          name: "orders",
          rows: 4,
          pages: 1,
          estimated_rows: 3,
          columns: [{ name: "price", type: "numeric(9,2)", nullable: true }],
          indexes: [{ name: "idx", definition: "Index definition" }],
          foreign_keys: [],
        },
      ],
    }),
  );
  vi.stubGlobal("fetch", fetch);
  render(<Schema id="small" />);
  expect(await screen.findByText("numeric(9,2)")).toBeVisible();
  expect(screen.getByText("Index definition")).toBeVisible();
  expect(fetch.mock.calls[0][0]).toMatch(/datasets\/small\/schema$/);
});
it("explains an offline API", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("failed")));
  await expect(api.datasets(new AbortController().signal)).rejects.toThrow(
    /Cannot reach/,
  );
});
it("explains a proxy outage and preserves structured API errors", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(new Response("", { status: 500 }))
      .mockResolvedValueOnce(reply({ message: "Query timed out" }, 504)),
  );
  const signal = new AbortController().signal;
  await expect(api.datasets(signal)).rejects.toThrow(
    /Check the API connection/,
  );
  await expect(api.datasets(signal)).rejects.toThrow("Query timed out");
});
it("explains disabled analysis when the editor contains only whitespace", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply(estimate)));
  workbench();
  await screen.findByText("Plan estimated");
  fireEvent.change(await screen.findByLabelText("SQL query"), {
    target: { value: "  " },
  });
  expect(screen.getByText("Enter a SELECT to enable analysis")).toBeVisible();
  for (const name of ["Validate", "Estimate", "Run actual"])
    expect(screen.getByRole("button", { name })).toBeDisabled();
  expect(screen.queryByText("Node inspector")).toBeNull();
});
