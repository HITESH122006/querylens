# QueryLens handoff

## Phase 3 acceptance · 19 December 2026

**GO for Phase 4 planning after Phase 3 review and hosted CI.** All 17 local criteria passed on `feature/phase-3-frontend`. The base is develop f63961c, containing 739e7ce from PR #3. Hosted [PR](https://github.com/HITESH122006/querylens/actions/runs/50481663178) and [merge](https://github.com/HITESH122006/querylens/actions/runs/50483641777) checks passed for Phase 2. Phase 3 has no hosted result yet.

| Gate | Result | Local evidence |
|---|---|---|
| P3-01 | PASS | All 259 earlier tests and all three saved-evidence audits passed. |
| P3-02 | PASS | Shared dark navigation, typography, status indicators, keyboard focus and responsive controls. |
| P3-03 | PASS | Overview checks API and reader, five tables and 415,025 exact rows on standard. |
| P3-04 | PASS | Monaco editing, examples, validation, estimate, actual, cancellation, copy and review. |
| P3-05 | PASS | Normalized tree edges, branch folding, refit and table paths tested. |
| P3-06 | PASS | Separate costs, per-loop values, conditions, filtered rows, inclusive blocks and unknown values. |
| P3-07 | PASS | Catalog-backed search, column types, keys, nulls, ordered indexes and row counts. |
| P3-08 | PASS | Five tables, four FK edges, column handles and accessible links. |
| P3-09 | PASS | Approved proposals, live progress, cancellation, verification and cleanup. |
| P3-10 | PASS | Recharts uses summary and sample data. Raw trial rows and incomplete measurements tested. |
| P3-11 | PASS | Independent desktop panes and selectable stacked views, operator and root comparisons. |
| P3-12 | PASS | Recorded faster mismatch and inconclusive broad-filter fixtures verified. |
| P3-13 | PASS | Late responses, interrupted requests, expired IDs, retry and active navigation tested. |
| P3-14 | PASS | Production Chrome checks at 1440, 820 and 390 pixels with no page overflow. |
| P3-15 | PASS | Local Vite build, four active routes, refresh and example deep links. |
| P3-16 | PASS | 273 automated tests, ESLint, TypeScript, Ruff, format, mypy and browser script. |
| P3-17 | PASS | Startup, requirements, architecture, roadmap, log, decisions, tests and handoff updated. |

