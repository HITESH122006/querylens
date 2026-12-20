// Serial Chrome UAT on the initialized standard lab. See TESTING.md for snapshots.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { sql } from "./uat/sql.mjs";
import { recovery } from "./uat/recovery.mjs";
import { navigation } from "./uat/navigation.mjs";
import { escape } from "./uat/escape.mjs";
import { lab } from "./uat/lab.mjs";
import { visual } from "./uat/visual.mjs";

const base = "http://127.0.0.1:4173";
const dir = await mkdtemp(join(tmpdir(), "querylens-uat-"));
const browser = await chromium.launch({ channel: "chrome" });
console.log(browser.version(), dir);
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
});
const page = await context.newPage();
context.setDefaultTimeout(9000);
const errors = [];
context.on("weberror", (e) => errors.push(e.error().message));
const button = (name, p = page) => p.getByRole("button", { name, exact: true });
const click = (name, p) => button(name, p).click();
const link = (name) => page.getByRole("link", { name, exact: true }).click();
const see = (text, p = page) =>
  p
    .getByText(text, { exact: typeof text === "string" })
    .first()
    .waitFor();
const visit = (path) => page.goto(base + "/" + path);
const shot = (label) =>
  page.screenshot({ path: join(dir, label + ".png"), fullPage: true });
const metric = (n, suffix = "", digits = 5) =>
  n == null
    ? "—"
    : n.toLocaleString("en-US", { maximumFractionDigits: digits }) + suffix;
const snapshot = async (name) =>
  JSON.parse(
    await readFile(join(process.env.QUERYLENS_UAT_DIR, name + ".json"), "utf8"),
  );
const answer = (path, p = page) =>
  p.waitForResponse((r) => r.url() === base + "/api/v1/" + path);
const example = (name) => page.getByLabel("SQL example").selectOption(name);
async function edit(sql, p = page) {
  await p
    .locator(".monaco-editor .view-lines")
    .first()
    .click({ position: { x: 55, y: 14 } });
  await p.keyboard.press("ControlOrMeta+a");
  if (sql) await p.keyboard.insertText(sql);
  else await p.keyboard.press("Backspace");
  await see(
    sql.trim() ? "Ready to validate" : "Enter a SELECT to enable analysis",
    p,
  );
  assert.equal(await p.locator(".results,.save-row,.review").count(), 0);
}
async function run(name = "Run actual", p = page) {
  const res = answer(name === "Validate" ? "queries/validate" : "analyses", p);
  await click(name, p);
  const response = await res;
  if (!response.ok()) assert.fail(await response.text());
  return response.json();
}
function paths(node, id = "0") {
  return [
    [id, node],
    ...(node.Plans ?? []).flatMap((child, i) => paths(child, id + "." + i)),
  ];
}

const ui = {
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
  metric,
  snapshot,
  answer,
  example,
  edit,
  run,
  paths,
};
const suites = { sql, recovery, navigation, escape, lab, visual };
try {
  for (const name of process.argv.length > 2
    ? process.argv.slice(2)
    : Object.keys(suites)) {
    assert(Object.hasOwn(suites, name), "Unknown UAT suite: " + name);
    await suites[name](ui);
    assert.deepEqual(errors, []);
    console.log(name, "PASS");
  }
} catch (e) {
  await shot("failed");
  throw e;
} finally {
  await browser.close();
}
