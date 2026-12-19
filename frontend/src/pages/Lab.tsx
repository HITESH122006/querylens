import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FlaskConical, Play, Square } from "lucide-react";
import { api } from "../api/client";
import { Loading, Problem } from "../components/Status";
import { metric, Plan } from "../features/Plan";
import { useResource } from "../hooks/useResource";
import type { Candidate, Experiment, Results } from "../types/api";

export type Selection = {
  sql: string;
  rule?: string;
  run?: { proposal: Candidate; job: Experiment };
};
type Choose = (next: Selection) => void;
const labels = ["Baseline", "Candidate"];
const readable = (value: string) => value.replaceAll("_", " ");

export function Lab({
  id,
  selection,
  choose,
}: {
  id: string;
  selection?: Selection;
  choose: Choose;
}) {
  return (
    <>
      <header>
        <h1>Optimization Lab</h1>
        <Link className="text-teal-700 font-semibold" to="/workbench">
          Back to workbench →
        </Link>
      </header>
      {!selection ? (
        <section className="panel empty">
          <FlaskConical />
          <h2>No candidate selected</h2>
          <p>
            Run an actual query in the Workbench, then review optimization
            candidates.
          </p>
          <Link to="/workbench">Open Query Workbench →</Link>
        </section>
      ) : selection.run ? (
        <Monitor
          initial={selection.run.job}
          proposal={selection.run.proposal}
          sql={selection.sql}
        />
      ) : (
        <Review id={id} selection={selection} choose={choose} />
      )}
    </>
  );
}

function Review({
  id,
  selection,
  choose,
}: {
  id: string;
  selection: Selection;
  choose: Choose;
}) {
  const load = useCallback(
    (signal: AbortSignal) => api.candidates(id, selection.sql, signal),
    [id, selection.sql],
  );
  const { data, error, retry } = useResource(load);
  const [pending, start] = useState(false);
  const [issue, fail] = useState("");
  async function submit(proposal: Candidate) {
    start(true);
    try {
      const job = await api.start(proposal.candidate_id);
      choose({ ...selection, run: { proposal, job } });
    } catch (e) {
      fail((e as Error).message);
      start(false);
    }
  }
  if (error) return <Problem message={error} retry={retry} />;
  if (!data)
    return <Loading label="Checking candidates against the baseline" />;
  const options = data.candidates.filter(
    (c) => !selection.rule || selection.rule === c.rule,
  );
  return (
    <>
      {!options.length && (
        <section className="panel detail">
          <h2>No supported candidate</h2>
          <pre>{selection.sql}</pre>
        </section>
      )}
      {data.unsupported.map((reason) => (
        <p className="my-3" key={reason}>
          {reason}
        </p>
      ))}
      {options.map((c) => (
        <section className="panel detail" key={c.candidate_id}>
          <Proposal proposal={c} sql={selection.sql} />
          <p>
            Three warm-ups and 20 measured runs per variant on shared caches.
            Analysis pauses during the experiment. The baseline stays read-only.
          </p>
          <button
            className="primary"
            disabled={pending}
            onClick={() => void submit(c)}
          >
            <Play />
            {pending ? "Starting…" : "Start experiment"}
          </button>
          {issue && <Problem message={issue} retry={retry} />}
        </section>
      ))}
    </>
  );
}

function Proposal({ proposal: c, sql }: { proposal: Candidate; sql: string }) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2>
          {c.rule} ·{" "}
          {c.rewritten_sql
            ? "DATE range rewrite"
            : c.rule === "BROAD01"
              ? "Broad-filter control"
              : "B-tree index"}
        </h2>
        <span className="source-badge">
          {c.dataset_id} · v{c.dataset_version}
        </span>
      </div>
      <h3>Original SQL</h3>
      <pre>{sql}</pre>
      <h3>Proposed change</h3>
      <code>
        {c.rewritten_sql ??
          "B-tree on shop." + c.relation + " (" + c.columns.join(", ") + ")"}
      </code>
      <dl className="proposal">
        <dt>Required</dt>
        <dd>{c.preconditions}</dd>
        <dt>Limitations</dt>
        <dd>{c.limitations}</dd>
        <dt>Trade-off</dt>
        <dd>{c.tradeoff}</dd>
      </dl>
      <details>
        <summary>Supporting evidence</summary>
        <pre>{JSON.stringify(c.evidence, null, 2)}</pre>
      </details>
    </>
  );
}

