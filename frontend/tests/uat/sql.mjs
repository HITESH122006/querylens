import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import queries from "./queries.json" with { type: "json" };

export async function sql({
  page,
  dir,
  button,
  click,
  see,
  visit,
  shot,
  metric,
  snapshot,
  example,
  edit,
  run,
  paths,
}) {
  // Walk PostgreSQL Plans directly, without importing the application normalizer.
  async function inspect(data, independent) {
    const raw = data.raw,
      entries = paths(raw.Plan);
    const summary = page.locator(".results .summary");
    await see(
      entries.length + " " + (entries.length === 1 ? "node" : "nodes"),
      summary,
    );
    assert.deepEqual(await summary.locator("b").allTextContents(), [
      metric(raw.Plan["Total Cost"]),
      metric(raw["Planning Time"], " ms"),
      metric(raw["Execution Time"], " ms"),
    ]);
    if (independent) {
      const shape = (plan) =>
        paths(plan.Plan).map(([id, n]) => [
          id,
          ...[
            "Node Type",
            "Join Type",
            "Relation Name",
            "Index Name",
            "Plan Rows",
            "Startup Cost",
            "Total Cost",
          ].map((k) => n[k]),
        ]);
      assert.deepEqual(shape(raw), shape(independent));
      assert.equal(raw.Plan["Actual Rows"], independent.Plan["Actual Rows"]);
    }
    const graph = page.locator(".results .react-flow");
    await graph
      .locator(".react-flow__node")
      .nth(entries.length - 1)
      .waitFor();
    if (entries.length > 1)
      await graph
        .locator(".react-flow__edge")
        .nth(entries.length - 2)
        .waitFor({ state: "attached" });
    assert.equal(
      await graph.locator(".react-flow__node").count(),
      entries.length,
    );
    assert.equal(
      await graph.locator(".react-flow__edge").count(),
      entries.length - 1,
    );
    for (const [id, n] of entries) {
      const card = graph.locator('.react-flow__node[data-id="' + id + '"]');
      await card.locator("strong").waitFor();
      assert.equal(await card.locator("strong").innerText(), n["Node Type"]);
      if (id !== "0") {
        const edge = graph.locator('.react-flow__edge[data-id="' + id + '"]');
        const parent = id.slice(0, id.lastIndexOf("."));
        assert(
          await edge
            .locator("path.react-flow__edge-path")
            .evaluate((p) => p.getTotalLength() > 0),
        );
        assert.equal(
          await edge.getAttribute("aria-label"),
          "Edge from " + parent + " to " + id,
        );
      }
      await card.click();
      const panel = page.locator(".inspector");
      await see(n["Node Type"], panel.locator("h3"));
      const value = (k) => metric(n[k]);
      const time = (k) => metric(n[k], " ms");
      assert.deepEqual((await panel.locator("dd").allInnerTexts()).slice(-11), [
        value("Startup Cost"),
        value("Total Cost"),
        value("Plan Rows"),
        value("Actual Rows"),
        value("Actual Loops"),
        time("Actual Startup Time"),
        time("Actual Total Time"),
        value("Rows Removed by Filter"),
        value("Rows Removed by Join Filter"),
        value("Shared Hit Blocks") + " / " + value("Shared Read Blocks"),
        value("Temp Read Blocks") + " / " + value("Temp Written Blocks"),
      ]);
    }
    await click("Table view");
    const rows = page
      .getByRole("table", { name: "Plan operations" })
      .locator("tbody tr");
    for (const [i, [id, n]] of entries.entries()) {
      assert.deepEqual(await rows.nth(i).locator("td").allInnerTexts(), [
        id,
        n["Node Type"],
        n["Relation Name"] ?? "—",
        metric(n["Plan Rows"]),
        metric(n["Actual Rows"]),
        metric(n["Total Cost"]),
      ]);
    }
    await rows.first().locator("button").click();
    await click("Graph view");
    await click("Raw JSON");
    assert.deepEqual(
      JSON.parse(await page.locator(".json pre").textContent()),
      raw,
    );
  }
  async function findings(data) {
    await page.getByRole("button", { name: /Recommendations/ }).click();
    const list = page.locator(".findings article");
    const rules = data.recommendations;
    assert.equal(await list.count(), rules.length);
    if (!rules.length) await see("No rules matched this plan.");
    for (const [i, f] of rules.entries()) {
      const item = list.nth(i);
      const n = new Map(paths(data.raw.Plan)).get(f.node);
      assert.equal(f.status, "unverified");
      for (const field of [
        f.rule,
        "Untested candidate",
        f.explanation,
        f.action,
        f.limitations,
        f.preconditions,
        f.tradeoff ?? "—",
      ])
        assert((await item.innerText()).includes(field), field);
      await item.locator("summary").click();
      assert.deepEqual(
        JSON.parse(await item.locator("pre").innerText()),
        f.evidence,
      );
      for (const [k, v] of Object.entries(f.evidence))
        if (k !== "index_keys") assert.deepEqual(v, n[k] ?? null);
      const rows = n["Actual Rows"],
        total = rows + n["Rows Removed by Filter"];
      if (f.rule === "SCAN01") assert(total >= 1000 && rows <= total * 0.05);
      if (f.rule === "BROAD01") assert(rows >= total * 0.5);
      if (f.rule === "DUP01") assert(f.evidence.index_keys.length);
      if (f.rule === "CARD01")
        assert(
          Math.max(n["Plan Rows"], rows) >=
            10 * Math.max(1, Math.min(n["Plan Rows"], rows)),
        );
      await item.getByText("Inspect node").click();
      await see(n["Node Type"], page.locator(".inspector h3"));
      await page.getByRole("button", { name: /Recommendations/ }).click();
    }
  }
  const direct = await snapshot("plans");
  await visit("workbench");
  await see("Plan estimated");
  const dataset = page.getByLabel("Dataset", { exact: true });
  assert.equal(await dataset.inputValue(), "standard");
  assert.equal(await dataset.locator("option").count(), 1);
  await dataset.selectOption("standard");
  const height = async () =>
    (await page.locator(".monaco-editor").first().boundingBox()).height;
  await page.locator(".monaco-editor").first().waitFor();
  const normal = await height();
  await click("Expand editor");
  await page.waitForTimeout(180);
  assert((await height()) > normal);
  await click("Collapse editor");
  const built = await page
    .getByLabel("SQL example")
    .locator("option:enabled")
    .allTextContents();
  assert.equal(built.length, 8);
  const observed = [];
  for (const [i, name] of [...built, ...queries].entries()) {
    const custom = i >= built.length;
    if (custom) await edit(name);
    else await example(name);
    assert.equal((await run("Validate")).semantic, "passed");
    await see("SQL validated");
    const estimate = await run("Estimate");
    await see("Plan estimated");
    assert.equal(estimate.normalized.execution_ms, null);
    if (!i) await inspect(estimate);
    const actual = await run();
    await see("Analysis complete");
    assert.equal(actual.mode, "actual");
    assert.equal(actual.source, "PostgreSQL");
    assert.equal(actual.provenance.sql, estimate.provenance.sql);
    assert(actual.raw["Execution Time"] >= 0);
    if (custom) assert.equal(actual.provenance.sql, name);
    await inspect(actual, custom ? direct[name] : null);
    await findings(actual);
    const rules = actual.recommendations.map((f) => f.rule);
    const expected = {
      "Selective scan": "SCAN01",
      "Existing index": "DUP01",
      "Broad filter": "BROAD01",
      "Correlated filters": "CARD01",
    };
    if (expected[name]) assert(rules.includes(expected[name]));
    if (["Ordered limit", "Sales by status", queries[0]].includes(name))
      assert.deepEqual(rules, []);
    const root = actual.raw.Plan;
    const row = [
      name,
      root["Actual Rows"],
      root["Node Type"],
      paths(root).length,
      rules.join("+"),
      actual.raw["Execution Time"],
    ];
    observed.push(row);
    console.log(...row);
  }
  await writeFile(join(dir, "queries.json"), JSON.stringify(observed));
  const repeated = await run();
  assert.equal(repeated.provenance.sql, queries.at(-1));
  await edit("");
  for (const b of ["Validate", "Estimate", "Run actual"])
    assert(await button(b).isDisabled());
  for (const [query, status = "unsupported", semantic = "not_checked"] of [
    ["SELECT id FROM orders WHERE", "invalid"],
    ["SELECT id FROM missing_table"],
    ["SELECT missing_column FROM orders", "invalid", "failed"],
    ["DELETE FROM orders"],
    ["SELECT id FROM orders; SELECT id FROM products"],
    ["SELECT id FROM orders LIMIT 5"],
    ["WITH x AS (SELECT id FROM orders) SELECT id FROM x"],
    ["SELECT id FROM orders FOR UPDATE"],
  ]) {
    await edit(query);
    const result = await run("Validate");
    assert.deepEqual([result.status, result.semantic], [status, semantic]);
    await see(
      new RegExp(
        "PostgreSQL check " + (semantic === "failed" ? "failed" : "skipped"),
      ),
    );
    console.log(query, status, semantic, result.findings[0].code);
  }
  await shot("invalid");
}
