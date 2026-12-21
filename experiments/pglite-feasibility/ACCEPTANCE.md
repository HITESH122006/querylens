# Phase 5B.2 · frozen protocol

21 December 2026, before executing the proof. Baseline fb7d032 on experiment/pglite-feasibility. This file defines targets, not results. Record failures and deviations separately. PASS requires all stated checks for that item, PARTIAL means limited supporting evidence, FAIL means a tested requirement was missed, BLOCKED means a prerequisite prevented evaluation. F11 and F16 are advanced. Unrestricted GO requires all essential items to pass. Recommend CONDITIONAL GO for a usable reduced scope with named limits, NO-GO for unreliable core capabilities or disproportionate redevelopment.

## Environment and clock

Use this Apple M5, 16 GiB, macOS 26.6 arm64, Node 26.13.1, pinned npm packages, installed desktop Chrome in a fresh automated context, foreground, no CPU throttling. Test installed Firefox and WebKit where available. Use a desktop viewport and a narrow phone-sized viewport. Log versions, headers, requests, errors and exact workloads. No inference to physical mobile devices, real WAN throughput, Safari or native query speeds. Use only loopback static preview, no contact with existing services or volumes.

Use performance.now() milliseconds. Record cold navigation/load, worker startup and runtime asset fetch/compile separately from in-memory engine initialization and schema, deterministic generation, statistics and count checks. Measure first usable query from navigation as well. The **10,000 ms** readiness ceiling applies to engine start through verified dataset ready after local assets are available. Include all DB setup and checks. Also report end-to-end latency. Record raw file sizes, gzip estimates and observed transfers separately. Measure JS heap where exposed, sample browser process RSS where possible, label scope, overhead and missing values. No invented WASM or device memory figures.

## Gates

| ID | Predefined evidence required |
|---|---|
| F01 | Fresh in-browser database ready within the ceiling at representative size. |
| F02 | At least 15 different valid custom SELECTs covering joins, predicates, grouping, sorting, aggregates, date, limit and empty rows. Reject syntax, table and column errors and recover. Representative median **<2,000 ms for each** over ≥5 runs each, measured at the UI across the worker including estimated and analyzed plans and bounded execution. |
| F03 | Extract real FORMAT JSON estimates with costs, rows and recursive children. |
| F04 | Both ANALYZE JSON forms, with and without explicit BUFFERS. Verify actual loops, rows, timing, planning, execution and shared counters. Evaluate timer granularity. |
| F05 | Detect actual scans and joins by traversal. Inventory missing operators without planner forcing. |
| F06 | Controlled selective and broad B-trees and equivalent DATE rewrite. Capture both plans, full bounded results, paired measurements and index removal. An unchanged plan or inconclusive speed result is valid. |
| F07 | Type-aware, position-sensitive comparison preserving duplicates, NULL and required ordering. Reject a deliberately different candidate before timing. |
| F08 | Database in worker. At least 30 consecutive ordinary analyses without a crash or hang, rapid submission test. Foreground 50 ms heartbeat throughout operations with no persistent block (gap ≥500 ms). Include final interval and record max gap. |
| F09 | Terminate during bounded active work, test independent watchdog, rebuild and execute a probe within **10,000 ms** from cancellation or watchdog firing on representative data. Check statement_timeout separately. |
| F10 | Count and verify representative **83,025** rows and deterministic regeneration with shop keys, skew, dates and nulls. Also measure small **10,400**. Fixed sizes, no growth across resets. |
| F11 | Attempt standard **415,025**. Verify counts, run queries, record readiness, responsiveness and recovery subject to safety stops. |
| F12 | Type-check real plan adapter against frontend Analysis/PlanNode and exercise existing visualization code on actual output where available, including nested child inspection. |
| F13 | Production build from separate lockfile, fresh static preview serves working local JS, WASM and data assets, plans, comparison and reset. |
| F14 | Inspect network, allow only local static assets. Verify operations independent of API, native DB, Docker, worker service and remote services. |
| F15 | Record cold/warm components, available memory observations with scope and limitations, bytes, query latency, errors and heartbeat per scale. |
| F16 | Narrow viewport exercise. Full pass requires physical mobile browser evidence. Emulation alone can support PARTIAL. |
| F17 | Clean baseline and changes only inside this folder, unchanged native sources, manifests and archived evidence. No DB commands against native services. |
| F18 | Check pinned versions, upstream licenses, bundled notice requirements, browser and deployment constraints against primary sources. |

## Bounds and comparisons

Use seed 20261219 and customer counts 250, 2000 and 10000. Attempt ascending sizes, one scale at a time. Stop on crash, sustained memory pressure, excessive RSS (3 GiB sampled browser aggregate during scale run), or 60 s setup watchdog. No standard-scale clone benchmark. Bound visitor text to 8192 bytes, restrict SELECT by AST and allowlist, cap interactive results at 100 rows, run one request at a time with an independent 5 s ordinary watchdog, and only use fixed, bounded internal workloads. Compare alternative loading methods on a small bounded fixture. Discard all DB state on termination.

For A/B/C on representative data use separate equivalent states where practical, same inputs, no forced plans, capture estimates, profiles and full results independently before timing. Measure three alternating warm-up pairs then **20 measured pairs** per eligible case with baseline first on odd pairs, candidate first on even pairs. Save individual EXPLAIN (ANALYZE, BUFFERS, TIMING OFF, FORMAT JSON) Execution Time, planning and wall time separately. Use inclusive interpolated quartiles, median delta candidate minus baseline and percent relative to baseline. Improvement or regression requires equivalent results, all 20 complete, ≥10% magnitude, >1 ms absolute difference and ≥16 wins or losses. Treat unresolved timer quantization, inconsistent direction or noise as inconclusive even if the numerical gates pass. No significance or cross-platform claim. C uses half-open bounds on DATE, never timestamp. Keep the mismatch out of timings.
