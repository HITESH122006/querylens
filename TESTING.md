# Verification and reproduction

Run on a local Docker installation with Linux containers and Compose. The host shell uses OpenSSL for secret generation. The first build needs access to Docker Hub and PyPI. The database and Phase 0 clients have no runtime networking. Only the Phase 1 HTTP container joins a dedicated bridge. Run commands at the repository root.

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

[GitHub Actions](.github/workflows/phase0.yml) runs the same check on push and pull request, then removes disposable volumes. Phase 0 hosted runs succeeded on the feature push, [PR #1](https://github.com/HITESH122006/querylens/actions/runs/50450070797) and develop merge. The extended Phase 1 workflow still needs a hosted run. Strict timing evidence comes only from the Mac.

## Phase 1 verification without regeneration

Use the [startup prerequisites](README.md) and an existing standard volume. If this is a new lab, follow the one-time standard initialization in the README first. The integration suite recreates the disposable candidate during one isolation test. Stop concurrent work and the API before running the Phase 0 suite. No command here reruns performance trials.

```sh
docker compose stop api
scripts/setup.sh
scripts/lab -m pytest -q -s
scripts/lab -m feasibility.audit native
scripts/lab -m feasibility.audit verified
scripts/api
scripts/check-api
npm --prefix frontend ci
npm --prefix frontend run lint
npm --prefix frontend test
npm --prefix frontend run test:live
npm --prefix frontend run build
npm --prefix frontend audit
curl -fsS http://127.0.0.1:8000/api/v1/readiness
docker compose ps
```

The default Pytest selection remains the original 191 cases. `scripts/check-api` runs Ruff lint and format checks, mypy on the app and Pytest on backend/tests under the same restricted service configuration. These tests need the standard baseline, reader secret and fresh startup catalog. They exercise the real server for validation, plan metrics, all four rules, disconnect, timeout, cleanup and recovery. A simulated provider failure checks redaction. Other cases cover request boundaries, rejected SQL, capacity, a stale catalog and response bounds.

Vitest uses jsdom with a test editor adapter for the component suite. The separate live test uses the real TypeScript HTTP client and running loopback API. The build includes `tsc --noEmit`. For a manual browser check run `npm --prefix frontend run dev`, open the [workbench](http://127.0.0.1:5173/workbench) and check the following.

1. Validate Order details and estimate it. Check that measured metrics show dashes. Run actual and compare the tree with Raw JSON. Select the orders scan and inspect rows per loop, buffers and filter.
2. Run Selective scan, Existing index, Broad filter and Correlated filters. Look for SCAN01, DUP01, BROAD01 and CARD01 respectively on standard data. Verify that findings say untested. Ordered limit should have none.
3. Validate `SELECT missing_column FROM orders`. Check for a failed PostgreSQL check. Try `DELETE FROM orders` and check that policy skips PostgreSQL.
4. Run `SELECT count(*) FROM order_items a JOIN order_items b ON a.quantity=b.quantity` in actual mode. Expect timeout after about five seconds. Verify the next normal query succeeds.
5. Open Schema Explorer, inspect orders and follow the customer_id foreign key. Resize the workbench and verify all nodes remain reachable.

Local results on 19 December 2026 were 191 Phase 0 tests, 28 backend tests, seven frontend component tests and one live frontend test passing. Both archive audits, Ruff, mypy, ESLint, TypeScript, Vite and a clean npm install passed. npm audit reported zero vulnerabilities. The test client emitted a Starlette httpx deprecation warning. Vite reported a large lazy Monaco chunk. Neither warning failed the build. Hosted results for the extended workflow remain pending.

The local production-mode check accepted the preview origin and returned 403 for the development origin. To reproduce, run the following from the initialized repository.

```sh
QUERYLENS_ENV=production scripts/api
curl -i -H 'Origin: http://127.0.0.1:4173' http://127.0.0.1:8000/api/v1/readiness
curl -i -H 'Origin: http://127.0.0.1:5173' http://127.0.0.1:8000/api/v1/datasets
scripts/api
```
