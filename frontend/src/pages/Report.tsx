import { useContext, useState } from "react";
import { Link } from "react-router-dom";
import { Download, Printer } from "lucide-react";
import { Hosted } from "../components/Save";
import { flatten, metric } from "../features/Plan";
import type { Analysis, Results, Saved } from "../types/api";
import { Problem } from "../components/Status";

export function reportFor(record: Saved, hosted: boolean) {
  const e = record.evidence;
  const methodology =
    "mode" in e
      ? e.mode === "actual"
        ? "Single EXPLAIN ANALYZE profile with buffers and node timing."
        : "Estimated EXPLAIN only. No query execution."
      : "Protocol v1 targets three warm-ups and 20 measured pairs. Baseline starts odd pairs. Execution time excludes planning, verification, index creation and transfer. Timed trials use TIMING OFF. Profiles are separate. Change is candidate minus baseline. Inclusive IQR measures the middle 50%. A measured verdict requires dataset equivalence, 20 complete pairs, ≥10% and >1 ms median change with ≥16 paired wins or losses.";
  return {
    format_version: 1,
    report_id: "ql-" + record.record_id,
    provenance: hosted
      ? "Browser-local client copy · editable, unauthenticated"
      : "Local SQLite · server-generated evidence",
    methodology,
    limitations:
      "Synthetic data and shared caches. Host load varies. Equivalence applies only to these rows. Write overhead is unmeasured. Planner costs are optimizer units. Node times and actual rows are per loop. Inclusive counters overlap. Missing values are unavailable.",
    record,
  };
}
export function filename(id: string) {
  return "querylens-" + id.replace(/[^a-zA-Z0-9-]/g, "").slice(0, 64) + ".json";
}
function download(report: ReturnType<typeof reportFor>) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(report, null, 2) + "\n"], {
      type: "application/json;charset=utf-8",
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = filename(report.report_id);
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
const readable = (s: string) => s.replaceAll("_", " ");
const labels = ["Baseline", "Candidate"];
const yes = (v: boolean | null | undefined) =>
  v == null ? "—" : v ? "yes" : "no";

export function Report({ record: r }: { record: Saved }) {
  const report = reportFor(r, useContext(Hosted));
  const [exported, done] = useState(false);
  const [error, fail] = useState("");
  const e = r.evidence;
  const p = e.provenance!;
  return (
    <>
      <div className="record-actions no-print mb-4">
        <Link className="accent" to={"/history/" + r.record_id}>
          Inspect saved evidence →
        </Link>
        <span className="spacer" />
        {exported && <small role="status">JSON download started</small>}
        <button
          onClick={() => {
            try {
              download(report);
              done(true);
            } catch {
              fail("Download unavailable. Check your browser settings.");
            }
          }}
        >
          <Download />
          Export JSON
        </button>
        <button className="primary" onClick={() => window.print()}>
          <Printer />
          Print / Save as PDF
        </button>
      </div>
      {error && <Problem message={error} />}
      <article className="panel detail report">
        <div className="eyebrow">
          QueryLens · {r.kind} report · v{report.format_version}
        </div>
        <h1 className={"verdict " + r.outcome}>{readable(r.outcome)}</h1>
        <p>
          {report.provenance} · {report.report_id}
        </p>
        <dl>
          <dt>Environment</dt>
          <dd>
            {p.dataset_id} v{p.dataset_version} · schema v{p.schema_version} ·
            PostgreSQL {p.postgres_version}
          </dd>
          <dt>Schema fingerprint</dt>
          <dd>{p.schema_fingerprint}</dd>
          <dt>Captured</dt>
          <dd>{p.captured_at}</dd>
          <dt>Saved</dt>
          <dd>{r.saved_at}</dd>
        </dl>
        <h2>Original SQL</h2>
        <pre>{p.sql}</pre>
        {p.proposal && (
          <>
            <h2>Candidate · {p.proposal.rule}</h2>
            <pre>
              {p.proposal.rewritten_sql ??
                (("status" in e && e.results?.index?.ddl) ||
                  "Proposed B-tree on " +
                    p.proposal.relation +
                    " (" +
                    p.proposal.columns.join(", ") +
                    ")")}
            </pre>
            <p>
              {p.proposal.preconditions} {p.proposal.tradeoff}{" "}
              {p.proposal.limitations}
            </p>
            <pre>{JSON.stringify(p.proposal.evidence, null, 2)}</pre>
          </>
        )}
        <h2>Method and limitations</h2>
        <p>{report.methodology}</p>
        <p>{report.limitations} A dash means unavailable.</p>
        {"mode" in e ? (
          <Profile
            data={e}
            name={e.mode === "actual" ? "Executed plan" : "Estimated plan"}
          />
        ) : (
          <>
            <h2>Experiment · {readable(e.status)}</h2>
            <p>
              {e.created_at} to {e.completed_at} · {e.measured_trials} /{" "}
              {e.total_trials} measured trials{" "}
              {e.error && " · " + readable(e.error)}
            </p>
            {e.results ? (
              <Benchmark data={e.results} />
            ) : (
              <p>No measurements available.</p>
            )}
          </>
        )}
      </article>
    </>
  );
}

function Benchmark({ data: r }: { data: Results }) {
  const s = r.summary,
    eq = r.equivalence;
  return (
    <>
      <h3>{readable(r.outcome)}</h3>
      <p>{r.explanation}</p>
      <dl>
        <dt>Equivalence</dt>
        <dd>
          {eq ? readable(eq.status) : "—"} {eq?.reason} ·{" "}
          {eq?.rows?.join(" / ") ?? "—"} rows · {metric(eq?.wall_ms, " ms")}
        </dd>
        <dt>Ordered / EXCEPT ALL</dt>
        <dd>
          {yes(eq?.ordered)} / {yes(eq?.same_snapshot_except_all)}
        </dd>
        <dt>Median change</dt>
        <dd>
          {metric(s?.delta_ms, " ms")} · {metric(s?.change_pct, "%")} ·{" "}
          {metric(s?.speedup, "×")}
        </dd>
        <dt>Candidate pairs</dt>
        <dd>
          {metric(s?.wins)} wins · {metric(s?.losses)} losses ·{" "}
          {metric(s?.ties)} ties · {metric(s?.failed_pairs)} failed
        </dd>
        <dt>Index build</dt>
        <dd>
          {metric(r.index?.build_ms, " ms")} ·{" "}
          {metric(r.index?.bytes, " bytes")}
        </dd>
        <dt>Wall time</dt>
        <dd>{metric(r.wall_ms, " ms")}</dd>
        <dt>Integrity</dt>
        <dd>
          Baseline intact {yes(r.baseline_intact)} · cleanup verified{" "}
          {yes(r.cleanup_verified)}
        </dd>
      </dl>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {["Execution (ms)", "Median", "Min", "Max", "IQR"].map((x) => (
                <th key={x}>{x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[s?.baseline, s?.candidate].map((v, i) => (
              <tr key={i}>
                <td>{labels[i]}</td>
                {[v?.median, v?.minimum, v?.maximum, v?.iqr].map((n, j) => (
                  <td key={j}>{metric(n)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {r.profiles.map((p, i) => (
        <Profile key={i} data={p} name={labels[i] + " executed plan"} />
      ))}
      {r.estimates?.map((p, i) => (
        <section key={i}>
          <h2>{labels[i]} estimated plan</h2>
          <pre>{JSON.stringify(p, null, 2)}</pre>
        </section>
      ))}
      <Trials name="Measured pairs" pairs={r.pairs} />
      {!!r.warmups?.length && <Trials name="Warm-up pairs" pairs={r.warmups} />}
    </>
  );
}

function Trials({ name, pairs }: { name: string; pairs: Results["pairs"] }) {
  return (
    <>
      <h2>{name}</h2>
      <p>Execution and planning in ms. Buffer counts are root blocks.</p>
      {!pairs.length ? (
        <p>No samples available.</p>
      ) : (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {[
                  "Pair",
                  "Variant",
                  "Execution",
                  "Planning",
                  "Hits",
                  "Reads",
                  "Temp read",
                  "Temp write",
                ].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pairs.map((pair, i) =>
                pair.map((t, j) => (
                  <tr key={i + "-" + j}>
                    <td>{i + 1}</td>
                    <td>{labels[j]}</td>
                    <td>{t.error ?? t.execution_ms ?? "—"}</td>
                    <td>{t.planning_ms ?? "—"}</td>
                    <td>{t.shared_hits ?? "—"}</td>
                    <td>{t.shared_reads ?? "—"}</td>
                    <td>{t.temp_reads ?? "—"}</td>
                    <td>{t.temp_writes ?? "—"}</td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function Profile({ data: p, name }: { data: Analysis; name: string }) {
  return (
    <section>
      <h2>{name}</h2>
      <p>
        Execution {metric(p.normalized.execution_ms, " ms")} · planning{" "}
        {metric(p.normalized.planning_ms, " ms")}
      </p>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {[
                "Path",
                "Operation",
                "Cost",
                "Est. rows",
                "Rows / loop",
                "Loops",
                "ms / loop",
                "Hits / reads",
                "Temp R / W",
              ].map((x) => (
                <th key={x}>{x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {flatten(p.normalized.root).map((n) => (
              <tr key={n.id}>
                <td>{n.id}</td>
                <td>
                  {n["Node Type"]} {n["Relation Name"]} {n["Index Name"]}
                </td>
                <td>{metric(n["Total Cost"])}</td>
                <td>{metric(n["Plan Rows"])}</td>
                <td>{metric(n["Actual Rows"])}</td>
                <td>{metric(n["Actual Loops"])}</td>
                <td>{metric(n["Actual Total Time"])}</td>
                <td>
                  {metric(n["Shared Hit Blocks"])} /{" "}
                  {metric(n["Shared Read Blocks"])}
                </td>
                <td>
                  {metric(n["Temp Read Blocks"])} /{" "}
                  {metric(n["Temp Written Blocks"])}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {p.recommendations.map((f) => (
        <div key={f.node + f.rule}>
          <h3>
            {f.rule} · node {f.node} · unverified
          </h3>
          <p>
            {f.explanation} {f.action} {f.preconditions} {f.limitations}{" "}
            {f.tradeoff}
          </p>
          <pre>{JSON.stringify(f.evidence, null, 2)}</pre>
        </div>
      ))}
    </section>
  );
}
