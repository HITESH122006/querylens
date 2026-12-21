# QueryLens 5B.2 · browser PostgreSQL feasibility

**Decision on 21 December 2026 — CONDITIONAL GO.** A static, desktop-first query and plan workbench is feasible. Keep Docker primary. The browser handled the complete synthetic shop, recovered after termination and supplied plans the existing UI could inspect. The strongest constraints are memory, coarse timing, ineffective statement timeout, parser/version differences, attribution and limited device evidence. There is no authorization or recommendation here to launch the full Lab.

[Protocol](ACCEPTANCE.md) · [Reproduction and upstream sources](README.md) · [Integration matrix](INTEGRATION_ASSESSMENT.md) · [Raw final evidence](results/chrome/) · [Initial pass](results/initial/)

## Evidence and scope

The checkout was clean at `fb7d0320ec1b1a79c2bbf70cda5db080c5f90937` on `experiment/pglite-feasibility`, equal to local develop and origin/develop. The frozen protocol SHA-256 before execution and at review was `d366dcb84ca7403e3ace18219677cc47b7e7e8de0ae5ab8f95af9f3d15c9f5d1`. No acceptance targets changed.

The [final environment](results/chrome/environment.json) was Apple M5, 16 GiB, macOS 26.6 arm64, Google Chrome 159.0.8154.108 headless via playwright-core 1.66.1, Node 26.13.1, npm 11.20.0, Vite 8.4.4 and TypeScript 5.9.3. In Chrome, `SELECT version()` reported **PostgreSQL 19.0 (PGlite 0.6.3)**, wasm32-unknown-emscripten, emcc 6.0.13, 32-bit. The separate @supabase/pg-parser 0.1.7 uses PG17 grammar. Native QueryLens uses PostgreSQL 17.

The final pass followed an offline clean lockfile install. Type checking, production build, three focused Node tests, Chrome runs, saved-result checks and a separate real-component test passed. The initial Chrome pass is archived separately as gzip JSON. Before the final pass we added a worker clock probe, an extra narrow reset, a zero-median guard, a valid small-scale comparison customer and clearer output. No pooling or tuning of acceptance cutoffs. Initial small, representative and standard readiness was 577.9, 897.8 and 2,527.4 ms. All tables below use the final pass unless stated. This is one laptop with two local runs, no cache eviction between trials and no statistical confidence claim.

## Readiness and data

[Small](results/chrome/small.json) · [Representative](results/chrome/representative.json) · [Standard](results/chrome/standard.json)

| Scale | Categories | Products | Customers | Orders | Items | Total | Paid | Customer 1 | NULL date |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Small | 25 | 125 | 250 | 2,500 | 7,500 | 10,400 | 2,200 | 507 | 67 |
| Representative | 25 | 1,000 | 2,000 | 20,000 | 60,000 | 83,025 | 17,600 | 4,011 | 540 |
| Standard | 25 | 5,000 | 10,000 | 100,000 | 300,000 | 415,025 | 88,000 | 20,013 | 2,702 |

The local generator uses seed 20261219, integer draws, fixed 2005–2024 order dates, the native five-table structure, four foreign keys, numeric prices and totals, three items per order, intentional duplicate labels, skew and NULLs. All eight baseline indexes were present. Zero refund/status inconsistencies. VACUUM ANALYZE precedes verification. Independent resets reproduced every ordered COPY SHA-256. All five standard hashes also exactly matched the [archived manifest](../results/standard.json). Fingerprint calculation followed readiness and can warm caches. Equality of data does not imply equal statistics or plans.

All figures in the next table are milliseconds. Each desktop scale used a new browser, clean context and static preview. Chrome routing disabled HTTP caching. The navigation clock starts at page navigation. Worker asset timing covers parallel engine fetch/compile, filesystem blob and parser readiness inside the worker. The separate initialization button clock includes worker startup, message delivery and rendering. The frozen readiness measurement sums engine startup and preparation through version and count checks after assets. First result includes navigation and an indexed product lookup with both plans. Reset includes fetching worker assets again, rebuilding and the probe.

| Scale | Page load | Worker assets | Engine | Preparation | Ready after assets | Init button | Navigation to first result | First query | Reset to result |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Small | 31.0 | 172.6 | 501.3 | 69.1 | 570.4 | 769.9 | 810.1 | 6.4 | 747.5 |
| Representative | 21.8 | 171.8 | 442.6 | 442.1 | **884.7** | 1,081.9 | **1,112.4** | 6.0 | 1,070.4 |
| Standard | 24.5 | 172.8 | 441.2 | 2,088.7 | **2,529.9** | 2,728.5 | 2,762.0 | 6.6 | 2,728.0 |

