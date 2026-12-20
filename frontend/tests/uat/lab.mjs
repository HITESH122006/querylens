import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import queries from "./queries.json" with { type: "json" };

export async function lab({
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
  answer,
  example,
  edit,
  run,
  paths,
}) {
  function distribution(pairs, side) {
    const values = pairs
      .map((pair) => pair[side].execution_ms)
      .sort((a, b) => a - b);
    assert(values.every(Number.isFinite));
    const percentile = (q) => {
      const x = (values.length - 1) * q,
        i = Math.floor(x);
      return values[i] + (x - i) * (values[i + 1] - values[i]);
    };
    return [
      percentile(0.5),
      values[0],
      values.at(-1),
      percentile(0.75) - percentile(0.25),
    ];
  }
  async function verifyTrials(rule, r) {
    assert(r.cleanup_verified && r.baseline_intact && r.candidate_data_intact);
    assert.equal(r.pairs.length, 20);
    assert.equal(r.warmups.length, 3);
    const eq = r.equivalence;
    assert.equal(eq.status, "equivalent_on_dataset");
    assert.equal(eq.rows[0], eq.rows[1]);
    assert.equal(eq.ordered, rule === "ORDER01");
    if (rule === "DATE01") assert(eq.same_snapshot_except_all && !r.index);
    else {
      assert(r.index.bytes > 0 && r.index.build_ms > 0);
      await see(r.index.ddl);
      await see(
        metric(r.index.build_ms, " ms") +
          " · " +
          metric(r.index.bytes, " bytes"),
      );
    }
    const [a, b] = [0, 1].map((side) => distribution(r.pairs, side));
    const rows = page.locator(".charts + div tbody tr");
    for (const [i, values] of [a, b].entries()) {
      const variant = i ? "Candidate" : "Baseline";
      assert.deepEqual(await rows.nth(i).locator("td").allInnerTexts(), [
        variant,
        ...values.map((n) => metric(n)),
      ]);
    }
    const delta = b[0] - a[0],
      pct = (delta / a[0]) * 100,
      ratio = a[0] / b[0];
    const wins = r.pairs.filter(
      ([x, y]) => x.execution_ms > y.execution_ms,
    ).length;
    const losses = r.pairs.filter(
      ([x, y]) => x.execution_ms < y.execution_ms,
    ).length;
    const outcome =
      Math.abs(delta) > 1 && Math.abs(pct) >= 10
        ? pct < 0 && wins >= 16
          ? "measured_improvement"
          : pct > 0 && losses >= 16
            ? "measured_regression"
            : "inconclusive"
        : "inconclusive";
    assert.equal(r.outcome, outcome);
    assert.deepEqual(
      [r.summary.wins, r.summary.losses, r.summary.ties],
      [wins, losses, 20 - wins - losses],
    );
    assert.deepEqual(await page.locator(".metrics b").allInnerTexts(), [
      metric(a[0], " ms"),
      metric(b[0], " ms"),
      metric(delta, " ms"),
      metric(ratio, "×", 2),
    ]);
    assert(
      (await page.locator(".metrics").innerText()).includes(
        metric(pct, "%", 2),
      ),
    );
    await page
      .locator("summary")
      .filter({ hasText: "Measured trials and buffers" })
      .click();
    const trials = await page
      .locator("details tbody tr")
      .evaluateAll((rows) =>
        rows.map((tr) => Array.from(tr.cells, (c) => c.innerText)),
      );
    assert.deepEqual(
      trials,
      r.pairs.flatMap((pair, k) =>
        pair.map((t, j) => [
          String(k + 1),
          j ? "Candidate" : "Baseline",
          String(t.execution_ms),
          String(t.planning_ms),
          ...[t.shared_hits, t.shared_reads, t.temp_reads, t.temp_writes].map(
            (v) => metric(v),
          ),
        ]),
      ),
    );
    for (const [i, label] of ["Baseline plan", "Candidate plan"].entries()) {
      await click(label);
      const panel = page.locator(".plans > div:visible");
      await button("Raw JSON", panel).click();
      assert.deepEqual(
        JSON.parse(await panel.locator(".results pre").textContent()),
        r.profiles[i].raw,
      );
      await panel.locator("summary").click();
      assert.deepEqual(
        JSON.parse(await panel.locator("details pre").textContent()),
        r.estimates[i],
      );
    }
    await click("Both");
    console.log(
      rule,
      JSON.stringify({
        a,
        b,
        pct,
        wins,
        outcome,
        rows: eq.rows,
        index: r.index,
        plans: r.profiles.map((p) =>
          paths(p.raw.Plan).map(([, n]) => n["Node Type"]),
        ),
      }),
    );
  }
  await visit("lab");
  await see("No candidate selected");
  await link("Open Query Workbench →");
  await see("Plan estimated");
  for (const name of ["Existing index", "Correlated filters", queries[7]]) {
    if (name.startsWith("SELECT")) await edit(name);
    else await example(name);
    await run();
    await click("Review optimization candidates →");
    await see("No supported candidate");
    assert.equal(await button("Start experiment").count(), 0);
    await link("Back to workbench →");
    await see("Plan estimated");
  }
  for (const [name, rule] of [
    ["Selective scan", "SCAN01"],
    ["Broad filter", "BROAD01"],
    ["Order dates", "DATE01"],
    ["Ordered limit", "ORDER01"],
  ]) {
    await example(name);
    const profile = await run();
    const proposed = answer("optimization/candidates");
    if (rule === "SCAN01" || rule === "BROAD01") {
      await page.getByRole("button", { name: /Recommendations/ }).click();
      await click("Review in Optimization Lab");
    } else await click("Review optimization candidates →");
    const c = (await (await proposed).json()).candidates[0];
    assert.equal(c.rule, rule);
    await button("Start experiment").waitFor();
    assert.equal(
      await page.locator(".sql-pair pre").textContent(),
      profile.provenance.sql,
    );
    assert.equal(
      await page.locator(".sql-pair code").textContent(),
      c.rewritten_sql ??
        "B-tree on shop." + c.relation + " (" + c.columns.join(", ") + ")",
    );
    await page
      .locator("summary")
      .filter({ hasText: "Supporting evidence" })
      .click();
    assert.deepEqual(
      JSON.parse(await page.locator("details pre").textContent()),
      c.evidence,
    );
    await shot(rule + "-proposal");
    const submitted = answer("experiments");
    await click("Start experiment");
    const started = await (await submitted).json();
    const route = "experiments/" + started.experiment_id;
    await button("Cancel experiment").waitFor();
    if (rule === "BROAD01") {
      await link("Query Workbench");
      await see("Analysis paused");
      assert(await button("Run actual").isDisabled());
      await page
        .locator(".notice")
        .filter({ hasText: "View experiment" })
        .click();
    }
    await page
      .getByText(/completed · 40 \/ 40/)
      .first()
      .waitFor({ timeout: 60000 });
    await see(/Cleanup verified/);
    await page.locator(".charts").waitFor();
    const job = await (
      await context.request.get(base + "/api/v1/" + route)
    ).json();
    await writeFile(join(dir, rule + ".json"), JSON.stringify(job));
    assert.equal(job.status, "completed");
    assert.equal(
      await page.getByRole("progressbar").getAttribute("value"),
      "40",
    );
    await page
      .locator("summary")
      .filter({ hasText: "Original SQL and proposal" })
      .click();
    await shot(rule);
    await verifyTrials(rule, job.results);
    await link("Back to workbench →");
    await see("Plan estimated");
  }
}
