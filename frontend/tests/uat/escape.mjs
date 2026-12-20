import assert from "node:assert/strict";

export async function escape({
  page,
  button,
  click,
  see,
  visit,
  example,
  edit,
  run,
}) {
  await visit("workbench");
  await see("Plan estimated");
  await edit(
    "SELECT count(*) FROM order_items a JOIN order_items b ON a.quantity=b.quantity",
  );
  await click("Run actual");
  await see("Executing query");
  await page.waitForTimeout(250);
  assert(
    await button("Cancel").evaluate((el) => el === document.activeElement),
  );
  await page.keyboard.press("Escape");
  await see(/Cancelled/);
  assert(
    await button("Run actual").evaluate((el) => el === document.activeElement),
  );
  assert.equal(await page.locator(".results").count(), 0);
  await example("Existing index");
  await run();
  await see("Analysis complete");
}
