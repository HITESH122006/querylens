import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FlaskConical, Play, Square } from "lucide-react";
import { api, ApiError } from "../api/client";
import { Loading, Problem } from "../components/Status";
import { Save } from "../components/Save";
import { rememberJob } from "../hooks/useRecovery";
import { metric } from "../features/Plan";
import { useResource } from "../hooks/useResource";
import type { Candidate, Experiment, Results } from "../types/api";

import { PlanComparison } from "../features/PlanComparison";
const Archive = lazy(() => import("../features/Archive"));
const Charts = lazy(() => import("../features/Charts"));

export type Selection = {
  sql: string;
  rule?: string;
  recovered?: boolean;
  volatile?: boolean;
  starting?: boolean;
  issue?: string;
  expired?: boolean;
  run?: { proposal: Candidate; job: Experiment };
};
type Choose = (next: Selection) => void;
const labels = ["Baseline", "Candidate"];
const readable = (value: string) => value.replaceAll("_", " ");

export function Lab({
  enabled = true,
  id,
  selection,
  choose,
}: {
  id: string;
  selection?: Selection;
  enabled?: boolean;
  choose: Choose;
}) {
  return (
    <>
      <header>
        <h1>Optimization Lab</h1>
        <Link className="accent" to="/workbench">
          Back to workbench →
        </Link>
      </header>
      {!enabled ? (
        <Suspense fallback={<Loading label="Reading archive" />}>
          <Archive />
        </Suspense>
      ) : !selection ? (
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
        <Monitor selection={selection} choose={choose} />
      ) : (
        <Review id={id} selection={selection} choose={choose} />
      )}
      {enabled && !selection && (
        <Suspense fallback={<Loading label="Reading archive" />}>
          <Archive />
        </Suspense>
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
  const pending = selection.starting;
  const issue = selection.issue;
  async function submit(proposal: Candidate) {
    choose({ ...selection, starting: true, issue: undefined });
    try {
      const job = await api.start(proposal.candidate_id);
      choose({
        ...selection,
        starting: false,
        issue: undefined,
        volatile: !rememberJob(job.experiment_id),
        run: { proposal, job },
      });
    } catch (e) {
      choose({
        ...selection,
        starting: false,
        issue:
          (e as Error).message +
          (e instanceof ApiError
            ? ""
            : " Submission status unknown. Check reader availability before starting another run."),
      });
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
          {issue && (
            <Problem
              message={issue}
              retry={() => {
                choose({ ...selection, issue: undefined });
                retry();
              }}
            />
          )}
        </section>
      ))}
    </>
  );
}

export function Proposal({
  proposal: c,
  sql,
}: {
  proposal: Candidate;
  sql: string;
}) {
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
      <div className="sql-pair">
        <div>
          <h3>Original SQL</h3>
          <pre>{sql}</pre>
        </div>
        <div>
          <h3>Proposed change</h3>
          <code>
            {c.rewritten_sql ??
              "B-tree on shop." +
                c.relation +
                " (" +
                c.columns.join(", ") +
                ")"}
          </code>
        </div>
      </div>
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
  selection,
  choose,
}: {
  selection: Selection;
  choose: Choose;
}) {
  const { job, proposal } = selection.run!;
  const { sql, issue, expired } = selection;
  const [cancelling, cancel] = useState(false);
  const update = useCallback(
    (next: Experiment) => {
      if (next.experiment_id !== job.experiment_id)
        throw new Error("Unexpected experiment ID. Retry status.");
      choose({ ...selection, issue: undefined, run: { job: next, proposal } });
    },
    [choose, selection, job, proposal],
  );
  const fail = useCallback(
    (e: Error) => {
      const expired =
        e instanceof ApiError &&
        ["unknown_experiment", "session_expired"].includes(e.code);
      choose({
        ...selection,
        expired,
        issue:
          expired && e instanceof ApiError && e.code === "session_expired"
            ? e.message
            : expired
              ? "Experiment expired or the worker restarted. Analyze the query again for a new candidate."
              : e.message + " Status unknown. The worker may still be running.",
      });
    },
    [choose, selection],
  );
  useEffect(() => {
    if (job.completed_at || issue || cancelling) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api
        .experiment(job.experiment_id, controller.signal)
        .then((next) => {
          if (!controller.signal.aborted) update(next);
        })
        .catch((e: Error) => {
          if (!controller.signal.aborted) fail(e);
        });
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [job, issue, cancelling, update, fail]);
  async function stop() {
    cancel(true);
    try {
      update(await api.cancel(job.experiment_id));
    } catch (e) {
      fail(e as Error);
    } finally {
      cancel(false);
    }
  }
  return (
    <>
      {selection.recovered && (
        <div className="notice">
          Recovered experiment · Server status restored
        </div>
      )}
      {selection.volatile && (
        <Problem message="Tab storage unavailable. Keep this page open to monitor the experiment." />
      )}
      <section className="panel detail">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <h2 aria-live="polite" className="stage">
            {issue ? "Last known · " : ""}
            {readable(job.status)} · {job.measured_trials} / {job.total_trials}{" "}
            measured trials
          </h2>
          {!job.completed_at && !expired && (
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
          className="w-full my-3"
          value={job.measured_trials}
          max={job.total_trials}
        />
        {!job.completed_at && !expired && (
          <p>
            The run continues across pages. Only the job ID is kept in this tab.
            Use Cancel experiment to request cancellation.
          </p>
        )}
        <div className="run-info">
          <span>
            {proposal.dataset_id} · {proposal.rule} · {proposal.relation}
          </span>
          <small>Run {job.experiment_id}</small>
        </div>
        {issue && (
          <Problem
            message={issue}
            retry={
              expired
                ? undefined
                : () => choose({ ...selection, issue: undefined })
            }
          />
        )}
        {job.error && (
          <Problem
            message={
              "Experiment " + readable(job.status) + " · " + readable(job.error)
            }
          />
        )}
        <details>
          <summary>Original SQL and proposal · {proposal.rule}</summary>
          <Proposal proposal={proposal} sql={sql} />
        </details>
      </section>
      {job.completed_at && job.provenance && (
        <Save key={job.experiment_id} value={job} />
      )}
      {job.completed_at && job.results && <Comparison results={job.results} />}
    </>
  );
}

export function Comparison({ results: r }: { results: Results }) {
  const { summary: s, equivalence: eq } = r;
  return (
    <>
      <section className="panel detail mt-4">
        <h2 className={"capitalize verdict " + r.outcome}>
          {readable(r.outcome)}
        </h2>
        {r.outcome === "rejected" && (
          <p className="error">
            {s?.delta_ms != null && s.delta_ms < 0
              ? "Faster, but the results differ. "
              : ""}
            Do not use this candidate.
          </p>
        )}
        <p>{r.explanation}</p>
        {!eq && <p>Result verification unavailable.</p>}
        {s && (
          <div className="metrics">
            <div>
              Baseline median<b>{metric(s.baseline?.median, " ms")}</b>
            </div>
            <div>
              Candidate median<b>{metric(s.candidate?.median, " ms")}</b>
            </div>
            <div>
              Median change<b>{metric(s.delta_ms, " ms")}</b>
              {metric(s.change_pct, "%", 2)}
            </div>
            <div>
              Speedup<b>{metric(s.speedup, "×", 2)}</b>
              {s.wins} paired wins
            </div>
          </div>
        )}
        {(s || r.pairs.length > 0) && (
          <Suspense fallback={<Loading label="Loading charts" />}>
            <Charts results={r} />
          </Suspense>
        )}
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
              Candidate · {s.wins} wins · {s.losses} losses · {metric(s.ties)}{" "}
              ties · {s.failed_pairs} failed pairs. IQR is the middle 50%
              spread. — unavailable.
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
                  (eq.ordered == null
                    ? "order unavailable"
                    : eq.ordered
                      ? "ordered"
                      : "duplicates preserved")}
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
          {r.cleanup_verified ? "verified" : "unconfirmed"} · Baseline{" "}
          {r.baseline_intact == null
            ? "unchecked"
            : r.baseline_intact
              ? "verified"
              : "failed integrity check"}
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
            <div className="overflow-auto max-h-96" tabIndex={0}>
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
                        <td>{t.error ?? t.execution_ms ?? "—"}</td>
                        <td>{t.planning_ms ?? "—"}</td>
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
      {r.profiles.length === 2 && <PlanComparison results={r} />}
    </>
  );
}
