import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import queries from "./queries.json" with { type: "json" };

export async function visual({
  page,
  context,
  base,
  dir,
  button,
  click,
  link,
  see,
  visit,
  shot,
  edit,
  run,
}) {
  async function matrix(label) {
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => window.scrollTo(0, 0));
    for (const [width, height] of [
      [1440, 900],
      [1280, 800],
      [1024, 768],
      [768, 1024],
      [390, 844],
      [360, 800],
    ]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(350);
      const issues = await page.evaluate(() => {
        const issues = [];
        const inBounds = (r, outer) =>
          r.x >= outer.x - 1 &&
          r.right <= outer.right + 1 &&
          r.y >= outer.y - 1 &&
          r.bottom <= outer.bottom + 1;
        if (document.documentElement.scrollWidth > innerWidth + 1)
          issues.push("page overflow");
        for (const el of document.querySelectorAll(
          ".canvas .react-flow__node",
        )) {
          const rect = el.getBoundingClientRect();
          if (
            rect.width &&
            !inBounds(rect, el.closest(".canvas").getBoundingClientRect())
          )
            issues.push(el.dataset.id + " outside canvas");
        }
        for (const el of document.querySelectorAll(
          "button,summary,h1,h2,h3,.actions,.tabs",
        )) {
          if (el.clientWidth && el.scrollWidth > el.clientWidth + 2)
            issues.push("clipped " + el.innerText.slice(0, 36));
        }
        for (const cell of document.querySelectorAll(".report td")) {
          if (!/^[0-9.,]+$/.test(cell.innerText)) continue;
          const range = document.createRange();
          range.selectNodeContents(cell);
          if (range.getClientRects().length > 1)
            issues.push("split number " + cell.innerText);
        }
        const editor = document.querySelector(".monaco-editor");
        if (
          editor &&
          Array.from(editor.querySelectorAll(".view-line")).some(
            (line) =>
              line.getBoundingClientRect().bottom >
              editor.getBoundingClientRect().bottom + 1,
          )
        )
          issues.push("default SQL clipped");
        return issues;
      });
      console.log(label, width, issues);
      const bounds = () =>
        page
          .locator(".content")
          .evaluate((el) => [el.offsetWidth, el.offsetHeight]);
      const settled = await bounds();
      await shot(label + width);
      assert.deepEqual(
        await bounds(),
        settled,
        label + " shifted during capture",
      );
      assert.deepEqual(issues, []);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
  }
  await visit("overview");
  await see("Execution limits");
  await matrix("overview");
  await visit("schema");
  await see("shop.orders");
  await click("ER diagram");
  await page.locator(".react-flow__node").nth(4).waitFor();
  await matrix("schema");
  await visit("lab");
  await see("Recorded benchmarks");
  const archive = page.getByLabel("Recorded example");
  for (const [index, match] of [
    /BROAD01|paid/,
    /EXTRACT/,
    /Incorrect test predicate/,
    /Recorded improvement/,
    /customer_id/,
  ].entries()) {
    await archive.selectOption(String((index + 1) % 5));
    await see(match);
    await see(/Archive only/);
  }
  const chart = page.getByLabel("Chart metric");
  const options = await chart.locator("option").allInnerTexts();
  assert.equal(options.length, 7);
  await page.locator(".recharts-bar-rectangle").first().hover();
  await see(/Baseline/, page.locator(".recharts-tooltip-wrapper"));
  await shot("tooltip");
  for (const option of options) {
    await chart.selectOption(option);
    assert.equal(await chart.inputValue(), option);
    await page.locator(".recharts-wrapper").waitFor();
  }
  await chart.selectOption("Pairs");
  await matrix("lab");
  await visit("workbench");
  await see("Plan estimated");
  await page.locator(".monaco-editor").first().waitFor();
  const result = await run();
  await see("Analysis complete");
  await matrix("workbench");
  await context.grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: base,
  });
  await click("Copy SQL");
  await button("SQL copied").waitFor();
  assert.equal(
    await page.evaluate(() => navigator.clipboard.readText()),
    result.provenance.sql,
  );
  await click("Raw JSON");
  await click("Copy JSON");
  await see("Copied");
  assert.deepEqual(
    JSON.parse(await page.evaluate(() => navigator.clipboard.readText())),
    result.raw,
  );
  await click("Execution plan");
  await page.setViewportSize({ width: 360, height: 800 });
  await edit(queries[13]);
  await run("Validate");
  await see("SQL validated");
  const estimate = await run("Estimate");
  await see("Plan estimated");
  const id = estimate.analysis_id;
  const history = base + "/api/v1/history";
  const before = await (await context.request.get(history)).json();
  assert(!before.some((r) => r.record_id === id));
  const path = "/history/" + id;
  await click("Save analysis");
  await see("Open record");
  try {
    await link("Open record");
    await see(/Saved analysis/);
    await page.reload();
    await see(/Saved analysis/);
    await click("Raw JSON");
    assert.deepEqual(
      JSON.parse(await page.locator(".json pre").textContent()),
      estimate.raw,
    );
    await link("View report");
    await button("Export JSON").waitFor();
    await matrix("reports");
    const download = page.waitForEvent("download");
    await click("Export JSON");
    const record = JSON.parse(
      await readFile(await (await download).path(), "utf8"),
    ).record;
    assert.deepEqual(record.evidence, estimate);
    await page.pdf({ format: "A4", path: join(dir, "estimate.pdf") });
    await page.evaluate(() =>
      addEventListener(
        "beforeprint",
        () => (document.body.dataset.printed = "yes"),
        { once: true },
      ),
    );
    await click("Print / Save as PDF");
    await page.waitForFunction(() => document.body.dataset.printed === "yes");
    await link("← All reports");
    await page.locator('a[href="/reports/' + id + '"]').click();
    await link("Inspect saved evidence →");
    await link("← All history");
    const filter = page.getByLabel("Search saved results");
    await filter.fill(id + "xyz");
    await see("No results match these filters.");
    await filter.fill(id);
    await page.getByLabel("Result type").selectOption("analysis");
    await page.getByLabel("Outcome").selectOption("estimated");
    await matrix("history");
    const row = page
      .locator("article.record")
      .filter({ has: page.locator('a[href="' + path + '"]') });
    await row.getByRole("button", { name: "Delete record" }).click();
    await click("Keep");
    await row.getByRole("button", { name: "Delete record" }).click();
    // Opening confirmation already hides the link used to locate the row.
    // Wait for the mutation to finish before checking the refreshed list.
    await click("Confirm delete");
    await button("Confirm delete").waitFor({ state: "detached" });
    await row.waitFor({ state: "detached" });
    if (!before.length) {
      await see("No saved results yet");
      await link("Analyze a query →");
      await see("Plan estimated");
      await visit("reports");
      await see("No saved results yet");
      await link("Open workbench →");
      await see("Plan estimated");
    }
    await visit(path.slice(1));
    await page.getByRole("alert").first().waitFor();
    assert.deepEqual(await (await context.request.get(history)).json(), before);
  } finally {
    const saved = await context.request.get(history + "/" + id);
    if (saved.ok() && (await saved.json()).evidence.analysis_id === id)
      assert.equal(
        (await context.request.delete(history + "/" + id)).status(),
        204,
      );
  }
}
