import { useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  useNavigate,
  NavLink,
  Route,
  Routes,
  Navigate,
  Link,
} from "react-router-dom";
import {
  LayoutGrid,
  TerminalSquare,
  Network,
  FlaskConical,
  History,
  FileChartColumn,
  Database,
  ChevronRight,
  BookOpen,
  ShieldCheck,
} from "lucide-react";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import { useResource } from "./hooks/useResource";
import { api } from "./api/client";
import { Lab, type Selection } from "./pages/Lab";
import { Workbench } from "./pages/Workbench";
import { Schema, Overview } from "./pages/Catalog";
import "./style.css";
import { Loading, Problem } from "./components/Status";

const pages = [
  { path: "/overview", name: "Overview", icon: LayoutGrid },
  { path: "/workbench", name: "Query Workbench", icon: TerminalSquare },
  { path: "/schema", name: "Schema Explorer", icon: Network },
  { path: "/lab", name: "Optimization Lab", icon: FlaskConical },
  { path: "/history", name: "History", icon: History },
  { path: "/reports", name: "Reports", icon: FileChartColumn },
];
function App() {
  const { data, error, retry } = useResource(api.datasets);
  const navigate = useNavigate();
  const [selection, choose] = useState<Selection>();
  const [id, select] = useState("");
  const active = data?.find((d) => d.id === id) ?? data?.[0];
  return (
    <div className="shell">
      <aside className="sidebar">
        <Link to="/workbench" className="brand">
          <svg
            width="34"
            height="34"
            viewBox="0 0 36 36"
            fill="none"
            aria-hidden="true"
          >
            <circle
              cx="15"
              cy="15"
              r="12"
              stroke="currentColor"
              strokeWidth="3.4"
            />
            <path
              d="m24 24 8 8M10 17v-4m5 7V10m5 6v-3"
              stroke="currentColor"
              strokeLinecap="round"
              strokeWidth="3.4"
            />
          </svg>
          QueryLens
        </Link>
        <nav>
          <div className="eyebrow">Workspace</div>
          {pages.map(({ name, path, icon: Icon }, i) => (
            <NavLink to={path} key={path}>
              <Icon />
              {name}
              {i >= 4 && <small>Soon</small>}
            </NavLink>
          ))}
        </nav>
        <div className="side-bottom">
          <Link to="/overview">
            <BookOpen size={16} />
            SQL guide
            <ChevronRight size={14} />
          </Link>
          <div className="connection">
            <Database size={18} />
            <div>
              <strong>PostgreSQL 17</strong>
              <span>
                <i className={active ? "online" : ""} />
                {active ? "Connected" : error ? "Unavailable" : "Connecting"}
              </span>
            </div>
          </div>
        </div>
      </aside>
      <main>
        <div className="topbar">
          <span>Workspace</span>
          <ChevronRight size={14} />
          <strong>Local lab</strong>
          <span className="safety">
            <ShieldCheck size={15} />
            Read-only
          </span>
        </div>
        <div className="content">
          {active && data ? (
            <Routes>
              <Route path="/overview" element={<Overview dataset={active} />} />
              <Route path="/schema" element={<Schema id={active.id} />} />
              <Route
                path="/workbench"
                element={
                  <Workbench
                    key={active.id}
                    id={active.id}
                    datasets={data}
                    select={select}
                    review={(sql, rule) => {
                      choose({ sql, rule });
                      navigate("/lab");
                    }}
                  />
                }
              />
              <Route
                path="/lab"
                element={
                  <Lab id={active.id} selection={selection} choose={choose} />
                }
              />
              {pages.slice(4).map(({ name, path, icon: Icon }) => (
                <Route
                  key={path}
                  path={path}
                  element={
                    <section className="panel empty">
                      <Icon />
                      <h1>{name}</h1>
                      <p>Planned for a later phase. This page is not active.</p>
                      <Link to="/workbench">Back to workbench →</Link>
                    </section>
                  }
                />
              ))}
              <Route path="*" element={<Navigate to="/workbench" replace />} />
            </Routes>
          ) : error || data ? (
            <Problem message={error ?? "No dataset available."} retry={retry} />
          ) : (
            <Loading label="Connecting to the local lab" />
          )}
        </div>
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
