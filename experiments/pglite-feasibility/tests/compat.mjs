import { build } from "vite";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { gunzipSync } from "node:zlib";
import { readFileSync, writeFileSync } from "node:fs";

const directory = process.env.OUT || "results/local";
const plans = JSON.parse(
  gunzipSync(readFileSync(directory + "/representative-plans.json.gz")),
);
const [bundle] = await build({
  configFile: false,
  logLevel: "error",
  define: { "process.env.NODE_ENV": '"production"' },
  build: {
    write: false,
    lib: { entry: "tests/view.ts", name: "view", formats: ["iife"] },
  },
});
const browser = await chromium.launch({ channel: "chrome" });
const result = {
  version: browser.version(),
  fixture: plans.multi.sql,
  errors: [],
};
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  page.setDefaultTimeout(5000);
  page.on("pageerror", (e) => result.errors.push(String(e)));
  await page.setContent(
    '<main id="root"></main><style>.canvas{height:510px;width:1200px}</style>',
  );
  for (const f of bundle.output) {
    if (f.type === "chunk") await page.addScriptTag({ content: f.code });
    else if (f.fileName.endsWith(".css"))
      await page.addStyleTag({ content: f.source });
  }
  for (const mode of ["estimated", "actual"]) {
    const analysis = plans.multi[mode];
    const expected = [];
    function visit(n, path) {
      expected.push({ n, path });
      n.Plans?.forEach((c, i) => visit(c, path + "." + i));
    }
    visit(analysis.raw.Plan, "0");
    await page.evaluate((value) => window.show(value), analysis);
    await page.waitForFunction(
      (count) =>
        document.querySelectorAll(".react-flow__node").length === count &&
        document.querySelectorAll(".react-flow__edge-path").length ===
          count - 1,
      expected.length,
    );
    const ids = await page
      .locator(".react-flow__node")
      .evaluateAll((nodes) => nodes.map((n) => n.dataset.id));
    assert.deepEqual(ids.sort(), expected.map((v) => v.path).sort());
    const edges = await page
      .locator(".react-flow__edge-path")
      .evaluateAll((edges) => edges.map((e) => e.getTotalLength()));
    assert(edges.every((n) => n > 0));
    await page.getByLabel("Table view").click();
    const inspected = [];
    for (const [i, { n, path }] of expected.entries()) {
      const row = page.locator("tbody tr").nth(i);
      assert.equal(await row.locator("td").first().innerText(), path);
      await row.locator("button").click();
      const inspector = page.locator(".inspector");
      assert.equal(
        (await inspector.locator("h3").innerText()).trim(),
        n["Node Type"],
      );
      const values = await inspector.locator("dd").allInnerTexts();
      const metric = (key, unit = "") =>
        n[key] == null
          ? "—"
          : n[key].toLocaleString("en-US", { maximumFractionDigits: 5 }) + unit;
      const expectedValues = [
        "Startup Cost",
        "Total Cost",
        "Plan Rows",
        "Actual Rows",
        "Actual Loops",
      ].map((k) => metric(k));
      expectedValues.push(
        metric("Actual Startup Time", " ms"),
        metric("Actual Total Time", " ms"),
        metric("Rows Removed by Filter"),
        metric("Rows Removed by Join Filter"),
        metric("Shared Hit Blocks") + " / " + metric("Shared Read Blocks"),
        metric("Temp Read Blocks") + " / " + metric("Temp Written Blocks"),
      );
      if (n["Relation Name"] || n["Index Name"])
        expectedValues.unshift(
          n["Relation Name"] ?? "—",
          n["Index Name"] ?? "—",
        );
      assert.deepEqual(values, expectedValues);
      inspected.push({ path, type: n["Node Type"], values });
    }
    result[mode] = { ids, edges, inspected };
    console.log(
      mode,
      ids.length,
      "nodes and inspectors,",
      edges.length,
      "edges",
    );
  }
  assert.deepEqual(result.errors, []);
  writeFileSync(
    directory + "/compatibility.json",
    JSON.stringify(result, null, 2) + "\n",
  );
} finally {
  await browser.close();
}
