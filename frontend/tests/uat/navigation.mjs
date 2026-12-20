import assert from "node:assert/strict";

export async function navigation({
  page,
  button,
  click,
  link,
  see,
  visit,
  metric,
  snapshot,
}) {
  async function zoom() {
    const viewport = page.locator(".react-flow__viewport");
    const scale = () =>
      viewport.evaluate(
        (el) => new DOMMatrix(getComputedStyle(el).transform).a,
      );
    const initial = await scale();
    for (const action of ["zoomin", "zoomout", "fitview", "reset"]) {
      const before = await scale();
      if (action === "reset") await click("Reset view");
      else await page.locator(".react-flow__controls-" + action).click();
      await page.waitForTimeout(260);
      const after = await scale();
      if (action === "zoomin") assert(after > before);
      if (action === "zoomout") assert(after < before);
      if (action === "fitview") assert(after > initial);
      if (action === "reset") assert(Math.abs(after - initial) < 0.01);
    }
  }
  await visit("overview");
  await see("415,025");
  await page.keyboard.press("Tab");
  const skip = page.getByText("Skip to content");
  assert(
    await skip.evaluate(
      (el) =>
        el.matches(":focus-visible") &&
        getComputedStyle(el).outlineStyle !== "none",
    ),
  );
  await page.keyboard.press("Enter");
  assert.equal(await page.evaluate(() => document.activeElement.id), "content");
  await click("Toggle sidebar");
  await click("Toggle sidebar");
  await link("SQL guide");
  await see("Execution limits");
  assert(page.url().endsWith("#guide"));
  await link("QueryLens");
  await see("Plan estimated");
  await page.goBack();
  await see("Execution limits");
  await page.goForward();
  await see("Plan estimated");
  await page.waitForTimeout(350);
  await zoom();
  for (const name of [
    "Optimization Lab",
    "History",
    "Reports",
    "Schema Explorer",
    "Query Workbench",
    "Overview",
  ]) {
    await link(name);
    await page.getByRole("heading", { name, exact: true }).first().waitFor();
  }
  for (const name of await page.locator(".example-link").allInnerTexts()) {
    await link(name.trim());
    await see("Plan estimated");
    assert.equal(
      await page.getByLabel("SQL example").inputValue(),
      name.trim(),
    );
    await page.goBack();
    await see("415,025");
  }
  await link("Open workbench");
  await see("Plan estimated");
  await page.goBack();
  await see("415,025");
  await page.locator(".metrics a").click();
  await see("shop.orders");
  const search = page.getByLabel("Search tables");
  await search.fill("zzzz");
  await see("No matching tables.");
  await search.fill("  CuSt  ");
  assert.equal(await page.locator(".list button").count(), 1);
  await search.fill("");
  const catalog = await snapshot("schema");
  assert.equal(catalog.tables.length, 5);
  await click("ER diagram");
  await page.locator(".react-flow__node").nth(4).waitFor();
  await page.waitForTimeout(300);
  await zoom();
  const edges = await page
    .locator(".react-flow__edge")
    .evaluateAll((edges) => edges.map((e) => e.getAttribute("aria-label")));
  assert.equal(edges.length, 4);
  for (const t of catalog.tables) {
    const node = page.locator('.react-flow__node[data-id="' + t.name + '"]');
    await node.click();
    await see("shop." + t.name);
    await page.locator(".list button").filter({ hasText: t.name }).click();
    const detail = page.locator(".schema .detail");
    await see(
      metric(t.rows) +
        " exact rows · " +
        metric(t.estimated_rows) +
        " estimated rows · " +
        metric(t.pages) +
        " pages",
      detail,
    );
    const rows = detail.locator("tbody tr");
    assert.equal(await rows.count(), t.columns.length);
    for (const [i, c] of t.columns.entries()) {
      const fk = t.foreign_keys.find((f) => f.column === c.name);
      const key = fk
        ? "FK " + fk.target_table + "." + fk.target_column
        : c.primary_key
          ? "Primary"
          : "";
      const cells = await rows.nth(i).locator("td").allTextContents();
      assert.deepEqual(
        cells.map((v) => v.replace(/\s/g, "")),
        [c.name, c.type, c.nullable ? "Yes" : "No", key.replace(/\s/g, "")],
      );
      assert((await node.innerText()).includes(c.name));
    }
    const indexes = detail.locator(".index-def");
    assert.equal(await indexes.count(), t.indexes.length);
    for (const [i, index] of t.indexes.entries()) {
      const block = indexes.nth(i);
      assert.equal(await block.locator("code").innerText(), index.definition);
      assert(
        (await block.innerText()).includes(
          index.name + " · " + index.keys.join(" → "),
        ),
      );
    }
    for (const f of t.foreign_keys) {
      assert(
        edges.includes(
          t.name +
            "." +
            f.column +
            " → " +
            f.target_table +
            "." +
            f.target_column,
        ),
      );
      await detail
        .locator("button")
        .filter({ hasText: f.target_table + "." + f.target_column })
        .click();
      await see("shop." + f.target_table);
      await node.click();
      await see("shop." + t.name);
    }
    console.log(
      t.name,
      t.columns.length,
      "columns",
      t.indexes.length,
      "indexes",
      t.foreign_keys.length,
      "FK",
    );
  }
  await click("Tables");
  assert.equal(await page.locator(".react-flow").count(), 0);
  await page.setViewportSize({ width: 360, height: 800 });
  await click("Toggle navigation");
  await page.keyboard.press("Escape");
  assert.equal(
    await button("Toggle navigation").getAttribute("aria-expanded"),
    "false",
  );
  await click("Toggle navigation");
  await link("Overview");
  await see("415,025");
  await page.setViewportSize({ width: 1440, height: 900 });
}
