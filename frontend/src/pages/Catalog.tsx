import { useCallback, useState } from "react";
import {
  ArrowRight,
  KeyRound,
  Table2,
  Search,
  Network,
  Database,
  Terminal,
  ArrowUpRight,
} from "lucide-react";
import { Link } from "react-router-dom";
import { Relations } from "../features/Relations";
import { examples } from "./Workbench";
import { api } from "../api/client";
import { Loading, Problem } from "../components/Status";
import { metric } from "../features/Plan";
import { useResource } from "../hooks/useResource";
import type { Dataset } from "../types/api";

export function Schema({ id }: { id: string }) {
  const { data, error, retry } = useResource(
    useCallback((signal: AbortSignal) => api.schema(id, signal), [id]),
  );
  const [selected, set] = useState("orders");
  const [query, search] = useState("");
  const [diagram, show] = useState(false);
  if (error) return <Problem message={error} retry={retry} />;
  if (!data) return <Loading label="Reading schema" />;
  const t = data.tables.find((t) => t.name === selected) ?? data.tables[0];
  function follow(name: string) {
    search("");
    set(name);
  }
  const matches = data.tables.filter((t) =>
    t.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <header>
        <h1>Schema Explorer</h1>
        <div className="switch">
          <button aria-pressed={!diagram} onClick={() => show(false)}>
            <Table2 />
            Tables
          </button>
          <button aria-pressed={diagram} onClick={() => show(true)}>
            <Network />
            ER diagram
          </button>
        </div>
      </header>
      {diagram && (
        <section className="panel relations">
          <Relations tables={data.tables} current={t.name} select={follow} />
          <div className="summary">
            Arrows point from foreign keys to referenced columns. Select a table
            to inspect it below.
          </div>
        </section>
      )}
      <div className="schema">
        <section className="panel list">
          <h2>
            Tables <span className="count">{data.tables.length}</span>
          </h2>
          <label className="search">
            <Search size={16} />
            <input
              type="search"
              aria-label="Search tables"
              placeholder="Search tables"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          {!matches.length && <p>No matching tables.</p>}
          {matches.map((table) => (
            <button
              key={table.name}
              aria-pressed={t === table}
              className={t === table ? "current" : ""}
              onClick={() => set(table.name)}
            >
              <Table2 />
              {table.name}
              <small>{metric(table.rows)}</small>
            </button>
          ))}
        </section>
        <section className="panel detail">
          <h2>shop.{t.name}</h2>
          <p>
            {metric(t.rows)} exact rows · {metric(t.estimated_rows)} estimated
            rows · {metric(t.pages)} pages
          </p>
          <div className="overflow-auto">
            <table>
              <thead>
                <tr>
                  <th>Column</th>
                  <th>Type</th>
                  <th>Nullable</th>
                  <th>Key</th>
                </tr>
              </thead>
              <tbody>
                {t.columns.map((c) => (
                  <tr key={c.name}>
                    <td>{c.name}</td>
                    <td>{c.type}</td>
                    <td>{c.nullable ? "Yes" : "No"}</td>
                    <td>
                      {c.primary_key && (
                        <span className="inline-flex items-center gap-1">
                          <KeyRound size={13} />
                          Primary
                        </span>
                      )}
                      {t.foreign_keys
                        .filter((f) => f.column === c.name)
                        .map((f) => (
                          <button
                            key={f.target_table}
                            onClick={() => follow(f.target_table)}
                          >
                            FK <ArrowRight />
                            {f.target_table}.{f.target_column}
                          </button>
                        ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h3>Indexes</h3>
          {t.indexes.map((i) => (
            <div key={i.name} className="index-def">
              <strong>{i.name}</strong> · {i.keys?.join(" → ")}
              <code>{i.definition}</code>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}

export function Overview({
  dataset: d,
  status,
}: {
  dataset: Dataset;
  status: string;
}) {
  const { data, error, retry } = useResource(api.capabilities);
  return (
    <>
      <header>
        <h1>Overview</h1>
        <Link className="primary" to="/workbench">
          Open workbench <ArrowRight size={16} />
        </Link>
      </header>
      <section className="panel detail overview">
        <h2>
          <Database size={18} /> Synthetic shop
        </h2>
        <p>{d.description}</p>
        <div className="metrics">
          <div>
            Reader & API<b>{status === "Connected" ? "Ready" : status}</b>
          </div>
          <div>
            Active dataset
            <b>
              {d.id} · v{d.version}
            </b>
          </div>
          <Link to="/schema">
            Tables
            <b>
              {d.table_count} <ArrowUpRight size={17} />
            </b>
          </Link>
          <div>
            Exact rows<b>{metric(d.row_count)}</b>
          </div>
        </div>
      </section>
      <div className="overview-grid">
        <section className="panel detail">
          <h2>Analysis workflow</h2>
          <ol>
            {[
              [
                "Estimate",
                "Validate a single SELECT and inspect the planner’s row estimates and costs.",
              ],
              [
                "Run actual",
                "Measure timings and buffers. Inspect each operation and its findings.",
              ],
              [
                "Compare",
                "Review a supported change, then check paired trials and result equivalence on an isolated copy.",
              ],
            ].map(([title, text], i) => (
              <li key={title}>
                <span>{i + 1}</span>
                <div>
                  <strong>{title}</strong>
                  <p>{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
        <section className="panel detail">
          <h2>Example queries</h2>
          {examples
            .filter((_, i) => [0, 1, 2, 5, 7].includes(i))
            .map(([name]) => (
              <Link
                className="example-link"
                key={name}
                to={"/workbench?example=" + encodeURIComponent(name)}
              >
                <Terminal size={17} />
                {name}
                <ArrowRight size={16} />
              </Link>
            ))}
        </section>
      </div>
      <section id="guide" className="panel detail">
        <h2>SQL guide</h2>
        {data ? (
          <>
            <div className="guide-grid">
              <div>
                <h3>Supported SQL</h3>
                <ul>
                  {data.supported.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3>Outside the SQL subset</h3>
                <ul>
                  {data.unsupported.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </div>
            </div>
            <h3>Execution limits</h3>
            <p>
              {metric(data.limits.sql_bytes)} SQL bytes ·{" "}
              {data.limits.statement_ms} ms statement timeout ·{" "}
              {data.limits.lock_ms} ms lock timeout · {data.limits.concurrent}{" "}
              concurrent requests
            </p>
          </>
        ) : error ? (
          <Problem message={error} retry={retry} />
        ) : (
          <Loading label="Reading limits" />
        )}
      </section>
    </>
  );
}