function Monitor({
  initial,
  proposal,
  sql,
}: {
  initial: Experiment;
  proposal: Candidate;
  sql: string;
}) {
  const [job, setJob] = useState(initial);
  const [issue, fail] = useState("");
  const [cancelling, cancel] = useState(false);
  useEffect(() => {
    if (job.completed_at || issue || cancelling) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api
        .experiment(job.experiment_id, controller.signal)
        .then((next) => {
          if (!controller.signal.aborted) setJob(next);
        })
        .catch((e: Error) => {
          if (!controller.signal.aborted) fail(e.message);
        });
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [job, issue, cancelling]);
  async function stop() {
    cancel(true);
    try {
      setJob(await api.cancel(job.experiment_id));
      fail("");
    } catch (e) {
      fail((e as Error).message);
    } finally {
      cancel(false);
    }
  }
  return (
    <>
      <section className="panel detail">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <h2 aria-live="polite" className="capitalize">
            {readable(job.status)} · {job.measured_trials} / {job.total_trials}{" "}
            measured trials
          </h2>
          {!job.completed_at && (
            <button
              disabled={cancelling || job.cancel_requested}
              onClick={() => void stop()}
            >
              <Square />
              {job.cancel_requested
                ? "Cancellation requested"
                : "Cancel experiment"}
            </button>
          )}
        </div>
        <progress
          aria-label="Measured trials"
          className="w-full accent-teal-700 my-3"
          value={job.measured_trials}
          max={job.total_trials}
        />
        <code>{job.experiment_id}</code>
        {issue && <Problem message={issue} retry={() => fail("")} />}
        {job.error && (
          <Problem
            message={
              "Experiment " + readable(job.status) + " · " + readable(job.error)
            }
          />
        )}
        <details>
          <summary>Proposal · {proposal.rule}</summary>
          <Proposal proposal={proposal} sql={sql} />
        </details>
      </section>
      {job.results && <Comparison results={job.results} />}
    </>
  );
}

export function Comparison({ results: r }: { results: Results }) {
  const [side, select] = useState(0);
  const { summary: s, equivalence: eq } = r;
  return (
    <>
      <section className="panel detail mt-4">
        <h2 className="capitalize">{readable(r.outcome)}</h2>
        <p>{r.explanation}</p>
        {s && (
          <>
            <div className="overflow-x-auto">
              <table>
                <thead>
                  <tr>
                    {["Execution (ms)", "Median", "Min", "Max", "IQR"].map(
                      (label) => (
                        <th key={label}>{label}</th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {[s.baseline, s.candidate].map(
                    (row, i) =>
                      row && (
                        <tr key={i}>
                          <td>{labels[i]}</td>
                          <td>
                            <b>{metric(row.median)}</b>
                          </td>
                          <td>{metric(row.minimum)}</td>
                          <td>{metric(row.maximum)}</td>
                          <td>{metric(row.iqr)}</td>
                        </tr>
                      ),
                  )}
                </tbody>
              </table>
            </div>
            <p>
              Change {metric(s.delta_ms, " ms")} · {metric(s.change_pct, "%")} ·
              Speedup {metric(s.speedup, "×")} · {s.wins} wins · {s.losses}{" "}
              losses · {s.failed_pairs} failed pairs
            </p>
          </>
        )}
        {eq && (
          <>
            <h3>Result verification</h3>
            <p>
              {readable(eq.status)} {eq.reason} · {metric(eq.wall_ms, " ms")}
              {eq.rows &&
                " · " +
                  eq.rows.join(" / ") +
                  " rows · " +
                  (eq.ordered ? "ordered" : "duplicates preserved")}
              {eq.same_snapshot_except_all !== null &&
                " · EXCEPT ALL " +
                  (eq.same_snapshot_except_all ? "passed" : "failed")}
            </p>
          </>
        )}
        {r.index && (
          <>
            <h3>Index construction</h3>
            <code>{r.index.ddl}</code>
            <p>
              {metric(r.index.build_ms, " ms")} ·{" "}
              {metric(r.index.bytes, " bytes")}
            </p>
          </>
        )}
        <p>
          Wall time {metric(r.wall_ms, " ms")} · Cleanup{" "}
          {r.cleanup_verified ? "verified" : "unconfirmed"}
          {r.baseline_intact ? " · Baseline verified" : ""}
        </p>
        {!!r.pairs.length && (
          <details>
            <summary>
              Measured trials and buffers · {r.pairs.length} pairs
            </summary>
            <p>
              Baseline starts odd pairs. Candidate starts even pairs. Block
              counts come from each plan root.
            </p>
            <div className="overflow-auto max-h-96">
              <table>
                <thead>
                  <tr>
                    {[
                      "Pair",
                      "Variant",
                      "Execution ms",
                      "Planning ms",
                      "Shared hits",
                      "Shared reads",
                      "Temp reads",
                      "Temp writes",
                    ].map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {r.pairs.map((pair, i) =>
                    pair.map((t, j) => (
                      <tr key={i + "-" + j}>
                        <td>{i + 1}</td>
                        <td>{labels[j]}</td>
                        <td>{t.error ?? metric(t.execution_ms)}</td>
                        <td>{metric(t.planning_ms)}</td>
                        <td>{metric(t.shared_hits)}</td>
                        <td>{metric(t.shared_reads)}</td>
                        <td>{metric(t.temp_reads)}</td>
                        <td>{metric(t.temp_writes)}</td>
                      </tr>
                    )),
                  )}
                </tbody>
              </table>
            </div>
          </details>
        )}
      </section>
      {r.profiles.length === 2 && (
        <>
          <div className="review">
            <h2>Execution plans</h2>
            <div className="flex gap-2">
              {labels.map((name, i) => (
                <button
                  key={name}
                  aria-pressed={i === side}
                  className={side === i ? "primary" : ""}
                  onClick={() => select(i)}
                >
                  {name} plan
                </button>
              ))}
            </div>
          </div>
          <Plan key={side} result={r.profiles[side]} />
        </>
      )}
    </>
  );
}
