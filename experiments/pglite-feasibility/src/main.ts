import type { Request } from "./worker.ts";
import type { Scale } from "./dataset.ts";
import type { analyze } from "./plan.ts";
import type { Case, compare } from "./bench.ts";
import "./style.css";

const element = <T extends HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const output = element("output");
const status = element("status");
const editor = element<HTMLTextAreaElement>("sql");
const size = element<HTMLSelectElement>("scale");
const example = element<HTMLSelectElement>("example");
const now = () => performance.now();
const stringify = (v: unknown) =>
  JSON.stringify(v, (_, x) => (typeof x === "bigint" ? x.toString() : x), 2);
let last = now(),
  maxGap = 0,
  ticks = 0,
  blocks = 0;
function beat() {
  const t = now(),
    gap = t - last;
  last = t;
  maxGap = Math.max(maxGap, gap);
  if (gap >= 500) blocks++;
  ticks++;
  element("pulse").textContent =
    `Heartbeat ${ticks} · max gap ${Math.round(maxGap)} ms`;
}
setInterval(beat, 50);
function heartbeat() {
  return { ticks, maxGap: Math.max(maxGap, now() - last), blocks };
}

let worker: Worker | undefined;
let ready = false;
let cancel: (() => void) | undefined;
function controls() {
  for (const button of document.querySelectorAll("button")) {
    button.disabled =
      button.id === "cancel"
        ? !cancel
        : !!cancel || (!ready && button.id !== "init");
  }
  size.disabled = editor.disabled = example.disabled = !!cancel;
  element<HTMLButtonElement>("compare").disabled ||= size.value === "standard";
}
function discard() {
  worker?.terminate();
  worker = undefined;
  ready = false;
}
function render(request: Request, value: unknown) {
  const display = (s: string) => {
    output.textContent = s;
  };
  if (request.op === "query") {
    const { estimated, actual, rows, fields } = value as Awaited<
      ReturnType<typeof analyze>
    >;
    display(
      stringify({
        operations: actual.operations,
        executionMs: actual.normalized.execution_ms,
        fields,
        rows,
        estimated: estimated.raw,
        actual: actual.raw,
      }),
    );
  } else if (request.op === "compare") {
    const result = value as Awaited<ReturnType<typeof compare>>;
    display(
      stringify({
        equivalent: result.equal,
        rows: result.baseline.data.rows.length,
        sql: result.sql,
        candidateSql: result.other,
        summary: result.outcome === "measured" ? result.summary : "rejected",
        index: result.index,
        cleanup: result.cleanupVerified,
        baseline: result.baseline.actual,
        candidate: result.candidate.actual,
      }),
    );
  } else display(stringify(value));
}

function run(
  request: Request,
  stop?: "manual" | "watchdog",
): Promise<{ ms: number; value: unknown }> {
  if (cancel) return Promise.reject(new Error("Busy"));
  if (request.op === "init") {
    discard();
    size.value = request.scale;
    worker = new Worker(new URL("./worker.ts", import.meta.url), {
      type: "module",
    });
  }
  if (!worker || (request.op !== "init" && !ready))
    return Promise.reject(new Error("Initialize first"));
  const active = worker;
  const start = now();
  const deadline = ["init", "compare", "loads", "hash"].includes(request.op)
    ? 60000
    : 5000;
  status.textContent = request.op + " in progress";
  output.textContent = "";
  return new Promise((resolve, reject) => {
    let timer = window.setTimeout(() => abort("Watchdog"), deadline);
    let startedAt: number | undefined;
    function finish() {
      clearTimeout(timer);
      active.onmessage = active.onerror = null;
      cancel = undefined;
      controls();
    }
    function abort(reason: string) {
      const stoppedAt = now();
      discard();
      finish();
      status.textContent = reason + " · state discarded. Initialize again.";
      reject(Object.assign(new Error(reason), { stoppedAt, startedAt }));
    }
    cancel = () => abort("Cancelled");
    controls();
    active.onerror = (e) => abort(e.message || "Worker failed");
    active.onmessage = ({ data }) => {
      if (data.started) {
        startedAt = now();
        if (stop) {
          clearTimeout(timer);
          timer = window.setTimeout(
            () =>
              stop === "manual" ? element("cancel").click() : abort("Watchdog"),
            20,
          );
        }
        return;
      }
      if (data.error) {
        if (request.op === "init") discard();
        finish();
        status.textContent = data.error;
        reject(Object.assign(new Error(data.error), { code: data.code }));
        return;
      }
      ready = true;
      render(request, data.value);
      finish();
      const ms = now() - start;
      status.textContent = request.op + " complete · " + ms.toFixed(1) + " ms";
      resolve({ value: data.value, ms });
    };
    active.postMessage(request);
  });
}
function submit(request: Request) {
  run(request).catch((error) => {
    if (ready) status.textContent = error.message;
  });
}
function initialize() {
  submit({ op: "init", scale: size.value as Scale });
}
element("init").onclick = element("reset").onclick = initialize;
element("cancel").onclick = () => cancel?.();
element("execute").onclick = () => submit({ op: "query", sql: editor.value });
element("compare").onclick = () =>
  submit({ op: "compare", key: example.value as Case });
size.onchange = () => {
  discard();
  controls();
  output.textContent = "";
  status.textContent = "Initialize the selected scale";
};
controls();
// The local verification driver uses the same request, render, termination and reset paths.
Object.assign(window, { lab: { run, heartbeat } });
