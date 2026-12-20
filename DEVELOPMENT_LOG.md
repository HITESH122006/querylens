# Phase 0 development record

## 19 December 2026

1. Started from clean main at edccbaa, tracking origin/main. Created local develop at that base and feature/phase-0-feasibility from develop. The initial repository contained a README, MIT license and Python ignore rules. Preserved them and expanded the README and ignore rules.
2. Inspected macOS 26.6, arm64 M5, 16 GiB memory, disk and Docker. The system Python was 3.9.6. Chose a pinned Python 3.12 container and verified both official images were arm64. Left existing unrelated containers untouched.
3. Created the socket-only lab, cloned synthetic databases and independently regenerated both scales. Revoking default catalog function access initially broke the implicit conversions for EXTRACT and LIMIT. Added the required numeric and integer conversions and verified all cases through the reader. Committed the protocol and generation evidence in 91e1d0d before measured trials.
4. Implemented policy, JSON plans, four rules, bounded typed comparison, the DATE rewrite and the paired trial runner. Restored default JIT before performance runs. The native batch completed three sessions with four improving cases and two inconclusive controls. The first complete Pytest run passed 180 tests. See b8cb175.
5. An audit identified a false cardinality warning for F because LIMIT stopped child execution early. Excluded limited queries from that heuristic, tightened LEFT JOIN checks and collection guards, added tests, CI and a saved-plan audit. No recorded measurement was edited and no performance threshold changed.
6. Ran scripts/check.sh with another independent rebuild, followed by scripts/experiments.sh verified. All 191 tests passed. Recomputed both batches from the raw plans. B moved from small slowdowns to small speedups, and E varied in direction. Both remained inconclusive. See 10a7f86 and the [benchmark record](BENCHMARKS.md).
7. Completed repository documentation and local gate review. No remote branch, deployment, merge or production feature was created.

## Phase 1 · 19 December 2026