No initialization failures, crashes or safety stops at any scale. For the representative example, the remaining 25.4 ms of the button clock includes worker creation, module setup, the clock probe and message/UI overhead. Loopback speed cannot predict first load over a public network.

### Loading choices

On one identical 2,000-row temporary key/text fixture, ten parameterized 200-row batches took 6.4 ms, COPY from a 23,780-byte Blob took 2.4 ms and SQL generation took 1.3 ms. Counts and ordered value digests agreed. This single fixed-order probe excludes fixture and Blob creation. It cannot establish full schema import throughput. We chose seeded SQL to avoid transferring any dataset.

A small gzip data-directory snapshot measured 5,229,688 bytes, 223.7 ms dump and 77.0 ms load. Representative A measured 10,360,293 bytes, 419.5 ms dump and 94.2 ms load into a separate engine with compiled modules already available. The restored manifests and fingerprints matched. A prebuilt image could save generation time at the cost of transfer, storage, validation and version coupling. Snapshots stayed inside the worker. No full-scale clone was attempted under the safety protocol.

### Memory and responsiveness

| Scale | JS heap at first result / reset, bytes | Browser RSS before page, MiB | Highest sampled init RSS, MiB | Highest sampled whole run RSS, MiB | Max heartbeat gap, ms |
|---|---:|---:|---:|---:|---:|
| Small | 1,405,166 / 2,509,589 | 312.7 | 1,362.0 | 1,509.3 | 51.9 |
| Representative | 1,735,597 / 10,692,076 | 263.4 | 1,584.2 | 1,840.8 | 66.7 |
| Standard | 1,744,081 / 2,761,932 | 294.4 | 1,729.2 | 1,740.2 | 51.8 |
| Narrow desktop simulation | 1,791,401 / 4,253,807 | 296.5 | 1,518.4 | 1,635.5 | 51.5 |

Chrome's nonstandard `performance.memory.usedJSHeapSize` is an approximate page JS measure and can omit workers and WASM. Parser heap capacity was 17,956,864 bytes. Live PGlite linear memory and unique physical memory were unavailable. The harness asked Chrome for its own process IDs, sampled `ps` RSS about every 250 ms and summed those values. Shared pages can be counted repeatedly, transient peaks can be missed and Chrome overhead is included. The first sample precedes context creation. The representative run included comparisons and repeated restarts and peaked during recovery. It had more work than the standard run. These numbers cannot isolate database footprint or establish long-term leak freedom.

A 50 ms foreground interval on the page updated while the worker ran. Zero gaps reached 500 ms. The driver rejects further work when busy, so a burst of eight submissions admitted one and returned seven busy responses without queuing. Each desktop sequence had 95 consecutive measured analyses. Every reset recreated the fixed counts and contents. No long-running background-tab or multi-tab stress test.

## Custom SQL and plans

[Query corpus](tests/queries.mjs) · [Representative plans](results/chrome/representative-plans.json.gz) · [Small](results/chrome/small-plans.json.gz) · [Standard](results/chrome/standard-plans.json.gz)

Five consecutive measurements per example per scale. These medians are page wall milliseconds from dispatch through parsing, read-only setup, estimate, actual plan, separate preview, messaging and DOM text update. They exclude paint and Playwright transport. The first measured execution is included, after a distinct readiness probe and fingerprint check. The full plan profiles the original SQL. Only a separate wrapped preview limits output to 100 rows. Root rows reflect the full actual query.

