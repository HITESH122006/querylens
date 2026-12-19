import { useState } from "react";
import { flatten, metric, operation, Plan } from "./Plan";
import { CopyJson } from "../components/CopyJson";
import type { Analysis, Results } from "../types/api";

const labels = ["Baseline", "Candidate"];
function operators(profile: Analysis, groups: string[]) {
  return (
    flatten(profile.normalized.root)
      .filter((n) => groups.includes(operation(n["Node Type"]).group))
      .map((n) => n["Node Type"])
      .join(", ") || "None"
  );
}
export function PlanComparison({
  results: { profiles, estimates },
}: {
  results: Pick<Results, "profiles" | "estimates">;
}) {
  const [view, set] = useState("Both");
  const rows: [string, (p: Analysis) => string][] = [
    ["Scans & indexes", (p) => operators(p, ["scan", "index"])],
    ["Joins", (p) => operators(p, ["join"])],
    ["Sorts", (p) => operators(p, ["sort"])],
    ["Total cost", (p) => metric(p.normalized.root["Total Cost"])],
    ["Estimated rows", (p) => metric(p.normalized.root["Plan Rows"])],
    ["Actual rows / loop", (p) => metric(p.normalized.root["Actual Rows"])],
    ["Profile execution", (p) => metric(p.normalized.execution_ms, " ms")],
    [
      "Shared hits / reads",
      (p) =>
        metric(p.normalized.root["Shared Hit Blocks"]) +
        " / " +
        metric(p.normalized.root["Shared Read Blocks"]),
    ],
    [
      "Temp reads / writes",
      (p) =>
        metric(p.normalized.root["Temp Read Blocks"]) +
        " / " +
        metric(p.normalized.root["Temp Written Blocks"]),
    ],
  ];
  return (
    <section className="comparison">
      <div className="panel detail">
        <h2>Execution plans</h2>
        <p>
          Operations are listed in tree order. Costs, rows and blocks come from
          each root. Profile timings are separate from paired trials.
        </p>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Profile</th>
                <th>Baseline plan metrics</th>
                <th>Candidate plan metrics</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, get]) => {
                const [left, right] = profiles.map(get);
                return (
                  <tr key={label}>
                    <td>{label}</td>
                    <td>{left}</td>
                    <td className={left !== right ? "accent" : ""}>{right}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {profiles[0].recommendations.map((f) => (
          <p key={f.node + f.rule}>
            <strong>{f.rule} · </strong>
            {f.explanation}
          </p>
        ))}
        {profiles.map((p, i) => (
          <p key={i}>
            {labels[i]} access · {operators(p, ["scan", "index"])}.{" "}
            {flatten(p.normalized.root).some(
              (n) => n["Node Type"] === "Seq Scan",
            )
              ? "A sequential scan visits table pages directly."
              : flatten(p.normalized.root).some((n) => n["Index Name"])
                ? "An index locates entries or supplies the requested order."
                : ""}
          </p>
        ))}
      </div>
      <div className="switch">
        <button aria-pressed={view === "Both"} onClick={() => set("Both")}>
          Both
        </button>
        {labels.map((name) => (
          <button
            key={name}
            aria-pressed={view === name}
            onClick={() => set(name)}
          >
            {name} plan
          </button>
        ))}
      </div>
      <div className={"plans " + (view === "Both" ? "dual" : "")}>
        {profiles.map((result, i) => (
          <div key={i} hidden={view !== "Both" && view !== labels[i]}>
            <h3>{labels[i]} profile</h3>
            <Plan result={result} />
            {estimates?.[i] && (
              <details>
                <summary>Estimated plan JSON</summary>
                <CopyJson data={estimates[i]} />
              </details>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
