// Recheck saved browser evidence without opening a browser or database.
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import assert from "node:assert/strict";
import { stats, summarize, equivalent } from "../src/bench.ts";
import { examples } from "./queries.mjs";
const directory = process.env.OUT || "results/local";
const load = (key, compressed = false) => {
  const bytes = readFileSync(
    directory + "/" + key + ".json" + (compressed ? ".gz" : ""),
  );
  return JSON.parse(compressed ? gunzipSync(bytes) : bytes);
};
for (const [name, rows] of Object.entries({
  small: 10400,
  representative: 83025,
  standard: 415025,
  narrow: 83025,
})) {
  const run = load(name);
  assert(run.completed && !run.failure && !run.safetyStop);
  assert.equal(run.first.init.manifest.rows, rows);
  assert.equal(run.heartbeat.blocks, 0);
  assert(run.heartbeat.maxGap < 500);
  assert.deepEqual(run.hashes, run.reset.hashes);
  const plans = load(name + "-plans", true);
  const medians = [];
  if (name !== "narrow")
    assert.deepEqual(Object.keys(run.examples), Object.keys(examples));
  for (const [key, v] of Object.entries(run.examples)) {
    assert(v.trials.length >= 5);
    assert.deepEqual(v.stats, stats(v.trials.map((t) => t.ms)));
    assert.equal(plans[key].actual.raw.Plan["Actual Rows"], v.trials[0].rows);
    medians.push(v.stats.median);
  }
  if (name === "representative") {
    assert(run.first.init.readyMs <= 10000 && Math.max(...medians) < 2000);
    assert.equal(run.recovery.length, 2);
    for (const item of run.recovery)
      assert(item.ms <= 10000 && item.activeMs > 0);
  }
  if (name === "small") {
    const fixtures = run.methods.value.fixture.results.map((r) => r.check);
    assert(
      fixtures.every((v) => v.n === 2000 && v.digest === fixtures[0].digest),
    );
  }
  console.log(
    name,
    "max median",
    Math.max(...medians),
    "ms, max heartbeat gap",
    run.heartbeat.maxGap,
    "ms",
  );
}
for (const key of ["A", "B", "C", "mismatch"]) {
  const v = load("case-" + key, true).value;
  assert(v.cleanupVerified);
  assert.equal(
    equivalent(v.baseline.data, v.candidate.data),
    key !== "mismatch",
  );
  if (key === "mismatch") {
    assert.equal(v.outcome, "rejected");
    assert(!v.measured);
    continue;
  }
  assert.equal(v.warmups.length, 3);
  assert.equal(v.measured.length, 20);
  assert(v.measured.every((p, i) => p.order === (i % 2 ? "BA" : "AB")));
  assert.deepEqual(summarize(v.measured), v.summary);
  console.log(key, v.summary.threshold);
}
