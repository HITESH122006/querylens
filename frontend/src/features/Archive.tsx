import { useState } from "react";
import a from "../../../experiments/results/phase2/A.json";
import b from "../../../experiments/results/phase2/B.json";
import c from "../../../experiments/results/phase2/C.json";
import wrong from "../../../experiments/results/phase2/different.json";
import type { Analysis, Results } from "../types/api";
import { Comparison } from "../pages/Lab";
import { PlanComparison } from "./PlanComparison";

declare const __JOIN__: {
  queries: string[];
  profiles: (Pick<Analysis, "normalized" | "operations" | "recommendations"> & {
    estimated: Analysis["raw"];
    actual: Analysis["raw"];
  })[];
  index: NonNullable<Results["index"]>;
  summary: NonNullable<Results["summary"]> & { classification: string };
  equivalence: NonNullable<Results["equivalence"]>;
};

function IndexedJoin() {
  const d = __JOIN__;
  const profiles = d.profiles.map((p): Analysis => ({
    ...p,
    raw: p.actual,
    source: "PostgreSQL",
    mode: "actual",
    dataset_id: "standard",
  }));
  return (
    <>
      <pre>{d.queries[0]}</pre>
      <code>{d.index.ddl}</code>
      <p>
        Recorded {d.summary.classification} · {d.summary.baseline?.median} →{" "}
        {d.summary.candidate?.median} ms median execution · {d.summary.wins}{" "}
        paired wins · {d.equivalence.status.replaceAll("_", " ")} ·{" "}
        {d.equivalence.rows?.join(" / ")} rows
      </p>
      <PlanComparison
        results={{ profiles, estimates: d.profiles.map((p) => p.estimated) }}
      />
    </>
  );
}
const examples = [
  "Selective index",
  "Broad filter",
  "DATE rewrite",
  "Rejected wrong year",
  "Indexed join",
];
export default function Archive() {
  const [index, set] = useState(0);
  const capture = [a, b, c, wrong][index];
  return (
    <section id="recorded" className="mt-5">
      <div className="panel detail">
        <div className="record-actions">
          <h2>Recorded benchmarks</h2>
          <span className="spacer" />
          <select
            className="example"
            aria-label="Recorded example"
            value={index}
            onChange={(e) => set(Number(e.target.value))}
          >
            {examples.map((x, i) => (
              <option key={x} value={i}>
                {x}
              </option>
            ))}
          </select>
        </div>
        <p>
          Archive only ·{" "}
          {capture
            ? "Phase 2 · " + ["A", "B", "C", "different"][index] + ".json"
            : "Phase 0 · verified1.json.gz · D"}{" "}
          · standard v1 · PostgreSQL 17 · 19 Dec 2026 · shared caches, 3
          warm-ups and 20 alternating pairs. These measurements belong only to
          the SQL below.
        </p>
        {capture ? (
          <>
            <pre>
              {"query" in capture ? capture.query.sql : capture.original}
            </pre>
            {"proposal" in capture && capture.proposal.rewritten_sql && (
              <code>{capture.proposal.rewritten_sql}</code>
            )}
            {"test_substitution" in capture && (
              <p>Incorrect test predicate · {capture.test_substitution}</p>
            )}
          </>
        ) : (
          <IndexedJoin />
        )}
      </div>
      {capture && (
        <Comparison key={index} results={capture.job.results as Results} />
      )}
    </section>
  );
}
