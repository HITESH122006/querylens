import { renderHook, waitFor, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import {
  browserHistory as store,
  serverHistory,
  describe,
} from "../src/api/history";
import { Report, reportFor, filename } from "../src/pages/Report";
import { rememberJob, useRecovery } from "../src/hooks/useRecovery";
import type { Analysis, Experiment, Saved, Provenance } from "../src/types/api";
import a from "../../experiments/results/phase2/A.json";
import wrong from "../../experiments/results/phase2/different.json";
import broad from "../../experiments/results/phase2/B.json";
import cancel from "../../experiments/results/phase2/cancel.json";

const signal = new AbortController().signal;
const provenance: Provenance = {
  sql: a.query.sql,
  proposal: a.proposal,
  captured_at: a.job.created_at,
  postgres_version: "17",
  dataset_id: "standard",
  dataset_version: 1,
  schema_version: 1,
  schema_fingerprint: a.proposal.schema_fingerprint,
};
const job = { ...a.job, provenance } as Experiment;
const plan = {
  ...a.job.results.profiles[0],
  provenance,
  analysis_id: "sample",
} as Analysis;
afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

it("makes only explicit, idempotent browser copies without uploading", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  expect(await store.list(signal)).toHaveLength(0);
  await store.save(job);
  await store.save(job);
  expect(await store.list(signal)).toHaveLength(1);
  expect((await store.get(job.experiment_id, signal)).evidence).toEqual(job);
  await store.remove(job.experiment_id);
  expect(await store.list(signal)).toEqual([]);
  expect(fetch).not.toHaveBeenCalled();
});

it("refuses incomplete, oversized and excess records without evicting older results", async () => {
  await expect(store.save({ ...job, completed_at: null })).rejects.toThrow(
    /completed/,
  );
  await expect(
    store.save({ ...plan, raw: { large: "x".repeat(1048576) } }),
  ).rejects.toThrow(/1 MiB/);
  for (let i = 0; i < 20; i++)
    await store.save({ ...plan, analysis_id: String(i) });
  await expect(store.save(plan)).rejects.toThrow(/full/);
  expect((await store.get("0", signal)).evidence).toMatchObject({
    analysis_id: "0",
  });
});

it("rejects unreadable or disabled browser storage", async () => {
  localStorage.setItem("querylens.history.v1", "invalid");
  await expect(store.list(signal)).rejects.toThrow(/unavailable/);
  localStorage.clear();
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("", "QuotaExceededError");
  });
  await expect(store.save(job)).rejects.toThrow(/full/);
});
it("posts only the live id to same-origin local storage", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValue(new Response(JSON.stringify(describe(job))));
  vi.stubGlobal("fetch", fetch);
  await serverHistory.save(job);
  expect(fetch).toHaveBeenCalledWith(
    "/api/v1/history/experiments/" + job.experiment_id,
    expect.objectContaining({
      method: "POST",
      body: "{}",
      credentials: "same-origin",
      redirect: "error",
    }),
  );
});
it.each([wrong.job, broad.job, cancel.job])(
  "round trips negative evidence $experiment_id",
  async (raw) => {
    const e = {
      ...raw,
      provenance: {
        ...provenance,
        proposal: null,
        sql:
          raw === wrong.job
            ? wrong.original
            : raw === broad.job
              ? broad.query.sql
              : cancel.query.sql,
      },
    } as Experiment;
    await store.save(e);
    const saved = await store.get(e.experiment_id, signal);
    const report = JSON.parse(JSON.stringify(reportFor(saved, true)));
    expect(report.format_version).toBe(1);
    expect(report.provenance).toMatch(/editable/);
    expect(report.record.evidence).toEqual(e);
    expect(report.record.outcome).toBe(
      e.status === "completed" ? e.results?.outcome : e.status,
    );
  },
);

it("escapes SQL, preserves nulls and keeps filenames independent of SQL", () => {
  const sql = "SELECT '<img src=x>' FROM orders";
  const evidence: Analysis = {
    ...plan,
    provenance: { ...provenance, sql, proposal: null },
    mode: "estimated",
    normalized: { ...plan.normalized, execution_ms: null },
  };
  const record: Saved = { ...describe(evidence), format_version: 1, evidence };
  render(
    <MemoryRouter>
      <Report record={record} />
    </MemoryRouter>,
  );
  expect(screen.getByText(sql)).toBeVisible();
  expect(screen.queryByRole("img")).toBeNull();
  expect(screen.getByText(/Execution —/)).toBeVisible();
  expect(filename("../../?abc")).toBe("querylens-abc.json");
});
it("recovers an owned job using just the tab identifier", async () => {
  rememberJob(job.experiment_id);
  expect(JSON.stringify(sessionStorage)).not.toContain("SELECT");
  const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify(job)));
  vi.stubGlobal("fetch", fetch);
  const { result } = renderHook(() => useRecovery("/lab"));
  await waitFor(() => expect(result.current.selection?.recovered).toBe(true));
  expect(result.current.selection?.run?.job).toEqual(job);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch.mock.calls[0][1].body).toBeUndefined();
});
it.each(["unknown_experiment", "session_expired"])(
  "clears %s and never restarts",
  async (code) => {
    rememberJob(job.experiment_id);
    const fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ code, message: "expired" }), {
        status: 404,
      }),
    );
    vi.stubGlobal("fetch", fetch);
    const { result } = renderHook(() => useRecovery("/lab"));
    await waitFor(() =>
      expect(result.current.recoveryError).toMatch(/expired/),
    );
    expect(result.current.selection).toBeUndefined();
    expect(sessionStorage.length).toBe(0);
    expect(fetch).toHaveBeenCalledTimes(1);
  },
);
