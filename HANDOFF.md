# QueryLens Phase 0 handoff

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

A single local machine, shared caches, synthetic data and one PostgreSQL version constrain transferability. No cold-cache, write-throughput or universal equivalence claims are justified. The SQL allowlist is intentionally small. SQLGlot is not a security boundary. No untrusted client should ever have access to the trusted Python coordinator or its secrets. Preserve separate processes when introducing the API. Profile artifacts retain SQL and row counts and are safe here only because the inputs are synthetic. The first approved follow-up is the small analysis path in [ROADMAP.md](ROADMAP.md). Wait for explicit approval.
