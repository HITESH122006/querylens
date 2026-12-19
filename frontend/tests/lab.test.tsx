import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import { Lab, type Selection } from "../src/pages/Lab";
import evidence from "../../experiments/results/phase2/A.json";
import rejection from "../../experiments/results/phase2/different.json";
import { Comparison } from "../src/pages/Lab";
import type { Results } from "../src/types/api";

function TestLab() {
  const [selection, choose] = useState<Selection>({
    sql: evidence.query.sql,
    rule: "SCAN01",
  });
  return (
    <MemoryRouter>
      <Lab id="standard" selection={selection} choose={choose} />
    </MemoryRouter>
  );
}

const reply = (data: unknown) =>
  new Response(JSON.stringify(data), { status: 200 });
const initial = {
  ...evidence.job,
  status: "queued",
  completed_at: null,
  measured_trials: 0,
  results: null,
};
function responses() {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      reply({ candidates: [evidence.proposal], unsupported: [] }),
    )
    .mockResolvedValueOnce(reply(initial));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

it("starts with just the issued ID and renders measured evidence and both profiles", async () => {
  const fetch = responses()
    .mockResolvedValueOnce(
      reply({ ...initial, status: "benchmarking", measured_trials: 38 }),
    )
    .mockResolvedValueOnce(reply(evidence.job));
  render(<TestLab />);
  fireEvent.click(await screen.findByText("Start experiment"));
  expect(await screen.findByText(/38 \/ 40 measured trials/)).toBeVisible();
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({
    candidate_id: evidence.proposal.candidate_id,
  });
  expect(await screen.findByText("measured improvement")).toBeVisible();
  expect(screen.getByText(/equivalent on dataset/)).toBeVisible();
  expect(screen.getByText("1.6445")).toBeVisible();
  fireEvent.click(screen.getByText(/Measured trials and buffers/));
  expect(screen.getAllByText("Candidate")).toHaveLength(21);
  expect(screen.getByText("Shared hits")).toBeVisible();
  fireEvent.click(screen.getByText("Candidate plan"));
  expect(screen.getAllByText("Bitmap Heap Scan").length).toBeGreaterThan(0);
});
it("reports cancellation only after the backend confirms it", async () => {
  const fetch = responses()
    .mockResolvedValueOnce(reply({ ...initial, cancel_requested: true }))
    .mockResolvedValueOnce(
      reply({
        ...initial,
        status: "cancelled",
        completed_at: evidence.job.completed_at,
      }),
    );
  render(<TestLab />);
  fireEvent.click(await screen.findByText("Start experiment"));
  fireEvent.click(await screen.findByText("Cancel experiment"));
  expect(await screen.findByText("Cancellation requested")).toBeDisabled();
  expect(fetch.mock.calls[2][0]).toMatch(/cancel$/);
  expect(await screen.findByText(/cancelled · 0/)).toBeVisible();
});
it("shows a faster incorrect candidate as rejected", () => {
  render(<Comparison results={rejection.job.results as Results} />);
  expect(screen.getByText("rejected")).toBeVisible();
  expect(screen.getByText(/different ·/)).toBeVisible();
});
it("explains unsupported candidates", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(
        reply({ candidates: [], unsupported: ["No registered key"] }),
      ),
  );
  render(<TestLab />);
  expect(await screen.findByText("No registered key")).toBeVisible();
  expect(screen.queryByText("Start experiment")).toBeNull();
});
