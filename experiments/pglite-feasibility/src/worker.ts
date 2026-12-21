import { PGlite } from "@electric-sql/pglite";
import wasm from "../node_modules/@electric-sql/pglite/dist/pglite.wasm?url";
import init from "../node_modules/@electric-sql/pglite/dist/initdb.wasm?url";
import data from "../node_modules/@electric-sql/pglite/dist/pglite.data?url";
import { prepare, fingerprints, loadProbe, type Scale } from "./dataset.ts";
import { compare, clone, type Case } from "./bench.ts";
import { analyze } from "./plan.ts";
import { parser } from "./policy.ts";

export type Request =
  | { op: "init"; scale: Scale }
  | { op: "query"; sql: string; plain?: boolean }
  | { op: "compare"; key: Case }
  | { op: "hash" | "loads" | "timeout" | "work" };

const now = () => performance.now();
let db: PGlite;
let scale: Scale;
let open: (data: Blob) => Promise<PGlite>;

// Positive deltas only. Cap iterations even if a browser masks the clock.
function clockStep() {
  let last = now(),
    minimum = Infinity;
  for (let i = 0; i < 100000; i++) {
    const t = now();
    if (t > last) minimum = Math.min(t - last, minimum);
    last = t;
  }
  return Number.isFinite(minimum) ? minimum : null;
}

async function initialize(size: Scale) {
  const start = now();
  const [pgliteWasmModule, initdbWasmModule, fsBundle] = await Promise.all([
    WebAssembly.compileStreaming(fetch(wasm)),
    WebAssembly.compileStreaming(fetch(init)),
    fetch(data).then((r) => r.blob()),
    parser.ready,
  ]);
  const assets = now();
  const options = { pgliteWasmModule, initdbWasmModule, fsBundle };
  open = (loadDataDir) => PGlite.create({ ...options, loadDataDir });
  db = await PGlite.create(options);
  const engine = now();
  scale = size;
  const manifest = await prepare(db, scale);
  const version = (await db.query<{ version: string }>("SELECT version()"))
    .rows[0].version;
  const ready = now();
  return {
    scale,
    manifest,
    version,
    clockStepMs: clockStep(),
    assetMs: assets - start,
    engineMs: engine - assets,
    preparationMs: ready - engine,
    readyMs: ready - assets,
    parserHeapBytes: await parser.getHeapSize(),
    resources: performance.getEntriesByType("resource").map((r) => r.toJSON()),
  };
}

async function execute(m: Request) {
  if (m.op === "init") return initialize(m.scale);
  if (!db) throw new Error("Initialize first");
  switch (m.op) {
    case "query":
      return analyze(db, m.sql, scale, m.plain);
    case "compare":
      return compare(db, open, scale, m.key);
    case "hash":
      return fingerprints(db);
    case "loads": {
      if (scale !== "small") throw new Error("Use small fixture");
      const fixture = await loadProbe(db);
      const { copy, snapshot } = await clone(db, open, scale);
      await copy.close();
      return { fixture, snapshot };
    }
    case "timeout": {
      const start = now();
      try {
        return await db.transaction(async (tx) => {
          await tx.exec("SET LOCAL statement_timeout='1ms'");
          const setting = (await tx.query("SHOW statement_timeout")).rows[0];
          const t = now();
          const result = (
            await tx.query(
              "SELECT sum(i)::text FROM generate_series(1,250000) i",
            )
          ).rows[0];
          return { setting, result, ms: now() - t };
        });
      } catch (e) {
        return {
          error: String(e),
          code: (e as { code?: string }).code,
          ms: now() - start,
        };
      }
    }
    case "work":
      self.postMessage({ started: true });
      return (
        await db.query("SELECT sum(i)::text FROM generate_series(1,1500000) i")
      ).rows;
  }
}

self.onmessage = async ({ data }: MessageEvent<Request>) => {
  try {
    self.postMessage({ value: await execute(data) });
  } catch (e) {
    self.postMessage({ error: String(e), code: (e as { code?: string }).code });
  }
};
