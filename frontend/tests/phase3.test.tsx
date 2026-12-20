import { useState } from "react";
import { MemoryRouter } from "react-router-dom";
import {
  act,
  render,
  screen,
  fireEvent,
  within,
  waitFor,
} from "@testing-library/react";
import { it, expect, vi } from "vitest";
import { Workbench } from "../src/pages/Workbench";
import { Lab, Comparison, type Selection } from "../src/pages/Lab";
import { Plan, layout, operation } from "../src/features/Plan";
import { PlanComparison } from "../src/features/PlanComparison";
import { relationships } from "../src/features/Relations";
import { series } from "../src/features/Charts";
import type { Catalog, Experiment, Results } from "../src/types/api";
import a from "../../experiments/results/phase2/A.json";
import b from "../../experiments/results/phase2/B.json";
import wrong from "../../experiments/results/phase2/different.json";
import interrupted from "../../experiments/results/phase2/cancel.json";

vi.mock("../src/components/SqlEditor", () => ({
  default: ({
    value,
    onChange,
  }: {
    value: string;
    onChange: (s: string) => void;
  }) => <textarea value={value} onChange={(e) => onChange(e.target.value)} />,
}));
const results = a.job.results as Results;
const [before, after] = results.profiles;
const response = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status });
const click = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
function bench(blocked = false) {
  return render(
    <Workbench
      datasets={[]}
      id="standard"
      select={() => {}}
      blocked={blocked}
    />,
  );
}
it("discards a slow estimate after rapid edits and an actual analysis", async () => {
  let finish!: (r: Response) => void;
  const slow = new Promise<Response>((resolve) => {
    finish = resolve;
  });
  const fetch = vi
    .fn()
    .mockReturnValueOnce(slow)
    .mockResolvedValueOnce(response(after));
  vi.stubGlobal("fetch", fetch);
  bench();
  const editor = await screen.findByRole("textbox");
  for (const value of ["SELECT", a.query.sql])
    fireEvent.change(editor, { target: { value } });
  expect(fetch.mock.calls[0][1].signal.aborted).toBe(true);
  fireEvent.keyDown(editor, { ctrlKey: true, key: "Enter" });
  await screen.findByText("Analysis complete");
  await act(async () => finish(response(before)));
  expect(
    screen.getByRole("heading", { name: "Bitmap Heap Scan" }),
  ).toBeVisible();
  expect(JSON.parse(fetch.mock.calls[1][1].body).sql).toBe(a.query.sql);
});
it("aborts on route unmount and sends no automatic analysis during a run", async () => {
  const fetch = vi.fn(() => new Promise<Response>(() => {}));
  vi.stubGlobal("fetch", fetch);
  bench(true).unmount();
  expect(fetch).not.toHaveBeenCalled();
  const page = bench();
  expect(screen.getByText("Estimating plan")).toBeVisible();
  const signal = vi.mocked(globalThis.fetch).mock.calls[0][1]?.signal;
  page.unmount();
  expect(signal?.aborted).toBe(true);
});
it("cancels via Escape and removes progress", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => new Promise(() => {})),
  );
  bench();
  fireEvent.keyDown(await screen.findByRole("textbox"), { key: "Escape" });
  expect(screen.getByText(/Cancelled/)).toBeVisible();
  expect(screen.queryByText("Estimating plan")).toBeNull();
});
it("keeps Escape available when a submission disables its focused button", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(response({ ...before, mode: "estimated" }))
    .mockImplementation(() => new Promise(() => {}));
  vi.stubGlobal("fetch", fetch);
  bench();
  await screen.findByText("Plan estimated");
  const run = screen.getByRole("button", { name: "Run actual" });
  run.focus();
  fireEvent.click(run);
  expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
  fireEvent.keyDown(document.activeElement!, { key: "Escape" });
  expect(fetch.mock.calls[1][1].signal.aborted).toBe(true);
  expect(run).toHaveFocus();
});
it("keeps exact parent paths and branch state separate from the full operations table", () => {
  const root = after.normalized.root;
  expect(layout(root, new Set([root.id])).edges).toHaveLength(0);
  render(<Plan result={after} />);
  click("Collapse branch");
  click("Table view");
  expect(screen.getByText("0.0")).toBeVisible();
  click("Bitmap Index Scan");
  const panel = within(screen.getByLabelText("Node inspector"));
  expect(panel.getByText("lens_trial")).toBeVisible();
  expect(panel.getByText("(customer_id = 814)")).toBeVisible();
  expect(panel.getByText("0 / 2")).toBeVisible();
  click("Graph view");
  expect(screen.getAllByText("Bitmap Index Scan")).toHaveLength(2);
});
it("shows all conditions, zero counters and removed rows without converting cost to time", () => {
  const root = {
    ...before.normalized.root,
    "Merge Cond": "a.id = b.id",
    "Join Filter": "a.id > b.id",
  };
  render(
    <Plan result={{ ...before, normalized: { ...before.normalized, root } }} />,
  );
  const panel = within(screen.getByLabelText("Node inspector"));
  for (const value of [
    "99,991",
    "1,985",
    "0.073 ms",
    "735 / 0",
    "a.id = b.id",
    "a.id > b.id",
    "(customer_id = 814)",
  ])
    expect(panel.getByText(value)).toBeVisible();
  expect(panel.queryByText("1,985 ms")).toBeNull();
});
it("distinguishes index scans, joins, sorts, aggregates and unknown operators", () => {
  expect(
    [
      "Bitmap Index Scan",
      "Seq Scan",
      "Nested Loop",
      "Incremental Sort",
      "Aggregate",
      "Custom",
    ].map((n) => operation(n).group),
  ).toEqual(["index", "scan", "join", "sort", "aggregate", "other"]);
});
it("only draws declared foreign keys and attaches to the correct column handles", () => {
  const table = {
    rows: 2,
    estimated_rows: null,
    pages: null,
    columns: [
      { name: "id", type: "integer", nullable: false, primary_key: true },
      {
        name: "customer_id",
        type: "integer",
        nullable: false,
        primary_key: false,
      },
    ],
    foreign_keys: [],
    indexes: [],
  };
  const tables: Catalog["tables"] = [
    {
      ...table,
      name: "orders",
      foreign_keys: [
        {
          column: "customer_id",
          target_table: "customers",
          target_column: "id",
        },
      ],
    },
    { ...table, name: "customers" },
    { ...table, name: "unrelated" },
  ];
  const { nodes, edges } = relationships(tables);
  expect(nodes).toHaveLength(3);
  expect(edges).toMatchObject([
    {
      source: "orders",
      target: "customers",
      sourceHandle: "customer_id",
      targetHandle: "ref-id",
    },
  ]);
});
it("keeps two profiles independently selected when switching narrow views", () => {
  render(<PlanComparison results={results} />);
  click("Candidate plan");
  click("Table view");
  click("Bitmap Index Scan");
  click("Baseline plan");
  expect(screen.getByRole("heading", { name: "Seq Scan" })).toBeVisible();
  click("Both");
  expect(
    screen.getByRole("heading", { name: "Bitmap Index Scan" }),
  ).toBeVisible();
  expect(screen.getAllByText("Node inspector")).toHaveLength(2);
});
it("plots measured pairs and root blocks including zero without rounding sub-millisecond samples", () => {
  const chart = series(results);
  expect(chart.Median[0]).toMatchObject({
    baseline: results.summary?.baseline?.median,
    candidate: 0.0055,
  });
  expect(chart.Pairs).toHaveLength(20);
  expect(chart.Pairs[19].candidate).toBe(0.007);
  expect(chart["Shared read blocks"][19].candidate).toBe(0);
  expect(chart.Variability[2].candidate).toBe(results.summary?.candidate?.iqr);
});
it("preserves interrupted values and does not fill missing pairs", () => {
  const chart = series(interrupted.job.results as Results);
  expect(chart.Pairs).toEqual([{ name: "1", baseline: 3.36, candidate: null }]);
  expect(chart.Median[0].baseline).toBeNull();
});
it("keeps the broad filter inconclusive despite a lower median", () => {
  render(<Comparison results={b.job.results as Results} />);
  expect(screen.getByRole("heading", { name: "inconclusive" })).toBeVisible();
  expect(screen.getByText("-0.3385 ms")).toBeVisible();
  expect(screen.getByText(/14 paired wins/)).toBeVisible();
});
it("emphasizes rejection for a faster mismatched result", () => {
  render(<Comparison results={wrong.job.results as Results} />);
  expect(screen.getByText(/Faster, but the results differ/)).toBeVisible();
  expect(screen.queryByText("measured improvement")).toBeNull();
});
function Running() {
  const [selection, choose] = useState<Selection>({
    sql: a.query.sql,
    run: {
      proposal: a.proposal,
      job: {
        ...a.job,
        completed_at: null,
        status: "benchmarking",
        results: null,
      } as Experiment,
    },
  });
  return (
    <MemoryRouter>
      <Lab id="standard" selection={selection} choose={choose} />
    </MemoryRouter>
  );
}
it("stops polling after an expired ID and explains worker restart recovery", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      response({ code: "unknown_experiment", message: "Missing" }, 404),
    );
  vi.stubGlobal("fetch", fetch);
  render(<Running />);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    /worker restarted/,
  );
  expect(screen.queryByText("Cancel experiment")).toBeNull();
  expect(fetch).toHaveBeenCalledTimes(1);
});
it("recovers a lost poll without restarting the experiment or accepting an unrelated result", async () => {
  const fetch = vi
    .fn()
    .mockRejectedValueOnce(new TypeError("offline"))
    .mockResolvedValueOnce(response({ ...a.job, experiment_id: "unrelated" }))
    .mockResolvedValueOnce(response(a.job));
  vi.stubGlobal("fetch", fetch);
  render(<Running />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Status unknown");
  click("Retry");
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Unexpected experiment ID",
    ),
  );
  expect(screen.queryByText("measured improvement")).toBeNull();
  click("Retry");
  await screen.findByText("measured improvement");
  expect(
    fetch.mock.calls.every(
      ([url, init]) => url.endsWith(a.job.experiment_id) && !init.method,
    ),
  ).toBe(true);
});
