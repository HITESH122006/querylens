import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Terminal,
  Copy,
  Database,
  FileCode2,
  Maximize2,
  Minimize2,
  Play,
  ShieldCheck,
  Square,
  Workflow,
} from "lucide-react";
import { api } from "../api/client";
import { Save } from "../components/Save";
import { Plan } from "../features/Plan";
import { Loading, Problem } from "../components/Status";
import type { Dataset, Mode, Analysis, Validation } from "../types/api";
const SqlEditor = lazy(() => import("../components/SqlEditor"));

export const examples = [
  [
    "Order details",
    `SELECT o.id, i.product_id, i.quantity
FROM orders AS o
JOIN order_items AS i ON i.order_id = o.id
WHERE o.customer_id = 814`,
  ],
  [
    "Selective scan",
    `SELECT id, amount
FROM orders
WHERE customer_id = 814`,
  ],
  [
    "Broad filter",
    `SELECT id
FROM orders
WHERE status = 'paid'`,
  ],
  [
    "Existing index",
    `SELECT id, amount
FROM orders
WHERE id = 1`,
  ],
  [
    "Correlated filters",
    `SELECT id
FROM orders
WHERE status = 'refunded' AND refunded = TRUE`,
  ],
  [
    "Ordered limit",
    `SELECT id, amount
FROM orders
ORDER BY amount, id
LIMIT 100`,
  ],
  [
    "Sales by status",
    `SELECT status, COUNT(*), SUM(amount)
FROM orders
GROUP BY status`,
  ],
  [
    "Order dates",
    `SELECT id, created_on
FROM orders
WHERE EXTRACT(YEAR FROM created_on) = 2023`,
  ],
];
type Action = Mode | "validate";
export function Workbench({
  initial = examples[0][1],
  blocked = false,
  datasets,
  id,
  select,
  review,
}: {
  initial?: string;
  blocked?: boolean;
  datasets: Dataset[];
  id: string;
  review?: (sql: string, rule?: string) => void;
  select: (id: string) => void;
}) {
  const [sql, setSql] = useState(initial);
  const [cancelled, markCancelled] = useState(false);
  const [auto] = useState(!blocked);
  const [expanded, expand] = useState(false);
  const [copied, copy] = useState(false);
  const [busy, setBusy] = useState<Action>();
  const [error, setError] = useState("");
  const [validation, setValidation] = useState<Validation>();
  const [result, setResult] = useState<Analysis>();
  const req = useRef<AbortController | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const cancelButton = useRef<HTMLButtonElement | null>(null);
  const run = useCallback(
    async (mode: Action, text: string, button?: HTMLButtonElement) => {
      trigger.current = button ?? null;
      req.current?.abort();
      const controller = new AbortController();
      req.current = controller;
      markCancelled(false);
      setBusy(mode);
      setError("");
      setValidation(undefined);
      if (mode !== "validate") setResult(undefined);
      try {
        const data =
          mode === "validate"
            ? await api.validate(id, text, controller.signal)
            : await api.analyze(id, text, mode, controller.signal);
        if (controller.signal.aborted) return;
        if ("status" in data) {
          setValidation(data);
          if (data.status !== "supported") setResult(undefined);
        } else setResult(data);
      } catch (e) {
        if (!controller.signal.aborted) setError((e as Error).message);
      } finally {
        if (!controller.signal.aborted) setBusy(undefined);
      }
    },
    [id],
  );
  // Disabling the active command drops keyboard focus outside the editor.
  // Leave focus alone for automatic estimates and Monaco shortcuts.
  useLayoutEffect(() => {
    if (!trigger.current) return;
    if (busy) cancelButton.current?.focus({ preventScroll: true });
    else {
      if (document.activeElement === document.body)
        trigger.current.focus({ preventScroll: true });
      trigger.current = null;
    }
  }, [busy]);
  useEffect(() => {
    if (auto) void run("estimated", initial);
    return () => req.current?.abort();
  }, [run, initial, auto]);
  function cancel() {
    req.current?.abort();
    setBusy(undefined);
  }
  function edit(text: string) {
    cancel();
    markCancelled(false);
    setSql(text);
    setResult(undefined);
    setValidation(undefined);
    setError("");
    copy(false);
  }
  const disabled = blocked || !!busy || !sql.trim();
  const invalid = validation && validation.status !== "supported";
  return (
    <>
      <header>
        <h1>Query Workbench</h1>
        <label className="dataset">
          <Database size={16} />
          <span>Dataset</span>
          <select
            aria-label="Dataset"
            value={id}
            onChange={(e) => select(e.target.value)}
          >
            {datasets.map((d) => (
              <option key={d.id} value={d.id}>
                {d.id} · v{d.version}
              </option>
            ))}
          </select>
          <ChevronDown size={14} />
        </label>
      </header>
      <section
        className="panel editor"
        onKeyDownCapture={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
            e.preventDefault();
            e.stopPropagation();
            if (!disabled) void run(e.shiftKey ? "estimated" : "actual", sql);
          }
          if (e.key === "Escape" && busy) {
            cancel();
            markCancelled(true);
          }
        }}
      >
        <div className="editor-head">
          <h2>
            <Terminal size={18} /> SQL editor
          </h2>
          <label className="example">
            <FileCode2 size={15} />
            <select
              aria-label="SQL example"
              value={examples.find((row) => row[1] === sql)?.[0] ?? ""}
              onChange={(e) =>
                edit(examples.find((row) => row[0] === e.target.value)![1])
              }
            >
              <option value="" disabled>
                Examples
              </option>
              {examples.map(([name]) => (
                <option key={name}>{name}</option>
              ))}
            </select>
            <ChevronDown size={14} />
          </label>
          <button
            className="icon"
            aria-label={copied ? "SQL copied" : "Copy SQL"}
            title="Copy SQL"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(sql);
                copy(true);
                setTimeout(() => copy(false), 1500);
              } catch {
                setError(
                  "Clipboard unavailable. Select the SQL to copy it manually.",
                );
              }
            }}
          >
            {copied ? <Check /> : <Copy />}
          </button>
          <button
            className="icon"
            aria-label={expanded ? "Collapse editor" : "Expand editor"}
            title={expanded ? "Collapse editor" : "Expand editor"}
            onClick={() => expand(!expanded)}
          >
            {expanded ? <Minimize2 /> : <Maximize2 />}
          </button>
        </div>
        <Suspense
          fallback={
            <div className="p-6" style={{ height: "var(--editor-height)" }}>
              <Loading label="Loading SQL editor" />
            </div>
          }
        >
          <SqlEditor value={sql} expanded={expanded} onChange={edit} />
        </Suspense>
        <div className="actions">
          <div aria-live="polite" className="state">
            {busy ? (
              <Loading
                label={
                  busy === "validate"
                    ? "Validating SQL"
                    : busy === "actual"
                      ? "Executing query"
                      : "Estimating plan"
                }
              />
            ) : error ? (
              "Request failed"
            ) : invalid ? (
              validation.status
            ) : validation || result ? (
              <>
                <CheckCircle2 size={15} />
                {validation
                  ? "SQL validated"
                  : result?.mode === "actual"
                    ? "Analysis complete"
                    : "Plan estimated"}
              </>
            ) : blocked ? (
              "Analysis paused"
            ) : !sql.trim() ? (
              "Enter a SELECT to enable analysis"
            ) : (
              <>
                {cancelled && <span>Cancelled · </span>}
                <span>Ready to validate</span>
              </>
            )}
          </div>
          {busy && (
            <button
              ref={cancelButton}
              aria-keyshortcuts="Escape"
              onClick={() => {
                cancel();
                markCancelled(true);
              }}
            >
              <Square size={13} />
              Cancel
            </button>
          )}
          <button
            disabled={disabled}
            onClick={(e) => run("validate", sql, e.currentTarget)}
          >
            <ShieldCheck />
            Validate
          </button>
          <button
            disabled={disabled}
            title="Estimate (Ctrl or ⌘ + Shift + Enter)"
            onClick={(e) => run("estimated", sql, e.currentTarget)}
          >
            <Workflow />
            Estimate
          </button>
          <button
            aria-keyshortcuts="Control+Enter Meta+Enter"
            title="Run actual (Ctrl or ⌘ + Enter)"
            className="primary"
            disabled={disabled}
            onClick={(e) => run("actual", sql, e.currentTarget)}
          >
            <Play size={14} fill="currentColor" />
            Run actual
            <kbd aria-hidden="true">
              {/Mac/.test(navigator.platform) ? "⌘" : "Ctrl"} ↵
            </kbd>
          </button>
        </div>
        {error && <Problem message={error} />}
        {invalid &&
          validation.findings.map((f) => (
            <Problem
              key={f.code}
              message={
                f.message +
                " PostgreSQL check " +
                (validation.semantic === "failed" ? "failed." : "skipped.")
              }
            />
          ))}
      </section>
      {result ? (
        <>
          {result.analysis_id && (
            <Save key={result.analysis_id} value={result} />
          )}
          {result.mode === "actual" && review && (
            <div className="review notice">
              <span>Test a candidate on an isolated copy of the shop.</span>
              <button onClick={() => review(sql)}>
                Review optimization candidates →
              </button>
            </div>
          )}
          <Plan
            result={result}
            review={review ? (rule) => review(sql, rule) : undefined}
          />
        </>
      ) : (
        <section className="panel empty">
          {busy ? (
            <Loading label="Waiting for PostgreSQL" />
          ) : (
            <>
              <Workflow />
              <h2>Execution plan</h2>
              <p>Estimate a plan or run the query to inspect its operations.</p>
            </>
          )}
        </section>
      )}
    </>
  );
}
