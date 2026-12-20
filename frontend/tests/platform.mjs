// Serial real Chrome checks. Only delete records created by this invocation.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const mode = process.argv[2] ?? "local";
assert(["local", "hosted", "disabled"].includes(mode));
const hosted = mode !== "local";
const base = hosted ? "https://127.0.0.1:8443" : "http://127.0.0.1:4173";
const sql = "SELECT id, amount, created_on FROM orders WHERE customer_id = 814";
const dir = await mkdtemp(join(tmpdir(), "querylens-" + mode + "-"));
console.log("Evidence", dir);
const browser = await chromium.launch({ channel: "chrome", headless: true });
const errors = [];
const starts = [];
const records = [];
try {
  async function open() {
    const context = await browser.newContext({
      ignoreHTTPSErrors: hosted,
      viewport: { width: 1440, height: 940 },
    });
    const p = await context.newPage();
    p.setDefaultTimeout(10000);
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (msg) => {
      if (
        msg.type() === "error" &&
        msg.text().includes("Content Security Policy")
      )
        errors.push(msg.text().slice(0, 120));
    });
    p.on("request", (r) => {
      if (r.url().includes("/api/") && !r.url().startsWith(base + "/api/"))
        errors.push("Cross-origin API call");
      if (r.url() === base + "/api/v1/experiments" && r.method() === "POST")
        starts.push(r.url());
    });
    return p;
  }
  const page = await open(),
    other = hosted ? await open() : null;
  const button = (name) => page.getByRole("button", { name, exact: true });
  const click = (name) => button(name).click();
  const visible = (text) =>
    page
      .getByText(text, { exact: typeof text === "string" })
      .first()
      .waitFor();
  const visit = (path) => page.goto(base + path);
  async function check(label) {
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 940 });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(180);
      const diff = await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      );
      assert(diff <= 1, label + " " + width + " overflow " + diff);
      await page.screenshot({ path: join(dir, label + width + ".png") });
    }
    console.log(label, "desktop and mobile OK");
    await page.setViewportSize({ width: 1440, height: 940 });
  }
  const headers = { "X-QueryLens": "1", Origin: base };
  const url = (path) => base + "/api/v1/" + path;
  const client = page.context().request;
  const second = other?.context().request;
  async function save(kind, expected, label = kind) {
    await click("Save " + kind);
    await visible("Open record");
    await page.getByRole("link", { name: "Open record" }).click();
    await page.getByRole("link", { name: "View report" }).waitFor();
    const id = page.url().split("/").pop();
    assert.equal(id, expected.analysis_id ?? expected.experiment_id);
    records.push(id);
    await page.reload();
    await page.getByRole("link", { name: "View report" }).waitFor();
    await page.getByRole("link", { name: "View report" }).click();
    await button("Export JSON").waitFor();
    const downloaded = page.waitForEvent("download");
    await click("Export JSON");
    const file = await downloaded;
    assert.match(file.suggestedFilename(), /^querylens-ql-[0-9a-f-]+\.json$/);
    const path = join(dir, label + ".json");
    await file.saveAs(path);
    const report = JSON.parse(await readFile(path, "utf8"));
    assert.equal(report.format_version, 1);
    assert.deepEqual(report.record.evidence, expected);
    assert.equal(report.record.sql, expected.provenance.sql);
    await check(label + "-report");
    await page.pdf({ format: "A4", path: join(dir, label + ".pdf") });
    console.log(label, "JSON matches evidence, printed A4");
  }
  if (other) {
    await other.goto(base + "/history");
    await other.getByText("No saved results yet").waitFor();
  }
  await visit("/overview");
  await visible("415,025");
  await visible(hosted ? "Hosted lab" : "Local lab");
  await check("overview");
  await visit("/schema");
  await visible("shop.orders");
  await check("schema");
  await visit("/workbench");
  await visible("Plan estimated");
  await page
    .locator(".monaco-editor .view-lines")
    .first()
    .click({ position: { x: 65, y: 12 } });
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(sql);
  await visible("Ready to validate");
  await click("Validate");
  await visible("SQL validated");
  const response = page.waitForResponse((r) => r.url() === url("analyses"));
  await click("Run actual");
  await visible("Analysis complete");
  const actual = await (await response).json();
  assert.equal(actual.provenance.sql, sql);
  assert(actual.normalized.execution_ms >= 0);
  assert.equal(actual.recommendations[0].rule, "SCAN01");
  console.log(
    "Live",
    actual.provenance.postgres_version,
    actual.normalized.root["Actual Rows"],
    "rows",
    actual.normalized.execution_ms,
    "ms",
  );
  await check("workbench");
  await page.getByRole("button", { name: /Recommendations/ }).click();
  await visible("Untested candidate");
  await page.locator(".findings summary").click();
  assert.deepEqual(
    JSON.parse(await page.locator(".findings pre").innerText()),
    actual.recommendations[0].evidence,
  );
  if (mode === "disabled") {
    assert.equal(await button("Review in Optimization Lab").count(), 0);
    assert.equal(await button("Review optimization candidates →").count(), 0);
  }
  assert(
    !(await page.evaluate(() =>
      JSON.stringify(localStorage).includes("customer_id"),
    )),
  );
  if (second) {
    assert.equal(
      (
        await second.get(url("analyses/" + actual.analysis_id), { headers })
      ).status(),
      404,
    );
    assert.equal((await second.get(url("history"), { headers })).status(), 404);
  }
  await save("analysis", actual);
  if (other) {
    await other.reload();
    await other.getByText("No saved results yet").waitFor();
    await other.goto(base + "/history/" + actual.analysis_id);
    await other.getByText(/copy has been deleted/).waitFor();
    console.log("Independent visitor denied live analysis and saved copy");
  }
  await visit("/workbench");
  await visible("Plan estimated");
  if (mode === "disabled") {
    await visible(/temporarily unavailable/);
    await page.getByRole("link", { name: /Recorded examples/ }).click();
    await visible("Recorded benchmarks");
    assert(page.url().endsWith("/lab#recorded"));
    const refreshed = page.waitForResponse((r) => r.url() === url("analyses"));
    await page.goBack();
    await visible("Plan estimated");
    const plan = await (await refreshed).json();
    assert.equal(plan.mode, "estimated");
    await save("analysis", plan, "estimate");
    await visit("/lab");
    await visible("Recorded benchmarks");
    assert.equal(await button("Start experiment").count(), 0);
    assert.equal(
      (
        await client.post(url("experiments"), {
          headers,
          data: { candidate_id: "1".repeat(64) },
        })
      ).status(),
      403,
    );
    await page.getByLabel("Recorded example").selectOption("3");
    await visible("rejected");
    await check("archive");
    await page.getByLabel("Recorded example").selectOption("4");
    await visible(/Recorded improvement/);
    await page.locator(".plans .react-flow__node:visible").first().waitFor();
    assert.equal(starts.length, 0);
  } else {
    await page.getByLabel("SQL example").selectOption("Selective scan");
    await click("Run actual");
    await visible("Analysis complete");
    const proposal = page.waitForResponse(
      (r) => r.url() === url("optimization/candidates"),
    );
    await click("Review optimization candidates →");
    const c = (await (await proposal).json()).candidates[0];
    if (second)
      assert.equal(
        (
          await second.post(url("experiments"), {
            headers,
            data: { candidate_id: c.candidate_id },
          })
        ).status(),
        409,
      );
    const start = page.waitForResponse((r) => r.url() === url("experiments"));
    await click("Start experiment");
    const job = await (await start).json();
    await button("Cancel experiment").waitFor();
    const route = url("experiments/" + job.experiment_id);
    assert.equal(
      await page.evaluate(() => sessionStorage.getItem("querylens.monitor.v1")),
      job.experiment_id,
    );
    if (second) {
      assert.equal((await second.get(route, { headers })).status(), 404);
      assert.equal(
        (await second.post(route + "/cancel", { headers, data: {} })).status(),
        404,
      );
      console.log("Second visitor denied candidate, job and cancellation");
    }
    const recovered = page.waitForResponse((r) => r.url() === route);
    await page.reload();
    await visible(/Recovered experiment/);
    console.log("Recovery status", (await (await recovered).json()).status);
    await page
      .getByText(/completed · 40 \/ 40/)
      .first()
      .waitFor({ timeout: 60000 });
    await page.reload();
    await visible(/Recovered experiment/);
    await visible(/Cleanup verified/);
    assert.equal(starts.length, 1);
    const result = await (await client.get(route, { headers })).json();
    assert.equal(result.results.pairs.length, 20);
    assert(
      result.results.cleanup_verified &&
        result.results.baseline_intact &&
        result.results.candidate_data_intact,
    );
    console.log(
      "Experiment",
      result.status,
      result.results.outcome,
      result.results.equivalence.status,
      "20 pairs, cleanup verified",
    );
    await check("lab");
    await save("experiment", result);
  }
  await visit("/reports");
  await page.locator("article.record").first().waitFor();
  await check("reports");
  await visit("/history");
  await page.getByLabel("Search saved results").fill("created_on");
  await page.getByLabel("Result type").selectOption("analysis");
  await page.getByLabel("Outcome").selectOption("actual");
  await page.getByText(sql, { exact: true }).first().waitFor();
  await check("history");
  if (!hosted) {
    await page.getByLabel("Search saved results").fill(records[1]);
    await page.getByLabel("Outcome").selectOption("");
    await page.getByLabel("Result type").selectOption("experiment");
    await page.locator('a[href="/history/' + records[1] + '"]').click();
    await visible(/Cleanup verified/);
    await page.getByText(/Measured trials and buffers/).click();
    assert.equal(await page.locator("details tbody tr").count(), 40);
  }
  for (const id of records) {
    await visit("/history");
    const row = page
      .locator("article.record")
      .filter({ has: page.locator('a[href="/history/' + id + '"]') });
    await row.getByRole("button", { name: "Delete record" }).click();
    await click("Keep");
    await row.getByRole("button", { name: "Delete record" }).click();
    // Opening confirmation already hides the link used to locate the row.
    // Wait for the mutation to finish before checking the refreshed list.
    await click("Confirm delete");
    await button("Confirm delete").waitFor({ state: "detached" });
    await row.waitFor({ state: "detached" });
    await page
      .getByText(/No saved results yet|of \d+$/)
      .first()
      .waitFor();
    if (!hosted)
      assert.equal(
        (await client.get(url("history/" + id), { headers })).status(),
        404,
      );
  }
  if (hosted) {
    await page.reload();
    await visible("No saved results yet");
    await visit("/reports");
    await visible("No saved results yet");
  }
  assert.deepEqual(errors, []);
  console.log(mode, "browser checks passed");
} finally {
  await browser.close();
}
