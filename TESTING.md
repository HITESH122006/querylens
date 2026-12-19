# Verification and reproduction

Run on a local Docker installation with Linux containers and Compose. The host shell uses OpenSSL for secret generation. The first build needs access to Docker Hub and PyPI. Runtime containers have no network access. Run commands at the repository root.

| Purpose | Command |
|---|---|
| Initialize secrets, build and start a healthy server | `scripts/setup.sh` |
| Rebuild small data and compare two generations | `scripts/lab -m feasibility.datasets.generator small --verify` |
| Rebuild standard data and compare two generations | `scripts/lab -m feasibility.datasets.generator standard --verify` |
| Rebuild both and save both manifests, leaving standard active | `scripts/datasets.sh` |
| Unit tests | `scripts/lab -m pytest -q -m 'not integration'` |
| Server-backed tests after standard generation | `scripts/lab -m pytest -q -s -m integration` |
| Complete deterministic check from scratch | `scripts/check.sh` |
| Three local sessions and resource samples | `scripts/experiments.sh repeat1` |
| Recompute that batch from raw plans | `scripts/lab -m feasibility.audit repeat1` |
| Verify committed sessions | `scripts/lab -m feasibility.audit native` and `scripts/lab -m feasibility.audit verified` |
| Stop and restart with data intact | `docker compose stop db` then `docker compose up -d --wait db` |
| Remove only disposable Compose lab data | `docker compose down --volumes` |

Each generator invocation replaces source, baseline and candidate in the private cluster. The experiment script refuses an existing prefix. Keep the generated secrets in .lab while the volume exists. If credentials are lost, remove the disposable lab volumes before running the complete check. Do not point the scripts at another database. Python is run without optimization so evidence assertions execute.

## Actual local verification

The final [filtered Pytest output](experiments/results/verification.txt) preserves test names, outcomes, cancellation timings and suite counts. The two complementary selections passed 108 unit and 83 integration tests, 191 total, zero skipped. Each selection deselects the other group. The additional reader-only smoke check verified that the admin secret was absent and 100,000 orders were readable.

- Policy passed 32 supported and 42 rejected corpus entries. Every supported entry was also explained by PostgreSQL. A policy-eligible nonexistent column was rejected by PostgreSQL. There are separate LEFT JOIN and rewrite regressions.
- Plan fixtures cover unknown nodes, recursive IDs, per-loop values, nullable metrics and operator recognition including merge join and aggregates. These fixtures provide coverage only. Live profiles show hash join and nested loop without planner overrides.
- Unit tests exercise SCAN01, DUP01, BROAD01 and CARD01 including exclusions, early-stop handling, improvement and regression boundaries, incomplete trials and equivalence prerequisites.
- G covers 17 parameterized pairs, including duplicate removal, missing NULLs, changed order, incompatible schemas, unsupported types and nondeterminism. Separate tests cover real row and byte exhaustion, tightened bounds, NULL and year boundaries and both directions of EXCEPT ALL. A trusted candidate fixture rolls back its boundary-date changes.
- H bypasses the validator for 14 direct permission denials in deliberately writable transactions. Additional checks cover database access, read-only behavior, unknown targets, unsafe index keys, exclusive execution, a 500 ms lock timeout and a real 32 MiB spill failure. The spill test alone reduces work memory and disables parallel gathering to exercise the per-process quota. The 5 s server timeout fired at 5.006 s and explicit cancellation at 0.211 s with SQLSTATE 57014. The same connection worked after rollback and a new connection succeeded.
- Real candidate DDL was followed by comparison of baseline index definitions and ordered data checksums. Both experiment batches passed the saved-evidence audit. No CI assertion requires a local speedup.

[GitHub Actions](.github/workflows/phase0.yml) runs the same check on push and pull request, then removes disposable volumes. Hosted execution has not been observed. Strict timing evidence comes only from the Mac.