Open [the production workbench](http://127.0.0.1:4173/workbench) after [startup](README.md). Try Selective scan → Run actual → Recommendations → Review in Optimization Lab → Start experiment. Check equivalence before timing. The [verification guide](TESTING.md#phase-3-production-browser-verification) includes commands and limitations. The [recorded evidence](BENCHMARKS.md) is unchanged.

The browser keeps one tracked job in memory. Leaving the route preserves polling. Reloading loses that context without cancelling the job. The catalog is a startup snapshot, and local timings depend on cache and host load. Chrome viewport coverage does not establish physical device or cross-browser behavior. Keep the API on loopback. Persistent history and reports remain deferred.

## Historical Phase 2 acceptance · 19 December 2026

**GO for Phase 3 after review and hosted Phase 2 CI.** All 18 local gates passed on `feature/phase-2-optimization-engine`, based on develop 07f628f. Phase 1 PR and merge CI were verified. No Phase 2 push, hosted result, merge or Phase 3 implementation is claimed.

| Gate | Local result | Evidence |
|---|---|---|
| P2-01 | PASS | 227 prior tests retained, 32 additional tests and three evidence audits passed. |
| P2-02 | PASS | Actual restricted profiles produce eligible candidates and diagnostic exclusions. |
| P2-03 | PASS | Closed key registry, quoted identifiers and rejected untrusted DDL. |
| P2-04 | PASS | API has only reader credentials. Worker and PostgreSQL have no network. |
| P2-05 | PASS | Queued, active and terminal stages, UTC timestamps and actual trial counts verified. |
| P2-06 | PASS | Three warm-ups and 20 alternating pairs per completed case. |
| P2-07 | PASS | Saved statistics recomputed from individual execution times. |
| P2-08 | PASS | Estimated and measured plans, full raw JSON and normalized nodes. |
| P2-09 | PASS | Typed bounded multisets, ordered case F and DATE EXCEPT ALL passed. |
| P2-10 | PASS | 4,862 versus 4,835 rows rejected despite 20 faster trials. |
| P2-11 | PASS | Paid status control was inconclusive with 14 wins. |
| P2-12 | PASS | Original standard digests, index definitions and live catalogs verified. |
| P2-13 | PASS | Active cancel and shortened test deadline interrupted PostgreSQL with 57014. |
| P2-14 | PASS | Cleanup after completion, faults, cancellation, timeout and worker restart. |
| P2-15 | PASS | One active, two waiting, excess rejected, analysis excluded and size limits enforced. |
| P2-16 | PASS | Built browser preview displayed the real API comparison, trial blocks and plan change. |
| P2-17 | PASS | 259 tests, Ruff, mypy, ESLint, TypeScript and Vite passed locally. |
| P2-18 | PASS | Startup, trust model, contract, verification, results and handoff updated. |

Use the [startup instructions](README.md), [API contract](docs/API.md), [verification guide](TESTING.md) and [measured evidence](BENCHMARKS.md#phase-2-integration-measurements). Stop both services for offline administration. Job state is volatile and only the lab fixtures are supported. Independent timings vary with cache state and machine load. The next review should check hosted CI and the narrow candidate scope before any Phase 3 work.

## Historical Phase 1 acceptance · 19 December 2026

**GO for Phase 2 planning after review.** All 16 local criteria passed. The branch is `feature/phase-1-query-analysis` based on `develop` at 8839011. Phase 0 at 7591f5e was already merged via [PR #1](https://github.com/HITESH122006/querylens/pull/1). The Phase 0 hosted feature, PR and merge runs succeeded. The Phase 1 commits are local. Verify the extended hosted workflow and obtain approval before merging. Phase 2 has not started.

| Gate | Local result | Evidence |
|---|---|---|
| P1-01 | PASS | 191 original tests and both saved-evidence audits passed. |
| P1-02 | PASS | Uvicorn, loopback health and real reader readiness succeeded. |
| P1-03 | PASS | Seven OpenAPI paths exercised in [API tests](backend/tests/test_api.py). |
| P1-04 | PASS | Policy rejects prohibited SQL before opening a session. PostgreSQL rejects missing columns. |
| P1-05 | PASS | Estimated and actual PostgreSQL JSON returned through the HTTP client. |
| P1-06 | PASS | Startup export read five baseline tables and 415,025 rows. Browser verified types, FK and index definitions. |
| P1-07 | PASS | Real profiles emitted SCAN01, DUP01, BROAD01 and CARD01 with evidence and unverified status. |
| P1-08 | PASS | Browser and [live client](frontend/tests/client.live.ts) submitted SQL and displayed or inspected results. |
| P1-09 | PASS | Raw child order and parent IDs checked recursively. Browser showed five nodes and four edges for Order details. |
| P1-10 | PASS | Browser showed 24 estimated and 27 actual root rows. Dashes represent missing metrics. |
| P1-11 | PASS | Real five-second timeout, disconnect and recovery. Simulated unavailability and semantic errors tested. |
| P1-12 | PASS | Database network mode none, no TCP listener, restricted reader, no API admin mount. Baseline matched the saved manifest. |
| P1-13 | PASS | 28 backend, seven frontend and one live client test passed. |
| P1-14 | PASS | ESLint, TypeScript, Vite, Ruff and mypy passed. Built preview exercised in browser. |
| P1-15 | PASS | Private lab files, generated metadata, dependency directory and build output excluded from Git. |
| P1-16 | PASS | [Startup](README.md), [contract](docs/API.md), [security boundary](ARCHITECTURE.md) and [verification](TESTING.md) updated. |

Only one synthetic scale is active. Catalog metadata is refreshed by `scripts/api`. Use the standard volume for acceptance. The opening query estimates automatically. There is no persistent history, public execution, live schema watcher, automatic rewrite, index API or optimization orchestration. Treat measured times as observations from one local profile. The frozen performance evidence remains in [BENCHMARKS.md](BENCHMARKS.md).

## Historical Phase 0 checkpoint before push

**GO for production development after explicit approval.** Phase 0 is complete locally. No Phase 1 code has been started. This decision does not establish production readiness or safety for public SQL execution.

The branch is feature/phase-0-feasibility. Local develop and main remain at edccbaa. Key implementation commits are 91e1d0d for lab and protocol, b8cb175 for execution and first evidence, and 10a7f86 for hardening, CI and confirmatory evidence. Nothing was pushed. Use `git status -sb` and `git log -5 --oneline` to inspect the current checkout.

## Resume

Read [requirements](REQUIREMENTS.md), [architecture](ARCHITECTURE.md) and [decisions](DECISIONS.md) before changing SQL scope. See [the recorded outcomes](BENCHMARKS.md) for every session and [testing](TESTING.md) for commands. The Mac needs Docker Desktop running. No host Python package installation is necessary. Run `scripts/setup.sh` and `scripts/lab -m feasibility.audit verified` to inspect evidence. Run `scripts/check.sh` to rebuild private fixtures and rerun the suite. Use a new prefix for additional batches. Do not overwrite the archived results. The original F recommendation metadata predates the early-stop fix.

## Acceptance register

All statuses refer to observed local runs on 19 December 2026. The [results directory](experiments/results/) contains two independently generated manifests per scale, six gzip JSON sessions, two resource traces and the [test transcript](experiments/results/verification.txt).

| Gate | Status | Evidence |
|---|---|---|
| G01 | PASS | Python container reported aarch64, server identified PostgreSQL 17.12 on aarch64 and reader queries succeeded. |
| G02 | PASS | [Small](experiments/results/small.json) and [standard](experiments/results/standard.json) each contain two identical builds. All five counts and sorted data digests matched source and clones. |
| G03 | PASS | 32 supported and 42 prohibited fixtures classified, plus all supported inputs planned on the server. |
| G04 | PASS | Both variants of A–F have estimated, profiled and repeated JSON plans in every session. |
| G05 | PASS | Recursive path, nullable metric and per-loop tests passed. Re-normalization matched all 72 saved profiles across both batches. |
| G06 | PASS | Live sequential, bitmap, index and index-only access, hash join and nested loop. Additional coverage fixtures include merge join. |
| G07 | PASS | Independent cases cover SCAN01, DUP01, BROAD01 and CARD01 with negative controls. |
| G08 | PASS | A, C, D and F met all thresholds in every session with 20 paired wins each. |
| G09 | PASS | B stayed inconclusive in both directions. E was also inconclusive. |
| G10 | PASS | All 17 parameterized comparisons plus boundary, EXCEPT ALL and exhaustion checks passed. |
| G11 | PASS | Policy regressions, 14 direct permission denials, database grants and reader-only smoke check passed. |
| G12 | PASS | Timeout at 5.006 s and cancel at 0.211 s, SQLSTATE 57014, rollback, same connection and fresh connection healthy. Lock and disk spill controls passed. |
| G13 | PASS | Baseline index definitions and data fingerprints unchanged after every case. Candidate contents matched. Real isolated DDL test passed. |
| G14 | PASS | Three native and three verified independent client sessions. Both saved-trial audits passed, 720 measured pairs total. |
| G15 | PASS | Standard runs completed under 2 CPU / 2 GiB DB and 1 CPU / 768 MiB runner limits. [Sampled resources](experiments/results/verified-resources.tsv) and case durations retained. |
| G16 | PASS | Setup and regeneration repeated, second three-session batch executed, both archives reproduced their summaries with the documented audit. |
| G17 | PASS | 108 unit and 83 integration tests passed, zero skipped or failed. Hosted CI configured, no hosted result claimed. |

## Remaining risks and next action

A single local machine, shared caches, synthetic data and one PostgreSQL version constrain transferability. No cold-cache, write-throughput or universal equivalence claims are justified. The SQL allowlist is intentionally small. SQLGlot is not a security boundary. No untrusted client should ever have access to the trusted Python coordinator or its secrets. Preserve separate processes when introducing the API. Profile artifacts retain SQL and row counts and are safe here only because the inputs are synthetic. The Phase 1 implementation preserves that separation.
