import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright-core";
import { preview } from "vite";
import { gzipSync } from "node:zlib";
import {
  readFileSync,
  writeFileSync,
  readdirSync,
  existsSync,
  mkdirSync,
} from "node:fs";
import { execFileSync, execFile } from "node:child_process";
import { cpus, arch, platform, totalmem } from "node:os";
import { promisify } from "node:util";
import { examples, errors } from "./queries.mjs";
import { stats } from "../src/bench.ts";

const directory = process.env.OUT || "results/local";
mkdirSync(directory, { recursive: true });
const save = (name, data) =>
  writeFileSync(
    directory + "/" + name + ".json",
    JSON.stringify(data, null, 2) + "\n",
  );
const compress = (name, data) =>
  writeFileSync(
    directory + "/" + name + ".json.gz",
    gzipSync(JSON.stringify(data), { level: 9 }),
  );
const json = (path) => JSON.parse(readFileSync(path, "utf8"));
const build = readdirSync("dist", { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile())
  .map((f) => {
    const file = f.parentPath + "/" + f.name;
    const bytes = readFileSync(file);
    return {
      file: file.slice(5),
      bytes: bytes.length,
      gzip: gzipSync(bytes, { level: 9 }).length,
    };
  });
const host = "127.0.0.1",
  port = 4173,
  origin = "http://" + host + ":" + port;
const config = {
  at: new Date().toISOString(),
  os: platform(),
  architecture: arch(),
  cpu: cpus()[0].model,
  ramBytes: totalmem(),
  macOS:
    platform() === "darwin"
      ? execFileSync("sw_vers", ["-productVersion"], {
          encoding: "utf8",
        }).trim()
      : null,
  node: process.version,
  dependencies: json("package.json").dependencies,
  tools: json("package.json").devDependencies,
  firefox: existsSync(firefox.executablePath()),
  webkit: existsSync(webkit.executablePath()),
  build,
  bytes: build.reduce((s, a) => s + a.bytes, 0),
  gzip: build.reduce((s, a) => s + a.gzip, 0),
};
save("environment", config);
const run = (page, request) => page.evaluate((q) => window.lab.run(q), request);
const query = (sql, plain = false) => ({ op: "query", sql, plain });
const probe = query(examples.lookup);
const manifest = json("../results/standard.json")[0].tables;

async function monitor(browser, record) {
  const cdp = await browser.newBrowserCDPSession();
  const start = performance.now();
  let busy = false,
    phase = "before";
  record.rss = [];
  async function sample() {
    if (busy) return;
    busy = true;
    try {
      const { processInfo } = await cdp.send("SystemInfo.getProcessInfo");
      const ids = processInfo.map((p) => p.id).filter((v) => v > 0);
      const { stdout } = await promisify(execFile)("ps", [
        "-p",
        ids.join(","),
        "-o",
        "pid=,rss=",
      ]);
      const samples = stdout
        .trim()
        .split("\n")
        .map((s) => s.trim().split(/\s+/).map(Number));
      const kib = samples.reduce((sum, [, value]) => sum + value, 0);
      record.rss.push({
        phase,
        ms: Math.round(performance.now() - start),
        kib,
        processes: samples.length,
      });
      if (kib > 3 * 1024 * 1024) {
        record.safetyStop = true;
        await browser.close();
      }
    } catch (error) {
      record.memoryError = String(error);
    } finally {
      busy = false;
    }
  }
  await sample();
  const timer = setInterval(sample, 250);
  return {
    set(value) {
      phase = value;
    },
    async stop() {
      clearInterval(timer);
      while (busy) await new Promise((r) => setTimeout(r, 10));
      await sample();
    },
  };
}

async function checkScale(scale, mobile = false) {
  const name = mobile ? "narrow" : scale;
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const viewport = mobile
    ? { width: 390, height: 844 }
    : { width: 1440, height: 900 };
  const record = {
    scale,
    viewport,
    chrome: browser.version(),
    requests: [],
    responses: [],
    errors: [],
    rejected: [],
    examples: {},
  };
  const memory = await monitor(browser, record);
  try {
    const context = await browser.newContext({
      viewport,
      serviceWorkers: "block",
      isMobile: mobile,
      hasTouch: mobile,
    });
    // Playwright routing disables HTTP caching. All resets pay for local asset requests.
    await context.route("**/*", (route) => {
      const url = new URL(route.request().url());
      record.requests.push(url.origin === origin ? url.pathname : url.origin);
      if (
        url.origin === origin &&
        (url.pathname === "/" ||
          build.some((f) => "/" + f.file === url.pathname))
      )
        return route.continue();
      record.rejected.push(url.origin + url.pathname);
      return route.abort();
    });
    context.on("response", (r) => {
      const h = r.headers();
      record.responses.push({
        path: new URL(r.url()).pathname,
        status: r.status(),
        mime: h["content-type"],
        encoding: h["content-encoding"] ?? "identity",
        coop: h["cross-origin-opener-policy"] ?? null,
        coep: h["cross-origin-embedder-policy"] ?? null,
      });
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.on("pageerror", (e) => record.errors.push(e.message));
    page.on("crash", () => record.errors.push("page crashed"));
    page.on("console", (msg) => {
      if (msg.type() === "error") record.errors.push(msg.text().slice(0, 250));
    });
    memory.set("init");
    await page.goto(origin);
    const first = await page.evaluate(async (scale) => {
      const start = performance.now();
      const init = await window.lab.run({ op: "init", scale });
      const ready = performance.now();
      const query = await window.lab.run({
        op: "query",
        sql: "SELECT id,price FROM products WHERE id=42",
      });
      const firstQuery = performance.now();
      const nav = performance.getEntriesByType("navigation")[0];
      const entries = [
        nav,
        ...performance.getEntriesByType("resource"),
        ...init.value.resources,
      ];
      return {
        start,
        load: nav.loadEventEnd,
        ready,
        firstQuery,
        firstMs: query.ms,
        firstRows: query.value.rows,
        initMs: init.ms,
        init: init.value,
        isolated: crossOriginIsolated,
        heap: performance.memory?.usedJSHeapSize ?? null,
        assets: entries.map((e) => ({
          path: new URL(e.name).pathname,
          ms: e.duration,
          transfer: e.transferSize,
          encoded: e.encodedBodySize,
          decoded: e.decodedBodySize,
        })),
        heartbeat: window.lab.heartbeat(),
      };
    }, scale);
    record.first = first;
    delete first.init.resources;
    console.log(
      name,
      "ready",
      Math.round(first.init.readyMs),
      "ms",
      first.init.manifest.rows,
      "rows",
    );
    assert.equal(first.firstRows[0][0], 42);
    memory.set("queries");
    record.hashes = (await run(page, { op: "hash" })).value;
    if (scale === "standard")
      for (const [key, value] of Object.entries(manifest))
        assert.equal(record.hashes[key], value.sha256);
    if (mobile) {
      await page.locator("#sql").fill(examples.pointJoin);
      await page.locator("#execute").click();
      await page.waitForFunction(() =>
        document
          .querySelector("#status")
          .textContent.includes("query complete"),
      );
      record.ui = await page.evaluate(() => ({
        width: innerWidth,
        scroll: document.documentElement.scrollWidth,
        result: JSON.parse(document.querySelector("#output").textContent),
      }));
      assert.equal(record.ui.width, record.ui.scroll);
      assert.equal(record.ui.result.rows[0][0], 12);
    }
    const plans = {};
    for (const [key, sql] of Object.entries(
      mobile ? { multi: examples.multi } : examples,
    )) {
      const trials = [];
      for (let i = 0; i < 5; i++) {
        const { value, ms } = await run(page, query(sql));
        const { estimated, actual, rows } = value;
        const root = actual.normalized.root;
        assert.equal(rows.length, Math.min(100, root["Actual Rows"]));
        assert.equal(estimated.normalized.execution_ms, null);
        assert.equal(typeof root["Shared Hit Blocks"], "number");
        assert.equal(typeof root["Actual Total Time"], "number");
        trials.push({
          ms,
          execution: actual.normalized.execution_ms,
          planning: actual.normalized.planning_ms,
          rows: root["Actual Rows"],
        });
        if (!i)
          plans[key] = { sql, estimated, actual, preview: rows.slice(0, 3) };
      }
      record.examples[key] = {
        sql,
        trials,
        stats: stats(trials.map((t) => t.ms)),
        operations: plans[key].actual.operations,
      };
    }
    compress(name + "-plans", plans);
    record.series = await page.evaluate(() => window.lab.heartbeat());
    if (!mobile) {
      assert.equal(record.examples.empty.trials[0].rows, 0);
      assert.equal(record.examples.lines.trials[0].rows, 7);
      assert.equal(record.examples.multi.trials[0].rows, 25);
    }
    if (scale === "small") record.methods = await run(page, { op: "loads" });
    if (scale === "representative" && !mobile) {
      record.plain = (
        await run(page, query(examples.multi, true))
      ).value.unbufferedOption;
      assert.equal(record.plain.Plan["Actual Rows"], 25);
      record.invalid = {};
      for (const [key, sql] of Object.entries(errors)) {
        const error = await page.evaluate(async (sql) => {
          try {
            await window.lab.run({ op: "query", sql });
          } catch (e) {
            return { error: e.message, code: e.code };
          }
        }, sql);
        assert(error?.error, key + " unexpectedly admitted");
        const result = await run(page, probe);
        assert.equal(result.value.rows[0][0], 42);
        record.invalid[key] = { ...error, probeMs: result.ms };
      }
      record.rapid = await page.evaluate(
        async (q) =>
          Promise.all(
            Array.from({ length: 8 }, () =>
              window.lab.run(q).then(
                (r) => r.ms,
                (e) => e.message,
              ),
            ),
          ),
        probe,
      );
      assert.equal(record.rapid.filter((x) => x === "Busy").length, 7);
      record.timeout = await run(page, { op: "timeout" });
      record.afterTimeout = (await run(page, probe)).value.rows;
      memory.set("comparisons");
      await context.setOffline(true);
      record.offlineQuery = (
        await run(page, query(examples.selective))
      ).value.rows;
      record.comparisons = {};
      for (const key of ["A", "B", "C", "mismatch"]) {
        const result = await run(page, { op: "compare", key });
        const value = result.value;
        compress("case-" + key, result);
        assert(value.cleanupVerified);
        assert.equal(value.equal, key !== "mismatch");
        assert.equal(
          value.measured?.length,
          key === "mismatch" ? undefined : 20,
        );
        if (key === "A")
          assert(
            value.candidate.actual.Plan["Node Type"].includes("Index") ||
              value.candidate.actual.Plan["Node Type"].includes("Bitmap"),
          );
        record.comparisons[key] = {
          ms: result.ms,
          summary: value.summary,
          equal: value.equal,
          rows: [
            value.baseline.data.rows.length,
            value.candidate.data.rows.length,
          ],
          index: value.index,
          snapshot: value.snapshot,
          cleanup: value.cleanupVerified,
        };
        console.log(key, value.outcome, value.summary?.threshold);
      }
      await context.setOffline(false);
      memory.set("recovery");
      record.recovery = [];
      for (const mode of ["manual", "watchdog"]) {
        const result = await page.evaluate(
          async ({ mode, scale, probe }) => {
            try {
              await window.lab.run({ op: "work" }, mode);
            } catch (e) {
              const init = await window.lab.run({ op: "init", scale });
              const query = await window.lab.run(probe);
              return {
                mode,
                error: e.message,
                activeMs: e.stoppedAt - e.startedAt,
                ms: performance.now() - e.stoppedAt,
                initMs: init.ms,
                probeMs: query.ms,
                rows: query.value.rows,
              };
            }
          },
          { mode, scale, probe },
        );
        assert.equal(
          result?.error,
          mode === "manual" ? "Cancelled" : "Watchdog",
        );
        assert.equal(result.rows[0][0], 42);
        record.recovery.push(result);
      }
    }
    if (mobile) {
      await page.locator("#reset").click();
      await page.waitForFunction(() =>
        document.querySelector("#status").textContent.includes("init complete"),
      );
      record.ui.reset = await page.locator("#status").innerText();
    }
    memory.set("reset");
    record.reset = await page.evaluate(
      async ({ scale, probe }) => {
        const start = performance.now();
        const init = await window.lab.run({ op: "init", scale });
        const q = await window.lab.run(probe);
        return {
          ms: performance.now() - start,
          initMs: init.ms,
          readyMs: init.value.readyMs,
          rows: q.value.rows,
          heap: performance.memory?.usedJSHeapSize ?? null,
        };
      },
      { scale, probe },
    );
    assert.equal(record.reset.rows[0][0], 42);
    record.reset.hashes = (await run(page, { op: "hash" })).value;
    assert.deepEqual(record.reset.hashes, record.hashes);
    record.heartbeat = await page.evaluate(() => window.lab.heartbeat());
    assert.deepEqual(record.rejected, []);
    assert.deepEqual(record.errors, []);
    assert(
      record.responses.every(
        (r) =>
          r.status === 200 &&
          (!r.path.endsWith(".wasm") || r.mime === "application/wasm"),
      ),
    );
    record.completed = true;
  } catch (e) {
    record.failure = String(e);
    console.error(name, e);
    process.exitCode = 1;
  } finally {
    await memory.stop();
    await browser.close();
    save(name, record);
  }
  return record;
}

const server = await preview({ preview: { host, port, strictPort: true } });
try {
  for (const scale of ["small", "representative", "standard", "narrow"]) {
    const r = await checkScale(
      scale === "narrow" ? "representative" : scale,
      scale === "narrow",
    );
    if (r.safetyStop || !r.completed) break;
  }
} finally {
  await server.close();
}
