// Run serially against the local production preview and an idle standard lab.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
const url = "http://127.0.0.1:4173";
const dir = await mkdtemp(join(tmpdir(), "querylens-"));
console.log("Screenshots", dir);
const browser = await chromium.launch({ channel: "chrome", headless: true });
const errors = [];
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(6500);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (msg) => {
    if (msg.type() === "warning") console.log(msg.text().slice(0, 200));
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const click = (name) => button(name).click();
  const visible = (text) =>
    page.getByText(text, { exact: true }).first().waitFor();
  const example = (name) => page.getByLabel("SQL example").selectOption(name);
  async function check(label) {
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(240);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    );
    await page.screenshot({ path: join(dir, label + ".png"), fullPage: true });
    console.log(label, "overflow", overflow);
    assert(overflow <= 1);
  }
  async function graph(nodes, edges) {
    await page.waitForFunction(
      ({ nodes, edges }) =>
        document.querySelectorAll(".react-flow__node").length === nodes &&
        document.querySelectorAll(".react-flow__edge").length === edges,
      { nodes, edges },
    );
    await page.waitForTimeout(200);
    assert(
      await page.evaluate(() => {
        const rect = document.querySelector(".canvas").getBoundingClientRect();
        return Array.from(document.querySelectorAll(".react-flow__node")).every(
          (n) => {
            const r = n.getBoundingClientRect();
            return (
              r.width > 0 &&
              r.left >= rect.left - 1 &&
              r.right <= rect.right + 1 &&
              r.top >= rect.top - 1 &&
              r.bottom <= rect.bottom + 1
            );
          },
        );
      }),
    );
  }
  async function edit(sql) {
    await page
      .locator(".monaco-editor .view-lines")
      .first()
      .click({ position: { x: 60, y: 12 } });
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText(sql);
    await visible("Ready to validate");
  }
  for (const width of [1440, 820, 390]) {
    await page.setViewportSize({ width, height: width === 1440 ? 940 : 844 });
    await page.goto(url + "/workbench");
    await visible("Plan estimated");
    const estimated = page.waitForResponse(
      (r) => r.url().endsWith("/analyses") && r.request().method() === "POST",
    );
    await page.reload();
    await visible("Plan estimated");
    await page.locator(".monaco-editor .view-lines").first().waitFor();
    const countNodes = (n) =>
      1 + n.children.reduce((count, child) => count + countNodes(child), 0);
    const count = countNodes((await (await estimated).json()).normalized.root);
    await graph(count, count - 1);
    await check("workbench" + width);
    await page
      .locator(".react-flow__node")
      .filter({ hasText: "orders" })
      .first()
      .click();
    await page
      .locator(".inspector")
      .getByText("orders", { exact: true })
      .waitFor();
    const transform = () =>
      page.locator(".react-flow__viewport").getAttribute("style");
    const start = await transform();
    await page.locator(".react-flow__controls-zoomin").click();
    await page.waitForTimeout(250);
    assert.notEqual(await transform(), start);
    await page.locator(".react-flow__controls-fitview").click();
    await click("Reset view");
    await click("Table view");
    await page.getByRole("table", { name: "Plan operations" }).waitFor();
    await click("Graph view");
    await page.locator(".react-flow__node[data-id='0']").click();
    await click("Collapse branch");
    await graph(1, 0);
    await click("Expand branch");
    await graph(count, count - 1);
    await click("Raw JSON");
    await page
      .locator(".json pre")
      .getByText(/Node Type/)
      .waitFor();
    await click("Copy JSON");
    await visible("Copied");
    await click("Copy SQL");
    await button("SQL copied").waitFor();
    await page.goto(url + "/overview");
    await visible("415,025");
    await check("overview" + width);
    await page.getByRole("link", { name: "Selective scan" }).click();
    await visible("Plan estimated");
    await graph(1, 0);
    await page.goto(url + "/schema");
    await page.reload();
    await visible("shop.orders");
    await page.getByLabel("Search tables").fill("cust");
    await page.locator(".list button").first().click();
    await visible("shop.customers");
    await click("ER diagram");
    await graph(5, 4);
    await page.locator(".react-flow__node[data-id='products']").click();
    await visible("shop.products");
    await check("schema" + width);
    assert(
      await page
        .locator(".schema .overflow-auto")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
    await page.locator(".react-flow__controls-zoomin").click();
    await click("Reset view");
    await page.getByRole("button", { name: /FK.*categories/ }).click();
    await visible("shop.categories");
    await page.goto(url + "/lab");
    await page.reload();
    await visible("No candidate selected");
    await page.goto(url + "/workbench");
    await visible("Plan estimated");
    await edit("SELECT absent FROM orders");
    await click("Validate");
    await page
      .getByRole("alert")
      .filter({ hasText: /PostgreSQL check failed/ })
      .waitFor();
    await example("Selective scan");
    await click("Validate");
    await visible("SQL validated");
    await page
      .locator(".monaco-editor .view-lines")
      .first()
      .click({ position: { x: 60, y: 12 } });
    await page.keyboard.press("ControlOrMeta+Shift+Enter");
    await visible("Plan estimated");
    await click("Run actual");
    await visible("Analysis complete");
    await page.getByRole("button", { name: /Recommendations/ }).click();
    await click("Review in Optimization Lab");
    await button("Start experiment").waitFor();
    await check("proposal" + width);
    await click("Start experiment");
    await page
      .getByText(/completed · 40 \/ 40/)
      .first()
      .waitFor({ timeout: 60000 });
    await page.locator(".recharts-bar-rectangle").first().waitFor();
    await page
      .getByText(/equivalent on dataset/)
      .first()
      .waitFor();
    await page
      .getByText(/Cleanup verified/)
      .first()
      .waitFor();
    await check("result" + width);
    for (const v of ["Pairs", "Variability", "Shared hit blocks"]) {
      await page.getByLabel("Chart metric").selectOption(v);
      await page.locator(".recharts-bar-rectangle").first().waitFor();
      if (v === "Pairs") await check("pairs" + width);
    }
    await page.getByText(/Measured trials and buffers/).click();
    assert.equal(await page.locator("details tbody tr").count(), 40);
    await click("Candidate plan");
    await page
      .locator(".plans .react-flow__node:visible")
      .filter({ hasText: "Bitmap Index Scan" })
      .first()
      .click();
    await page
      .locator(".plans .inspector:visible h3")
      .getByText(/Bitmap Index Scan/)
      .waitFor();
    await click("Baseline plan");
    await page
      .locator(".plans .inspector:visible h3")
      .getByText(/Seq Scan/)
      .waitFor();
    await click("Both");
    await check("comparison" + width);
  }
  await page.goto(url + "/workbench");
  await visible("Plan estimated");
  await edit(
    "SELECT count(*) FROM order_items a JOIN order_items b ON a.quantity=b.quantity",
  );
  await click("Run actual");
  await click("Cancel");
  await visible("Ready to validate");
  await example("Broad filter");
  await click("Run actual");
  await visible("Analysis complete");
  await page.getByText(/Review optimization candidates/).click();
  await click("Start experiment");
  await button("Cancel experiment").waitFor();
  await click("Toggle navigation");
  await page.getByRole("link", { name: "Overview", exact: true }).click();
  await page.locator(".notice").filter({ hasText: "View experiment" }).click();
  await click("Cancel experiment");
  await page
    .getByText(/cancelled ·/)
    .first()
    .waitFor({ timeout: 30000 });
  await check("cancel");
  await page.route("http://127.0.0.1:8000/**", (route) => route.abort());
  await page.goto(url + "/workbench");
  await page
    .locator(".connection:visible")
    .filter({ hasText: "API unavailable" })
    .first()
    .waitFor();
  await page.getByRole("alert").waitFor();
  await check("offline");
  await page.unrouteAll();
  await click("Retry");
  await visible("Plan estimated");
  assert.deepEqual(errors, []);
  console.log("Browser checks passed");
} finally {
  await browser.close();
}
