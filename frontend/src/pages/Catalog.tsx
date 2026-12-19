import { useCallback, useState } from "react";
import { ArrowRight, KeyRound, Table2 } from "lucide-react";
import { Link } from "react-router-dom";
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
  if (error) return <Problem message={error} retry={retry} />;
  if (!data) return <Loading label="Reading schema" />;
  const t = data.tables.find((t) => t.name === selected) ?? data.tables[0];
  return (
    <>
      <header>
        <h1>Schema Explorer</h1>
        <span className="source-badge">PostgreSQL catalog · {id}</span>
      </header>
      <div className="schema">
        <section className="panel list">
          <h2>
            Tables <span className="count">{data.tables.length}</span>
          </h2>
          {data.tables.map((table) => (
            <button
              key={table.name}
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
            {metric(t.rows)} rows · {metric(t.estimated_rows)} estimated rows ·{" "}
            {metric(t.pages)} pages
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
                            onClick={() => set(f.target_table)}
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
            <code key={i.name}>{i.definition}</code>
          ))}
        </section>
      </div>
    </>
  );
}

export function Overview({ dataset: d }: { dataset: Dataset }) {
  const { data, error, retry } = useResource(api.capabilities);
  return (
    <>
      <header>
        <h1>Overview</h1>
        <Link className="primary" to="/workbench">
          Open workbench <ArrowRight size={16} />
        </Link>
      </header>
      <div className="panel detail">
        <h2>
          PostgreSQL · {d.id} v{d.version}
        </h2>
        <p>{d.description}</p>
        <Link className="text-teal-700 font-semibold" to="/schema">
          {d.table_count} tables · {metric(d.row_count)} rows →
        </Link>
        {data ? (
          <>
            <h3>Supported SQL</h3>
            <ul>
              {data.supported.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
            <h3>Outside the SQL subset</h3>
            <ul>
              {data.unsupported.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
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
      </div>
    </>
  );
}
