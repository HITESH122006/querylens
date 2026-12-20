import assert from "node:assert/strict";
import queries from "./queries.json" with { type: "json" };

export async function recovery({
  page,
  context,
  base,
  button,
  click,
  link,
  see,
  visit,
  shot,
  answer,
  edit,
  run,
}) {
  await visit("workbench");
  await see("Plan estimated");
  const slow =
    "SELECT count(*) FROM order_items a JOIN order_items b ON a.quantity=b.quantity";
  await edit(slow);
  const timeout = answer("analyses");
  await page.keyboard.press("ControlOrMeta+Enter");
  await see("Executing query");
  await see("Waiting for PostgreSQL");
  assert(await button("Run actual").isDisabled());
  assert.equal((await timeout).status(), 504);
  await see(/time limit reached/);
  await shot("timeout");
  await edit(queries[0]);
  await run();
  await see("Analysis complete");
  console.log("Timeout and retry passed");
  const tabs = [page, await context.newPage(), await context.newPage()];
  for (const p of tabs.slice(1)) {
    await p.goto(base + "/workbench");
    await see("Plan estimated", p);
    await edit(slow, p);
    await p.keyboard.press("ControlOrMeta+Enter");
    await see("Executing query", p);
  }
  await page.waitForTimeout(200);
  const busy = answer("analyses");
  await click("Run actual");
  assert.equal((await busy).status(), 429);
  await see(/Analysis capacity reached/);
  await shot("busy");
  await click("Cancel", tabs[1]);
  await tabs[2].keyboard.press("Escape");
  for (const p of tabs.slice(1)) {
    await see(/Cancelled/, p);
    await p.close();
  }
  await page.waitForTimeout(1100);
  await run();
  await see("Analysis complete");
  console.log("Capacity and cancellation recovered");
  for (const refresh of [true, false]) {
    await edit(slow);
    await click("Run actual");
    await see("Executing query");
    await page.waitForTimeout(150);
    if (refresh) await page.reload();
    else {
      await link("Overview");
      await see("415,025");
      await link("Query Workbench");
    }
    await see("Plan estimated");
    assert.equal(
      await page.getByLabel("SQL example").inputValue(),
      "Order details",
    );
  }
  // Hold an actual server response until a newer query is already displayed.
  const delayed = Promise.withResolvers(),
    release = Promise.withResolvers();
  await page.route(
    "**/api/v1/analyses",
    async (route) => {
      const response = await route.fetch();
      delayed.resolve();
      await release.promise;
      await route.fulfill({ response });
    },
    { times: 1 },
  );
  await edit(queries[0]);
  await click("Run actual");
  await delayed.promise;
  await edit(queries[1]);
  const latest = await run();
  await see("Analysis complete");
  release.resolve();
  await page.unrouteAll({ behavior: "wait" });
  await click("Raw JSON");
  assert.deepEqual(
    JSON.parse(await page.locator(".json pre").textContent()),
    latest.raw,
  );
  console.log("Refresh, navigation and stale response passed");
}