| Example | Small | Representative | Standard | Representative root rows |
|---|---:|---:|---:|---:|
| Simple categories | 0.8 | 0.7 | 0.6 | 25 |
| Product primary key | 0.7 | 0.6 | 0.5 | 1 |
| Customer 814 | 0.6 | 2.0 | 6.7 | 9 |
| Missing customer | 0.6 | 1.8 | 6.6 | 0 |
| Paid orders | 1.8 | 6.2 | 29.2 | 17,600 |
| Correlated refunds | 0.7 | 1.6 | 4.9 | 400 |
| NULL cities | 0.4 | 0.7 | 1.1 | 222 |
| Single date | 0.5 | 0.6 | 0.6 | 5 |
| Date range | 0.9 | 1.2 | 2.8 | 997 |
| Extract year | 1.1 | 2.6 | 10.0 | 997 |
| Price order and limit | 0.7 | 1.1 | 3.3 | 15 |
| Min, max and average | 0.6 | 0.9 | 2.8 | 1 |
| Group and HAVING | 1.6 | 10.0 | 48.5 | 3 |
| Revenue by status | 1.9 | 11.6 | 55.1 | 3 |
| Point inner join | 0.8 | 0.7 | 0.7 | 1 |
| Categories and products | 0.7 | 1.3 | 3.7 | 1,000 |
| Three-table aggregate | 4.6 | 30.1 | 144.7 | 25 |
| Item range join | 0.7 | 1.1 | 0.7 | 7 |
| Ordered primary key | 0.4 | 0.4 | 0.4 | 10 |

The median of all 95 representative requests was 1.3 ms. All 19 individual medians were below 2,000 ms. Customer 814 is absent at small scale. The interactive A comparison there uses 17. All reported benchmark comparisons use representative data.

All three forms worked in Chrome, including `EXPLAIN (FORMAT JSON)`, `EXPLAIN (ANALYZE, FORMAT JSON)` and `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)`. The plain ANALYZE sample also returned counters. Plans arrived in `rows[0]["QUERY PLAN"][0]`. The following is a field excerpt from the first representative product lookup.

```json
{
  "Plan": {
    "Node Type": "Index Scan", "Relation Name": "products", "Index Name": "products_pkey",
    "Startup Cost": 0.28, "Total Cost": 8.29, "Plan Rows": 1,
    "Actual Rows": 1, "Actual Loops": 1, "Actual Total Time": 0,
    "Shared Hit Blocks": 3, "Shared Read Blocks": 0
  },
  "Planning Time": 0, "Execution Time": 0
}
```

- Node Type identifies the physical operation. Relation and index are optional. Startup and total costs are planner units. Plan Rows is estimated output per execution. Actual Rows and Actual Total Time are per-loop values. Actual Loops records repetitions. Planning and execution times are top-level milliseconds.
- Nested `Plans` preserve child order. Shared hits/reads and temporary read/write blocks describe PostgreSQL buffer activity inside WASM. They cannot be interpreted as host disk I/O. Parent times and counters include children. Do not sum them through the tree.
- Representative traversal found Seq Scan, Index Scan, Index Only Scan, Bitmap Heap Scan, Bitmap Index Scan, Nested Loop, Hash Join, Sort and Aggregate. **Merge Join was absent**. No forced algorithms. The three-table root was Sort with 392 shared hits and 22.8 ms execution in the saved profile.
- [Adapter](src/plan.ts) uses the actual Analysis and PlanNode types, retains the raw object and unknown operations, flattens top-level metrics into normalized fields, maps missing metrics to null, and assigns parent paths such as 0.1.0. [Component verification](results/chrome/compatibility.json) loaded the unchanged production Plan into a separate Chrome test. Both modes had 10 matching node paths and nine nonzero edges. Selecting all 20 table entries verified the inspector's labels, costs, rows, loops, time and counters against raw JSON. Full app integration was outside scope.

## Controlled optimizations

Each case restored a fresh gzip image of the baseline, verified counts, index names and five table hashes, and captured estimates, detailed profiles and complete result sets separately. Only the candidate received a B-tree or rewrite. No forced plan settings. Both states used a viewer in read-only transactions. Cleanup removed the experimental index, rechecked both manifests and all hashes, and closed the copy.

The [native protocol](../definitions/protocol.json) supplied three warm-up pairs and twenty alternating measured pairs for each eligible case. Baseline first on odd pairs. Primary metric was PostgreSQL Execution Time in milliseconds from ANALYZE, BUFFERS, TIMING OFF, FORMAT JSON. It excludes build, planning, result collection and client overhead. IQR uses inclusive interpolation. Delta equals candidate minus baseline. Percent uses the baseline denominator. Negative favors candidate. Success needs full equivalence, 20 completed pairs, ≥10% change, >1 ms absolute change and ≥16 directional wins. Environment, clocks and shared host caches remain uncontrolled. Raw case files include both result bags, all individual times, counters and order.

