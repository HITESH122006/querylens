import {
  Component,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from "react";
import { Link, useParams } from "react-router-dom";
import { Search, Trash2, FileChartColumn, Bookmark } from "lucide-react";
import { Hosted, useHistoryStore } from "../components/Save";
import { Loading, Problem } from "../components/Status";
import { useResource } from "../hooks/useResource";
import { Plan } from "../features/Plan";
import { Comparison, Proposal } from "./Lab";
import { Report } from "./Report";
import type { Saved } from "../types/api";

const readable = (text: string) => text.replaceAll("_", " ");

export function Library({ reports }: { reports: boolean }) {
  const { recordId } = useParams();
  const hosted = useContext(Hosted);
  const title = reports ? "Reports" : "History";
  return (
    <>
      <header className="no-print">
        <div>
          <h1>{title}</h1>
          <p className="mb-0">
            {hosted
              ? "Saved copies stay in this browser profile. Anyone sharing the profile can read or modify them. Clearing site data removes them."
              : "Saved explicitly on this lab’s SQLite volume. All local users of this lab share these records."}
          </p>
        </div>
        {recordId ? (
          <Link className="accent" to={reports ? "/reports" : "/history"}>
            ← All {title.toLowerCase()}
          </Link>
        ) : (
          <Link className="accent" to="/workbench">
            Open workbench →
          </Link>
        )}
      </header>
      {recordId ? (
        <RecordBoundary>
          <Open id={recordId} report={reports} />
        </RecordBoundary>
      ) : (
        <Index reports={reports} />
      )}
    </>
  );
}

class RecordBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <Problem message="This copy cannot be displayed. Check the record in History." />
    ) : (
      this.props.children
    );
  }
}

function Index({ reports }: { reports: boolean }) {
  const store = useHistoryStore();
  const { data, error, retry } = useResource(store.list);
  const [text, search] = useState("");
  const [kind, filter] = useState("");
  const [outcome, select] = useState("");
  const [issue, fail] = useState("");
  const [confirm, ask] = useState("");
  async function remove(id: string) {
    try {
      await store.remove(id);
      ask("");
      fail("");
      select("");
      retry();
    } catch (e) {
      fail((e as Error).message);
    }
  }
  if (error) return <Problem message={error} retry={retry} />;
  if (!data) return <Loading label="Reading saved results" />;
  const matches = data.filter(
    (row) =>
      (!kind || row.kind === kind) &&
      (!outcome || row.outcome === outcome) &&
      [row.sql, row.dataset_id, row.record_id, readable(row.outcome)]
        .join(" ")
        .toLowerCase()
        .includes(text.trim().toLowerCase()),
  );
  if (!data.length)
    return (
      <section className="panel empty">
        <Bookmark />
        <h2>No saved results yet</h2>
        <p>
          Save a plan from the Workbench or a finished experiment from the Lab
          to build your first report.
        </p>
        <Link to="/workbench">Analyze a query →</Link>
      </section>
    );
  return (
    <section className="panel library">
      <div className="filters">
        <label className="search">
          <Search size={16} />
          <input
            type="search"
            aria-label="Search saved results"
            placeholder="Search SQL, dataset or ID"
            value={text}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <select
          className="example"
          aria-label="Result type"
          value={kind}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">All types</option>
          <option value="analysis">Analyses</option>
          <option value="experiment">Experiments</option>
        </select>
        <select
          className="example"
          aria-label="Outcome"
          value={outcome}
          onChange={(e) => select(e.target.value)}
        >
          <option value="">All outcomes</option>
          {Array.from(new Set(data.map((row) => row.outcome)))
            .sort()
            .map((o) => (
              <option key={o} value={o}>
                {readable(o)}
              </option>
            ))}
        </select>
        <small>
          {matches.length} of {data.length}
        </small>
      </div>
      {issue && <Problem message={issue} />}
      {!matches.length && (
        <p className="px-5">No results match these filters.</p>
      )}
      {matches.map((r) => (
        <article className="record" key={r.record_id}>
          <div>
            <div className="eyebrow">
              {r.kind} · {r.dataset_id}{" "}
              <span className={"verdict " + r.outcome}>
                {readable(r.outcome)}
              </span>
            </div>
            <div className="sql-title">{r.sql}</div>
            <small>
              Saved {new Date(r.saved_at).toLocaleString()} ·{" "}
              {r.record_id.slice(0, 8)}
            </small>
          </div>
          <div className="record-actions">
            {confirm === r.record_id ? (
              <>
                <span>Delete this record?</span>
                <button onClick={() => ask("")}>Keep</button>
                <button onClick={() => void remove(r.record_id)}>
                  Confirm delete
                </button>
              </>
            ) : (
              <>
                <Link
                  className="accent"
                  to={(reports ? "/reports/" : "/history/") + r.record_id}
                >
                  {reports ? "View report" : "Open record"} →
                </Link>
                {!reports && (
                  <button
                    className="icon"
                    title="Delete"
                    aria-label="Delete record"
                    onClick={() => ask(r.record_id)}
                  >
                    <Trash2 />
                  </button>
                )}
              </>
            )}
          </div>
        </article>
      ))}
    </section>
  );
}

function Open({ id, report }: { id: string; report: boolean }) {
  const store = useHistoryStore();
  const load = useCallback((s: AbortSignal) => store.get(id, s), [store, id]);
  const { data, error, retry } = useResource(load);
  if (error) return <Problem message={error} retry={retry} />;
  if (!data) return <Loading label="Reading evidence" />;
  return report ? <Report record={data} /> : <Detail record={data} />;
}

function Detail({ record: r }: { record: Saved }) {
  const e = r.evidence;
  const p = e.provenance!;
  return (
    <>
      <section className="panel detail">
        <div className="record-actions">
          <h2>
            Saved {r.kind} · {readable(r.outcome)}
          </h2>
          <span className="spacer" />
          <Link className="primary" to={"/reports/" + r.record_id}>
            <FileChartColumn size={16} />
            View report
          </Link>
        </div>
        <p>
          {r.dataset_id} v{p.dataset_version} · PostgreSQL {p.postgres_version}{" "}
          · Saved {new Date(r.saved_at).toLocaleString()}
        </p>
        {p.proposal ? (
          <Proposal proposal={p.proposal} sql={p.sql} />
        ) : (
          <pre>{p.sql}</pre>
        )}
        {"status" in e && (
          <p>
            {readable(e.status)} · {e.measured_trials} / {e.total_trials} trials{" "}
            {e.error && " · " + readable(e.error)}
          </p>
        )}
      </section>
      {"mode" in e ? (
        <Plan result={e} />
      ) : e.results ? (
        <Comparison results={e.results} />
      ) : (
        <p>No measurements were returned.</p>
      )}
    </>
  );
}