1. Verified the clean feature/phase-1-query-analysis branch already started from 8839011, the develop merge of [PR #1](https://github.com/HITESH122006/querylens/pull/1). GitHub reported successful Phase 0 feature push, pull request and merge runs. Reused the standard volume and audited both saved batches. No dataset rebuild or new performance trials.
2. Added the trusted PostgreSQL catalog export, read-only API container, seven Pydantic routes and shared analysis path in b208344. Docker Desktop did not forward the port from an internal bridge. A dedicated API bridge with loopback publication fixed connectivity. Verified the DB stayed socket-only.
3. Added the React workbench, live schema explorer, examples, local Monaco worker, recursive plan layout and frontend tests in 60a57dd. Browser testing caught a tree that stayed off-center after a viewport change. Added refitting and confirmed the full tree at 390 pixels.
4. Ran the API as the invoking numeric user, verified cancellation with an ASGI disconnect and a real PostgreSQL statement, tested stale catalogs, response sizes and browser-visible capacity errors and extended CI in 5a3f0b6. Verified the baseline against the stored standard manifest including all hashes and indexes.
5. Confirmed validation, actual execution, node inspection, SCAN01, foreign-key navigation, missing-column feedback, timeout and recovery in a browser. See [testing](TESTING.md) for counts and [handoff](HANDOFF.md) for the local decision. No Phase 1 push, merge or Phase 2 work was performed.

## Phase 2 · 19 December 2026

1. Verified Phase 1 b6ae0da merged to develop at 07f628f. GitHub reported successful [PR #2](https://github.com/HITESH122006/querylens/actions/runs/50452625093) and [merge](https://github.com/HITESH122006/querylens/actions/runs/50452796836) runs. Started on the clean requested branch. Reused the initialized standard volume.
2. Documented the worker boundary before changing Compose. Reused the original algorithms and added candidate approval, fresh catalog and digest checks, private coordination, lifecycle, interruption and recovery tests in 97f233b.
3. Saved [HTTP and test evidence](experiments/results/phase2/) in d724f7d. A and C improved, B was inconclusive and the faster wrong-year substitution failed equivalence. Kept interrupt evidence separately.
4. Connected candidate review, polling, cancellation, plan inspection and trial tables in 0a98fcc. Verified a complete run in the built browser preview. Confirmed real worker restart recovery with a leftover candidate index. Added a deterministic evidence audit to CI. See [testing](TESTING.md) for the full local verification.

## Phase 3 · 19 December 2026

1. Started from the clean requested branch at f63961c, the develop merge of 739e7ce through PR #3. Verified successful feature, [PR](https://github.com/HITESH122006/querylens/actions/runs/50481663178) and [merge](https://github.com/HITESH122006/querylens/actions/runs/50483641777) workflows. Reused the standard volume. The independent suite and all three saved evidence audits passed before starting the production-origin services.
2. Implemented the dark workspace, shared connection state, example links, SQL controls, independent plan views, catalog graph, measured charts and navigation-safe Lab monitoring in f6065a4. No server, worker, benchmark or classification changes.
3. Added 14 frontend cases and local production browser automation in 7f53848. Chrome screenshots led to moving the fold button off the graph, wrapping phone schema metadata and labeling short median bars. Checked all three widths again with live experiments and explicit cancellation. See [verification](TESTING.md#phase-3-production-browser-verification).
4. Recorded the local acceptance decision and remaining limitations. Phase 3 is local. No push, hosted Phase 3 result, deployment or Phase 4 work.

## Phase 4 · 19 December 2026

1. Started clean on `feature/phase-4-live-platform` at f7fefbd. Verified GitHub Actions success for [PR #4](https://github.com/HITESH122006/querylens/actions/runs/50485607774) on 96e9999 and [the develop merge](https://github.com/HITESH122006/querylens/actions/runs/50500782017). Reused the existing standard volume. No generation or new Phase 0 batches.
2. Added session ownership, rolling limits, server provenance, explicit SQLite history, graceful worker shutdown and the private HTTPS overlay in 5debdcd. Switched the frontend to same-origin calls with Vite proxying locally. Extended the API path-count assertion and browser request expectations to cover the new contract.
3. Verified exports against actual responses, restarted the worker and API, recreated the API container and compared the two retained records with the downloads. Deleted only the test saves. Inspected Chrome A4 output and fixed the phone filter layout. A blocked inline font in the rehearsal led to separate Vite assets.
4. The first hosted switch exposed a discrepancy between Compose configuration and runtime mounts. The SQLite endpoints were absent but Docker had carried the local history volume forward. Fixed the transition and startup checks in 55f0527. Verified actual tmpfs and private networking with the gate both enabled and disabled. Restored the named local history mount on returning to local operation.
5. Integrated the six pages, storage repositories, archive, recovery and exports in 8bb9694. The [verification record](TESTING.md#phase-4-verification) covers 306 tests and local browser checks. Preserved the original benchmark records and added separate, clearly attributed rehearsal evidence. No push, public deployment or Phase 5 work.

## Phase 5A.1 · 20 December 2026

1. Verified the clean QA branch at 144f376 and recorded a 15-gate checklist before Chrome UAT. Reused the standard volume and compared pre/post manifests, catalogs and history. No generation or repeated Phase 0 performance study.
2. Reproduced keyboard focus loss on a running query. Fixed Escape handling after button submission in 6b7398a. Corrected narrow editor and report layouts, empty-state guidance and proxy outage feedback in 58d7fe3.
3. Added the serial browser suite and filtered [trial timings](docs/verification/phase5a1/trials.csv) in 06244b2. Checked all eight examples, 24 independently profiled custom queries, four candidate families and 36 local screen configurations. Fixed a premature deletion assertion exposed by hosted reload.
4. Passed 314 automated tests, three archived audits, static checks, build and browser runs. Confirmed private HTTPS isolation with experiments disabled and restored local services. [Acceptance report](docs/QA_REPORT.md) records the limits and decision. No push, merge, deployment or Phase 5B implementation.