| Case | Equal rows | Plan change | Median ms, base → candidate | IQR ms | Delta ms | Change | Wins/losses/ties | Verdict |
|---|---:|---|---|---|---:|---:|---|---|
| [A customer](results/chrome/case-A.json.gz) | 9 | Seq → bitmap heap/index | 0.6 → 0.0 | 0.1 → 0 | −0.6 | −100% by rounded clock | 20/0/0 | Inconclusive |
| [B paid](results/chrome/case-B.json.gz) | 17,600 | Seq → Seq | 1.4 → 1.3 | 0.1 → 0.025 | −0.1 | −7.14% | 11/4/5 | Inconclusive |
| [C year](results/chrome/case-C.json.gz) | 997 | Seq → bitmap heap/index | 1.5 → 0.1 | 0 → 0.1 | −1.4 | −93.33% | 20/0/0 | Measured improvement in this browser |

A built 204,800 bytes in 3.9 ms. B built 155,648 bytes in 5.5 ms, and the 88% predicate retained a sequential scan. C reused orders_date. The 2023 half-open DATE range excludes NULLs just like year extraction, with no timestamp conversion. End-to-end comparison costs including cloning, verification and cleanup were 665.2, 771.5 and 715.7 ms respectively. No write-maintenance cost was measured.

The minimum observed positive worker clock step was approximately **0.1 ms**. Fast nodes and trials frequently rounded to zero. A's apparent −100% is a timer artifact. B's wall medians were both 1.4 ms. C's measured execution ranges were 1.4–1.6 and 0–0.2 ms, with wall medians 1.6 and 0.2 ms. Its initial pass also measured a 1.4 ms reduction and 20 wins. The direction clears the gate across both runs. The exact ratio near the clock floor is unreliable. Avoid extrapolation to native PostgreSQL or ranking sub-millisecond changes.

Result collection used positional arrays and type OIDs with text parsers for exact numeric, integer and DATE values. A used OIDs 23 and 1700, B used 23, C used 23 and 1082. Unordered bags sort encoded rows with duplicate multiplicity and explicit nulls preserved. Tests cover order-sensitive comparisons, duplicated rows, NULL versus text and mismatched types. Fixed comparisons have no ORDER BY. Exact text comparison can conservatively reject semantically equal alternate encodings. Floating values and arbitrary order equivalence are unsupported. The [wrong 2022 rewrite](results/chrome/case-mismatch.json.gz) returned 976 rows versus 997 and was rejected before warm-ups or timing. These checks apply only to the captured synthetic snapshot.

## Recovery and SQL policy

The browser acknowledged `statement_timeout = '1ms'`, then completed a sum over 250,000 integers in **28.1 ms** (26.3 ms initially). PostgreSQL timeout enforcement failed this probe. The independent page watchdog remains necessary. Ordinary operations have 5 s and fixed setup, copy, hash and comparison operations have 60 s. The driver stops on browser crash or sampled aggregate RSS exceeding 3 GiB. No standard-scale copy or unbounded job queue.

A bounded sum over 1.5 million integers signaled start before dispatch. The harness invoked the Cancel button after 21.2 ms and a shortened watchdog after 21.7 ms. Each terminated the worker from the main thread. Full recreation through a successful product 42 result took **1,103.8 ms** and **1,073.7 ms**, respectively, measured from termination request. This exercised the termination path, with a 20 ms test timer. The full five-second deadline was not exercised. All transient data, experimental DDL and in-flight results are lost. In manual use the user chooses Initialize again. No persisted state to repair.

