import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  useNavigate,
  useLocation,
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
  PanelLeft,
  Menu,
  X,
} from "lucide-react";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import { useConnection } from "./hooks/useConnection";
import { Hosted } from "./components/Save";
import { api } from "./api/client";
import { useRecovery } from "./hooks/useRecovery";
import { useResource } from "./hooks/useResource";
import { Library } from "./pages/Library";
import { Lab } from "./pages/Lab";
import { Workbench, examples } from "./pages/Workbench";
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
function Bootstrap() {
  const { data, error, retry } = useResource(api.capabilities);
  if (!data)
    return (
      <main className="content">
        {error ? (
          <>
            <span className="connection">API unavailable</span>
            <Problem message={error} retry={retry} />
          </>
        ) : (
          <Loading label="Connecting to QueryLens" />
        )}
      </main>
    );
  const hosted = data.profile === "hosted";
  return (
    <Hosted.Provider value={hosted}>
      <App hosted={hosted} experiments={data.experiments} />
    </Hosted.Provider>
  );
}
function App({
  hosted,
  experiments,
}: {
  hosted: boolean;
  experiments: boolean;
}) {
  const navigate = useNavigate();
  const { pathname, search, hash } = useLocation();
  const path = pathname.replace(/\/$/, "").toLowerCase();
  const {
    selection,
    choose,
    recovering,
    recoveryError,
    retryRecovery,
    dismiss,
  } = useRecovery(path);
  const job = selection?.run?.job;
  const tracking = !!(
    selection?.starting ||
    (job && !job.completed_at && !selection?.expired)
  );
  const { data, error, status, retry } = useConnection(
    path,
    tracking || recovering,
  );
  const state = tracking
    ? selection?.issue
      ? "Status unknown"
      : selection?.starting
        ? "Submitting"
        : "Experiment active"
    : status;
  const [id, select] = useState("");
  const active = data?.find((d) => d.id === id) ?? data?.[0];
  const proposal = selection?.run?.proposal;
  const previousDataset =
    proposal &&
    active &&
    (proposal.dataset_id !== active.id ||
      proposal.dataset_version !== active.version);
  const [compact, toggle] = useState(false);
  const [menu, show] = useState(false);
  const example = new URLSearchParams(search).get("example");
  const initial = examples.find(([name]) => name === example)?.[1];
  useEffect(() => {
    show(false);
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [path, search, hash, active?.id]);
  const indicator = (
    <span className="connection" role="status">
      <i
        className={
          state === "Connected"
            ? "online"
            : tracking || state === "Experiment active"
              ? "pending"
              : ""
        }
      />
      {state}
    </span>
  );
  return (
    <div
      className={
        "shell" + (compact ? " compact" : "") + (menu ? " menu-open" : "")
      }
      onKeyDown={(e) => {
        if (e.key === "Escape") show(false);
      }}
    >
      <a href="#content" className="skip">
        Skip to content
      </a>
      <aside className="sidebar">
        <Link to="/workbench" className="brand" aria-label="QueryLens">
          <svg viewBox="0 0 36 36" fill="none" aria-hidden="true">
            <circle
              cx="15"
              cy="15"
              r="12"
              stroke="currentColor"
              strokeWidth="3.5"
            />
            <path
              d="m24 24 8 8M10 17v-4m5 7V10m5 6v-3"
              stroke="currentColor"
              strokeLinecap="round"
              strokeWidth="3.5"
            />
          </svg>
          <span>QueryLens</span>
        </Link>
        <button
          className="icon mobile"
          aria-label="Toggle navigation"
          aria-expanded={menu}
          onClick={() => show(!menu)}
        >
          {menu ? <X /> : <Menu />}
        </button>
        <nav aria-label="Main">
          {pages.map(({ name, path, icon: Icon }, i) => (
            <div key={path}>
              {(i === 0 || i === 4) && (
                <div className="eyebrow">
                  {i === 0 ? "Workspace" : "Library"}
                </div>
              )}
              <NavLink
                to={path}
                aria-label={name}
                title={name}
                onClick={() => show(false)}
              >
                <Icon />
                <span>{name}</span>
                {path === "/lab" && tracking && <i className="pending" />}
              </NavLink>
            </div>
          ))}
        </nav>
        <div className="side-bottom">
          <Link to="/overview#guide" aria-label="SQL guide" title="SQL guide">
            <BookOpen />
            <span>SQL guide</span>
            <ChevronRight size={14} />
          </Link>
          <div className="database">
            <Database />
            <div>PostgreSQL 17{indicator}</div>
          </div>
        </div>
      </aside>
      <main>
        <div className="topbar">
          <button
            className="icon collapse-nav"
            aria-label="Toggle sidebar"
            aria-expanded={!compact}
            onClick={() => toggle(!compact)}
          >
            <PanelLeft />
          </button>
          <span className="crumb">
            {hosted ? "Hosted lab" : "Local lab"} <ChevronRight size={14} />
          </span>
          <span className="source">
            <Database size={15} />
            {hosted && <span className="mobile-profile">Hosted · </span>}{" "}
            {active ? active.id + " · v" + active.version : "PostgreSQL"}
          </span>
          <span className="spacer" />
          {tracking ? (
            <Link to="/lab" className="busy-link">
              {indicator}
            </Link>
          ) : (
            <div className="top-status">{indicator}</div>
          )}
          <span className="safety">
            <ShieldCheck size={15} />
            Read-only
          </span>
        </div>
        <div className="content" id="content" tabIndex={-1}>
          {tracking && path !== "/lab" && (
            <Link to="/lab" className="notice">
              Experiment status ·{" "}
              {selection?.issue
                ? "Check connection"
                : (job?.status.replaceAll("_", " ") ?? "Submitting")}
              . Leaving the Lab does not cancel a run. View experiment →
            </Link>
          )}
          {error && !tracking && <Problem message={error} retry={retry} />}
          {recoveryError && (
            <div className="save-row">
              <Problem
                message={recoveryError}
                retry={recovering ? retryRecovery : undefined}
              />
              <button onClick={dismiss}>Dismiss</button>
            </div>
          )}
          {recovering && !recoveryError && (
            <Loading label="Checking previous experiment" />
          )}
          {!experiments &&
            ["/overview", "/workbench", "/lab"].includes(path) && (
              <div className="notice">
                Live optimization experiments are temporarily unavailable.
                Analysis and recommendations remain live.{" "}
                <Link to="/lab#recorded">Recorded examples →</Link>
              </div>
            )}
          <Routes>
            {active && data && (
              <>
                <Route
                  path="/overview"
                  element={<Overview dataset={active} status={state} />}
                />
                <Route
                  path="/schema"
                  element={
                    <Schema
                      key={active.id + ":" + active.version}
                      id={active.id}
                    />
                  }
                />
                <Route
                  path="/workbench"
                  element={
                    <Workbench
                      key={active.id + ":" + active.version + search}
                      initial={initial}
                      id={active.id}
                      datasets={data}
                      select={select}
                      blocked={tracking || status === "Experiment active"}
                      review={
                        !experiments
                          ? undefined
                          : (sql, rule) => {
                              if (!tracking) {
                                choose({ sql, rule });
                                navigate("/lab");
                              }
                            }
                      }
                    />
                  }
                />
              </>
            )}
            <Route
              path="/history/:recordId?"
              element={<Library reports={false} key={path} />}
            />
            <Route
              path="/reports/:recordId?"
              element={<Library reports key={path} />}
            />
            <Route path="/lab" element={null} />
            <Route
              path="*"
              element={
                active ? (
                  <Navigate to="/workbench" replace />
                ) : error || recovering ? null : tracking ? (
                  <Link className="accent" to="/lab">
                    See recovered experiment →
                  </Link>
                ) : (
                  <Loading label="Connecting to the lab" />
                )
              }
            />
          </Routes>
          {!recovering && (path === "/lab" || tracking) && (
            <div hidden={path !== "/lab"}>
              {previousDataset && (
                <div className="notice">
                  This experiment belongs to {proposal.dataset_id} v
                  {proposal.dataset_version}. The active dataset has changed.
                </div>
              )}
              <Lab
                enabled={experiments}
                id={active?.id ?? proposal?.dataset_id ?? "standard"}
                selection={selection}
                choose={choose}
              />
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <Bootstrap />
  </BrowserRouter>,
);
