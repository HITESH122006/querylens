# QueryLens handoff

## Phase 5A.1 user acceptance · 20 December 2026

**GO for separately authorized Phase 5B.1 work. NO-GO for public release. Keep public experiments disabled.** See the [QA report](docs/QA_REPORT.md), [reproduction steps](TESTING.md#phase-5a1-user-acceptance) and [measured pairs](docs/verification/phase5a1/trials.csv).

The clean QA branch began at the Phase 5A merge `144f376`. Changes in `6b7398a` and `58d7fe3` address keyboard cancellation, narrow layouts, empty SQL and proxy outages. Commit `06244b2` adds reusable Chrome checks and corrects the deletion test. All 311 existing tests and three added tests passed. The three archived audits, static checks and production build passed.

All six pages ran locally and over private HTTPS. Chrome checked eight examples, 24 independently compared custom profiles, four candidate families and six local viewport sizes. The service gate stayed off throughout the hosted rehearsal. The gateway and temporary preview are stopped. The original local production-origin API, worker, database and named history volume are restored. All standard fingerprints matched and history returned to its initial empty state.

Safari WebDriver was unavailable. Physical touch, screen readers, native printing and remote CI remain unverified here. No push, merge, public deployment or Phase 5B implementation. Earlier gate registers below are historical.

## Phase 5A release verification · 19 December 2026

**GO for separately authorized Phase 5B preparation. NO-GO for public exposure. Keep public experiments disabled.** Branch `feature/phase-5a-release-verification` began at develop merge 175abd8 (Phase 4 PR #5, both CI checks passed per the supplied checkpoint). The 91 earlier gates are historical. This pass adds 17 local verification gates. No Phase 5A remote CI result, purchase, push, deployment or merge is claimed.

[Exact commands and counts](TESTING.md#phase-5a-release-verification) · [Security and dependency findings](docs/SECURITY.md) · [Sizing, traffic and frontend](docs/PERFORMANCE.md) · [Operations and rollback](docs/OPERATIONS.md) · [Filtered evidence](docs/verification/phase5a/)

| Gate | Status | Evidence |
|---|---|---|
| P5A-01 | PASS | All 306 existing tests plus five gate regressions passed. Three archive audits and language checks passed. |
| P5A-02 | PASS | Independent reader denials and read-only tests. Hosted ports, networks, mounts and credentials inspected. |
| P5A-03 | PASS | Visitor tests and two Chrome contexts denied cross-owner access. |
| P5A-04 | PASS | Request, response, SQL, spill, timeout and admission tests. Docker limits inspected. |
| P5A-05 | PASS | 1, 2, 5 and paced 10 visitor groups measured in A, B and C. |
| P5A-06 | PASS | 135 successes, 27 busy, zero rate-limit or unexpected workload failures. Quota tests exercised the separate rate-limit code. |
| P5A-07 | PASS | All 24 pre/post readiness checks passed. Four healthy containers after each workload. |
| P5A-08 | PASS | Queue cancellation, active interruption, timeout, cleanup, refresh and corrected restart verified. |
| P5A-09 | PASS | Standard manifests, ordered checksums, indexes and live catalog equality verified after workloads and restoration. |
| P5A-10 | PASS | Sampled cgroups, CPU throttling, disk, temporary counters, clone and index measurements retained. |
| P5A-11 | PASS | Profile B estimated minimum for private analysis-only host validation. No cloud guarantee. |
| P5A-12 | PASS | Both lock audits, separate pip advisories, license inventory and packaged notices documented. Installer remediation pending. |
| P5A-13 | PASS | Production build, six routes, responsive Chrome, browser refresh, exports and disabled and enabled HTTPS checks. |
| P5A-14 | PASS | Startup, shutdown, backup, recovery and rollback procedures documented. Restore rehearsal pending. |
| P5A-15 | PASS | Reviewed changed files, ignored secrets and saved history. No private records included. |
| P5A-16 | PASS | Public deployment requirements and outstanding risks listed in the security review. |
| P5A-17 | PASS | Verified disabled hosted capability and 403 before and after private enablement. Gateway removed afterward. |

Proposed private starting host is 2 vCPU, 4 GiB RAM, 40 GiB SSD, with B limits. Five simultaneous requests overflow the two-slot policy. Resolve build-tool advisories, host/network controls, backup validation, TLS, monitoring, release image and independent security review before public use. The local production-origin API and existing Vite preview are restored. The earlier sections describe historical states.

## Historical Phase 4 acceptance · 19 December 2026

**GO for a separately authorized Phase 5 security and load review. NO-GO for public exposure or enabling experiments for visitors.** The 23 Phase 4 criteria passed in the local and loopback HTTPS environments. This is a local release candidate. Phase 4 hosted CI has not run. Nothing has been pushed or deployed.

Branch `feature/phase-4-live-platform` starts at `f7fefbd`. The prior [PR #4](https://github.com/HITESH122006/querylens/actions/runs/50485607774) and [develop merge](https://github.com/HITESH122006/querylens/actions/runs/50500782017) checks passed. Local implementation commits are `5debdcd` for the service and gateway, `55f0527` for mount isolation and additional checks, and `8bb9694` for browser functionality. See [startup](README.md), [deployment and limitations](docs/DEPLOYMENT.md), [full commands](TESTING.md#phase-4-verification), [browser and test output](docs/verification/phase4/checks.txt) and [the API contract](docs/API.md).

| Criterion | Result | Evidence |
|---|---|---|
| P4-01 | PASS | All 273 original cases retained within 306 passing tests, all three archive audits and Phase 3 Chrome workflow passed. |
| P4-02 | PASS | SQLite migrated on first access. Exports matched after API restart and container recreation. |
| P4-03 | PASS | Explicit ID-only saves verified for estimates, actuals and terminal jobs. Forged metrics and premature saves rejected. |
| P4-04 | PASS | Chrome reopened saved results, filtered by type, outcome and SQL, confirmed deletion and checked missing records. |
| P4-05 | PASS | Two isolated profiles, private browser copies, absent hosted routes, verified temporary mount. |
| P4-06 | PASS | Live refresh recovered preparing and completed states in both enabled profiles. Exactly one POST. |
| P4-07 | PASS | Expiry tests, unknown-ID recovery, real worker restart with 404 and saved copy retained. |
| P4-08 | PASS | [Analysis](docs/verification/phase4/analysis.json) and [experiment](docs/verification/phase4/experiment.json) distinguish costs, measurements, equivalence and provenance. Negative outcomes tested. |
| P4-09 | PASS | Downloaded JSON evidence deep-equal to live responses. Raw samples and nulls retained. |
| P4-10 | PASS | Chrome A4 PDFs rendered and visually inspected. Trial entries for both variants present through pair 20. |
| P4-11 | PASS | Custom three-column SELECT validated and executed on PostgreSQL 17.12 with the gate on and off. |
| P4-12 | PASS | Same-origin API calls through Vite and Nginx, private API port in hosted profile. |
| P4-13 | PASS | Secure cookie flags, host, origin, session expiry, analysis ownership and candidate issuance tested. |
| P4-14 | PASS | Independent visitor received 404 on job retrieval and cancellation. Owner completed the run. |
| P4-15 | PASS | Visitor and global windows, capacity, API admission, shared 1+2 worker queue, polling and cancellation tested. |
| P4-16 | PASS | Independent denial tests, restricted reader and fixed targets. Socket-only PostgreSQL, worker and secret separation inspected. |
| P4-17 | PASS | Gate-off start returned 403 with real analysis and archive available. Explicit private enablement completed 40 trials. |
| P4-18 | PASS | Gateway health, certificate check, internal bridge, runtime mounts and sole loopback publication verified. |
| P4-19 | PASS | Cancellation, timeout, failed trial, post-DDL failure and orphan recovery. Final three manifests and clone catalogs matched. |
| P4-20 | PASS | All six pages exercised locally and in hosted rehearsal, including saved detail views and recorded examples. |
| P4-21 | PASS | 191 feasibility, 61 API, 16 worker, 36 frontend and 2 live. Ruff, mypy, ESLint, Prettier, tsc and production build passed. |
| P4-22 | PASS | Chrome 1440 and 390 px in both profiles, additional 820 px Phase 3 regression. [Phone filters](docs/verification/phase4/history390.png) and [monitor](docs/verification/phase4/lab390.png). |
| P4-23 | PASS | Architecture, decisions, requirements, roadmap, development log, benchmarks, API contract, testing, runbook and handoff updated. |

The original 68 gates are historical checkpoints. The branch preserves all Phase 0 and Phase 2 measurements. Browser copies are mutable, sessions and worker state are volatile, and an interrupted response can leave an untracked bounded job. A deployment decision still requires independent review of public SQL hazards, resource consumption, TLS and proxy trust, disk limits, monitoring, abuse controls and operational recovery. The proposed starting host is 4 vCPU, 8 GiB RAM and 40 GiB SSD. No real public traffic, cross-engine browser testing or sustained load evidence exists.

## Historical Phase 3 acceptance · 19 December 2026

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