The [Supabase WASM parser](https://github.com/supabase-community/pg-parser) runs in the worker and exposes a PostgreSQL AST. The reviewed [libpg-query alternative](https://github.com/constructive-io/libpg-query-node) provides versioned WASM builds including PG18, with different loader and type integration. No benchmark of that alternative. Neither establishes PG19 parity. Keep a shared acceptance corpus with Python SQLGlot and re-evaluate a matching grammar before porting.

- ASCII input ≤8,192 bytes, lexical exclusions, one SelectStmt, at most three distinct shop relations, explicit inner joins along four known keys, selected comparison operators, aggregate functions and EXTRACT. Limits on expression count/depth and literal LIMIT. No CTEs, subqueries, SELECT INTO, locks, DDL or arbitrary functions. Only predeclared trusted operations construct schema, COPY or index SQL.
- PostgreSQL checks the original statement under a local viewer, fixed search path and read-only transaction. Four MiB work_mem is per operation. It cannot cap the whole engine. The 100-row preview does not limit profile work. Fixed comparisons are bounded by 20,000 orders at representative scale. Client-side restrictions are mutable and confer no trusted server authority.
- The invalid column reached PostgreSQL (42703), an invalid integer produced 22P02, syntax failed parsing, and the unknown table failed the allowlist before PostgreSQL. Multiple statements, writes, wrong schema, disallowed function, locking and oversize text were rejected. All ten were followed by a valid probe. Production error mapping, grammar parity and resource abuse resistance remain unverified.

## Static assets and actual browsers

| Artifact | Raw bytes | Observed gzip body, bytes |
|---|---:|---:|
| pglite.wasm | 9,465,583 | 3,430,997 |
| initdb.wasm | 299,102 | 131,442 |
| PG17 parser WASM | 1,781,351 | 353,571 |
| pglite.data runtime filesystem | 6,298,042 | 2,142,712 |
| Dataset shipped | 0 | 0 |
| All nine cold resources including HTML, styles and JS | 18,430,186 | 6,225,039 |

All scales reported 6,227,739 transfer bytes including Resource Timing header estimates. The full emitted tree, including unused parser versions and storage chunks, measured 21,537,223 bytes raw or 6,919,178 bytes when individually gzipped at level 9. The build estimate differs from the actual preview compression and resource subset.

The harness allowed only loopback paths found in the production build. There were 15, 27, 15 and 21 same-origin requests respectively for small, representative, standard and narrow, including reloads, all successful. Zero blocked or external requests. An offline browser context after readiness executed the selective query, all comparisons and mismatch rejection. Restart used local preview again. No service worker or cold disconnected reload was tested. FastAPI, native PostgreSQL, Docker and the original worker were never called or stopped.

Chrome loaded module JS and application/wasm with gzip, no COOP/COEP and crossOriginIsolated false. The data Blob loaded without an explicit MIME type. Configure a binary file response for .data and avoid HTML fallbacks. No cross-origin isolation was needed on this path. Production CSP and third-party origins were not tested. See [hosting and attribution](README.md).

Desktop Chrome ran at 1440 × 900. [390 × 844 touch emulation](results/chrome/narrow.json) on the same Mac initialized representative data in 886.4 ms after assets, executed a custom join via UI without horizontal page overflow, repeated the three-table query at a 30.3 ms median and reset via the button and driver. No physical phone tested. Firefox and Playwright WebKit were unavailable. [Safari 26.6](results/browser-availability.md) session creation timed out twice. No Safari, Firefox or mobile hardware claim.

## Final acceptance register

| Gate | Result | Basis |
|---|---|---|
| F01 Browser initialization | PASS | 884.7 ms after assets |
| F02 Custom SQL | PASS | 19 × 5 representative analyses, 30.1 ms slowest median and ten negative probes |
| F03 JSON estimate | PASS | Real nested estimated plans |
| F04 ANALYZE | PASS | Both forms, buffers and measured clock limits |
| F05 Detection | PASS | Scans, joins, sort and aggregation observed. Merge absent |
| F06 Controlled comparisons | PASS | Three complete cases with verified cleanup |
| F07 Equivalence | PASS | Typed bags, ordering tests and rejected wrong year |
| F08 Worker responsiveness | PASS | 95 consecutive analyses per desktop scale, max representative gap 66.7 ms |
| F09 Cancellation and recovery | PASS | Both forced restarts under 1.11 s. SQL timeout unreliable |
| F10 Representative dataset | PASS | 83,025 deterministic rows |
| F11 Full scale, advanced | PASS | 415,025 rows and all five archived fingerprints matched |
| F12 Visualization | PASS | Actual production graph, table and inspector exercised in isolation |
| F13 Static build | PASS | Clean lockfile build and fresh loopback browser |
| F14 Backend independence | PASS | Static-only allowlist and offline queries and comparisons |
| F15 Startup and memory | PASS | Timings, bytes, scoped heap and sampled process RSS evidence |
| F16 Mobile, advanced | PARTIAL | Desktop emulation only |
| F17 Docker preservation | PASS | Only this directory changed. No native DB access or archive writes |
| F18 Licensing | PARTIAL | Upstream terms reviewed. Parser attribution and complete embedded notices unresolved |

**16 PASS, 2 PARTIAL, 0 FAIL, 0 BLOCKED.** The blocked Safari test and failed timeout probe are recorded above. F09 permits forced worker recovery. F18 is essential, so unrestricted approval is withheld. Resolve notices and grammar coverage, validate a second engine and device memory, then reconsider the [reduced scope](INTEGRATION_ASSESSMENT.md).
