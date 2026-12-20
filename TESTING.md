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

Use the [startup prerequisites](README.md) and an existing standard volume. If this is a new lab, follow the one-time standard initialization in the README first. The integration suite recreates the disposable candidate during one isolation test. Stop concurrent work, the API and worker before running the Phase 0 suite. No command here reruns performance trials.

```sh
docker compose stop api worker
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

## Phase 2 verification on an initialized standard volume

Run from the repository root, with no other lab tasks active. This path uses the existing data. It does not invoke the generator or repeat the six Phase 0 sessions.

```sh
docker compose stop api worker
scripts/lab -m pytest -q -s
scripts/lab -m feasibility.audit native
scripts/lab -m feasibility.audit verified
scripts/lab -m feasibility.audit_phase2
scripts/api
scripts/check-api
npm --prefix frontend run lint
npm --prefix frontend test
npm --prefix frontend run build
npm --prefix frontend run test:live
docker compose ps
curl -fsS http://127.0.0.1:8000/api/v1/readiness
```

For fresh A, B, C and cancellation captures run `python3 scripts/verify-experiments.py .lab/new-run` with a new directory name. It only contacts the fixed loopback API. The first local capture used `experiments/results/phase2`. Use `docker compose exec -T -e CAPTURE_PHASE2=1 worker python -m pytest -q backend/worker` on a fresh worker to retain the mismatch and interrupt records under its private /tmp. Read them with `docker compose exec -T worker cat /tmp/different.json`, substituting active_cancel.json or timeout.json as needed. The test fixture runs the production FastAPI application through TestClient and a temporary Unix socket with isolated worker substitutions. There is no client-selectable test mode.

On 19 December 2026 all 259 tests passed locally. The breakdown was 191 Phase 0, 39 restricted API, 16 trusted worker, 11 frontend components and two live TypeScript client tests. All three archived-evidence audits passed. Ruff, format checks, mypy, ESLint, TypeScript and the production Vite build passed. Starlette warned about TestClient's httpx integration and Vite warned about the large lazy Monaco chunk. The [workflow](.github/workflows/phase0.yml) runs the expanded checks without requiring runner speedups. Hosted Phase 2 results are pending.

- The independent Phase 0 suite bypassed SQL policy for permission denials. PostgreSQL timeout fired at 5.004 s and explicit cancellation at 0.208 s. Both returned 57014. The API tests checked secret and socket absence, DDL and ID rejection, request and response bounds, admission and serialized trials.
- The worker suite checks unregistered identifiers, changed catalog metadata and data digests, ordering, a deliberately failed trial, rollback after an inconclusive comparison, non-equivalence, genuine PostgreSQL interruption and post-DDL failure recovery. Fixtures only shorten the test deadline. They do not change the default protocol. A separate operational check created a candidate-only status index under the advisory lock, ran `docker compose restart -t 2 worker`, waited for socket readiness and compared the restored clone and baseline with the original standard manifest.
- Docker inspection showed no TCP listener on PostgreSQL, network mode none on worker and DB, read-only API mounts with only the reader secret and loopback publication. Source, baseline and candidate matched the saved manifest including ordered data digests and index definitions. Fresh baseline and restored candidate catalogs were equal.
- In the built preview, Selective scan → Run actual → Recommendations → Review in Optimization Lab → Start experiment showed preparing, cancellation controls, 40 measured trials, equivalent results and verified cleanup. Expanding trials showed root block counters. Switching plans showed bitmap heap and index scans on the candidate.

## Phase 3 production browser verification

19 December 2026, standard dataset, local production API. The Phase 2 [PR](https://github.com/HITESH122006/querylens/actions/runs/50481663178) and [merge](https://github.com/HITESH122006/querylens/actions/runs/50483641777) workflows have since passed. The following checks reuse the initialized lab. Stop other QueryLens activity first. The worker and API restart loses volatile jobs and issued candidate IDs.

```sh
docker compose stop api worker
scripts/lab -m pytest -q -s
scripts/lab -m feasibility.audit native
scripts/lab -m feasibility.audit verified
scripts/lab -m feasibility.audit_phase2
QUERYLENS_ENV=production scripts/api
scripts/check-api
npm --prefix frontend ci
npm --prefix frontend run lint
npm --prefix frontend test
(cd frontend && node_modules/.bin/tsc --noEmit)
npm --prefix frontend run build
npm --prefix frontend run test:live
npm --prefix frontend run preview
```

Use a second terminal with Google Chrome installed. Run from the repository root.

```sh
npm --prefix frontend run test:browser
```

The dependency changes were installed with npm install during development. Use npm ci above for reproduction from the committed lockfile. All 273 automated cases passed locally. Counts exclude the three evidence audits and the separate browser script.

| Suite | Passed |
|---|---:|
| Feasibility | 191 |
| API | 39 |
| Worker | 16 |
| Frontend components and state | 25 |
| Live TypeScript client | 2 |

Ruff lint and format, mypy, ESLint, TypeScript and Vite passed. Starlette emitted its existing TestClient deprecation warning. Vite warned about the lazy Monaco bundle, roughly 2.8 MB before gzip. The [14 new cases](frontend/tests/phase3.test.tsx) include late responses after rapid edits, unmount, keyboard cancellation, paused admission, folded paths, condition and counter fidelity, operation categories, FK handles, independent profile views, incomplete measurements, rejection, inconclusive outcomes, expired jobs and retry after a lost poll or wrong ID. Tests use recorded Phase 2 fixtures for timing-sensitive cases. No archived files were rewritten or Phase 0 batches repeated.

The [browser script](frontend/tests/browser.mjs) opens the built preview in headless Chrome at 1440 × 940, 820 × 844 and 390 × 844 CSS pixels. It prints a temporary screenshot directory. At each size it checks direct routes, reloads, the default plan against the estimate response, node selection, zoom, fit, reset, table mode, folding, JSON and SQL copy feedback, Overview totals and example links, catalog search, ER navigation and FK links, Monaco editing, invalid columns, validation, keyboard estimate, actual execution and candidate review. It submits a real SCAN01 run at each width, waits for 40 trials, equivalent results and verified cleanup, switches chart metrics, checks 40 trial rows and inspects both plan variants. The test assumes the initialized standard shop and its observed bitmap candidate access path. It has no speedup assertion.

The phone pass also exercises analysis cancellation, navigation away from a live broad-filter experiment, return and explicit cancellation, then browser-side request blocking for unavailable API and recovery via Retry. The server stays running during the network simulation. All 23 final screenshot checkpoints recorded zero document overflow. Wide numerical tables scroll locally. Screenshots revealed an overlapping fold control and a clipped foreign-key action during development. The control moved to the summary and phone schema rows now wrap. This covers Chrome viewports only. Physical touch devices, other engines and screen readers were not tested.

If progress stops after a network failure, retry status in the Lab. A worker restart or expired ID requires fresh analysis. A refresh loses the tracked ID and can leave the worker busy until cleanup. Wait for the reader to recover before initiating another experiment. Return to the development origin policy with `scripts/api` when idle.

## Phase 4 verification

Run serially from an initialized standard lab, with Vite stopped and no other measurements in progress. Use the [runbook](docs/DEPLOYMENT.md) for prerequisites, or `scripts/rehearse stop` first if coming from the hosted rehearsal. The original generator and full benchmark batches are intentionally excluded. The offline integration suite rebuilds the disposable candidate only. The installed pinned frontend dependencies were reused for the final run.

```sh
docker compose stop api worker
scripts/lab -m pytest -q -s
scripts/lab -m feasibility.audit native
scripts/lab -m feasibility.audit verified
scripts/lab -m feasibility.audit_phase2
QUERYLENS_ENV=production scripts/api
scripts/check-api
npm --prefix frontend run lint
(cd frontend && node_modules/.bin/prettier --check src tests vite.config.ts vitest.live.ts)
npm --prefix frontend test
(cd frontend && node_modules/.bin/tsc --noEmit)
npm --prefix frontend run build
npm --prefix frontend run test:live
npm --prefix frontend run preview
```

From a second terminal with Google Chrome installed, run

```sh
npm --prefix frontend run test:browser
node frontend/tests/platform.mjs local
```

Stop preview with Ctrl+C. Exercise the default-off and temporary private enabled profiles. Allow each script to finish before switching.

```sh
scripts/rehearse
node frontend/tests/platform.mjs disabled
QUERYLENS_PUBLIC_EXPERIMENTS=true scripts/rehearse
node frontend/tests/platform.mjs hosted
QUERYLENS_PUBLIC_EXPERIMENTS=false scripts/rehearse
node frontend/tests/platform.mjs disabled
docker compose -f compose.yaml -f compose.hosted.yaml ps
docker inspect querylens-phase0-api-1 --format '{{range .Mounts}}{{.Type}} {{.Destination}} {{println}}{{end}}'
docker network inspect querylens-phase0_private --format '{{.Internal}}'
curl --cacert .lab/tls/cert.pem -fsS -H 'X-QueryLens: 1' https://127.0.0.1:8443/api/v1/capabilities
scripts/rehearse stop
QUERYLENS_ENV=production scripts/api
```

### Results on 19 December 2026

| Suite | Original | Added | Passed |
|---|---:|---:|---:|
| Feasibility | 191 | 0 | 191 |
| Restricted API | 39 | 22 | 61 |
| Trusted worker | 16 | 0 | 16 |
| Frontend and browser state | 25 | 11 | 36 |
| Live TypeScript | 2 | 0 | 2 |
| **Total** | **273** | **33** | **306** |

Ruff lint and format, mypy, ESLint, Prettier, TypeScript, Vite and all three saved-evidence audits passed. The Starlette TestClient deprecation and Vite chunk warnings remain. The build produced a roughly 2.8 MB pre-gzip lazy Monaco bundle and 516 kB main chunk. No speed threshold was used for acceptance. The browser workflows and audits are outside the 306.

- [Backend cases](backend/tests/test_platform.py) cover version initialization and refusal of newer versions, record equality across app recreation, duplicates, deletion, oversized and full storage, terminal-only saves, hosted configuration and mounts, cookie issuance, expiry, origin checks, visitor isolation, queue saturation, quotas and cancellation after poll throttling. [Worker tests](backend/worker/test_worker.py) also round-trip rejected, failed, interrupted and inconclusive results through isolated temporary history.
- The feasibility suite again exercised independent grants, allowlists and rollback. Timeout occurred at 5.004 s and cancellation at 0.209 s with 57014. Source, baseline and candidate matched the original standard manifest after all runs, including digests and indexes. Baseline and candidate catalog comparisons passed.
- [Existing Chrome automation](frontend/tests/browser.mjs) covered 1440, 820 and 390 px, 23 zero-overflow checkpoints, editor controls, plans, charts, cancellation and offline retry. [Phase 4 Chrome](frontend/tests/platform.mjs) exercised 1440 × 940 and 390 × 844 viewports with direct routes, custom SQL, filters, confirmed deletion, reports, export comparisons and refresh. It asserts same-origin traffic and no unexpected page or CSP errors. In both enabled profiles refresh recovered preparing and completed states with exactly one submission. Two independent hosted browser contexts could not share history, analyses, candidate approvals or job control. Both enabled and disabled HTTPS workflows passed. The disabled Lab also opened the wrong-year rejection and the archived indexed join.
- See [filtered console evidence](docs/verification/phase4/checks.txt), [mobile history](docs/verification/phase4/history390.png), [recovered Lab](docs/verification/phase4/lab390.png), [actual profile](docs/verification/phase4/analysis.json) and [experiment](docs/verification/phase4/experiment.json). Downloads were compared by deep equality with responses. Chrome printed the hosted analysis on one A4 page and the experiment on five. Rendered pages were inspected and text checks found both variants for pairs 1–20. Browser printing was tested via the Chrome PDF engine. Native printer dialogs and physical devices were outside this verification.
- Docker inspection verified the internal API network with no published port, isolated temporary history mount, no administrator secret, worker source or daemon socket in the API, network mode none on the worker and database, and only 127.0.0.1:8443 on the gateway. A test certificate check with curl confirmed the final disabled capability. The stopped gateway was removed and the local preview restored.

### Restart and baseline checks

For the restart check save a local analysis and completed experiment, export each report and keep the JSON files. With no activity, restart the worker first. The former job GET must return 404 while the history record still matches the export. Then check both saved records after each API operation. Use the actual record UUIDs and file paths. The following comparison takes a report filename as its last argument.

```sh
export QUERYLENS_UID=$(id -u) QUERYLENS_ENV=production
docker compose restart worker
docker compose up -d --no-deps --wait worker
docker compose restart api
docker compose up -d --no-deps --wait api
# Compare both records, recreate the service, then repeat both comparisons.
QUERYLENS_UID=$(id -u) QUERYLENS_ENV=production docker compose up -d --no-deps --force-recreate --wait api
node --input-type=module -e '
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const r=JSON.parse(readFileSync(process.argv[1])).record;
assert.deepEqual(await (await fetch("http://127.0.0.1:8000/api/v1/history/"+r.record_id)).json(),r);
' /path/to/export.json
docker compose exec -T worker python -c 'import json
from feasibility.datasets.generator import manifest
from feasibility.provision import exclusive
from feasibility.export_catalog import read_catalog
with exclusive():
 expected=json.load(open("/manifests/standard.json"))[0]
 assert all(manifest(name)==expected for name in ("baseline","candidate","source"))
 assert read_catalog("baseline")==read_catalog("candidate")'
```

Both exported local records matched after restart and container replacement. The test records were deleted afterward. The [hosted exports](docs/verification/phase4/) are separate evidence and do not exist in the local lab.

## Phase 5A release verification

19 December 2026 on feature/phase-5a-release-verification from 175abd8. Use the initialized standard lab with no other work running. Preserve .lab, named volumes and all archives. The host sampler uses Python 3.9+, cgroup v2 and default Compose project names. Use Bash from the repository root. See [security](docs/SECURITY.md), [performance](docs/PERFORMANCE.md), [operations](docs/OPERATIONS.md) and [acceptance](HANDOFF.md). The following is the repeatable sequence. Do not repeat against a public host.

| Suite | Existing retained | Added | Passed |
|---|---:|---:|---:|
| Feasibility | 191 | 0 | 191 |
| Restricted API | 61 | 5 | 66 |
| Worker | 16 | 0 | 16 |
| Frontend component and state | 36 | 0 | 36 |
| Live client | 2 | 0 | 2 |
| Total | 306 | 5 | 311 |

All three archived audits, API and worker Ruff lint and format, mypy, ESLint, Prettier, TypeScript and production build passed. Feasibility timeout and cancel took 5.004 s and 0.209 s with SQLSTATE 57014. The five added cases cover ambiguous deployment flags. The checks below are outside the automated count.

### Regression and browser

```bash
set -e
git status --short --branch
docker info --format '{{.NCPU}} {{.MemTotal}} {{.ServerVersion}}'
docker compose ps
scripts/verify-standard
docker compose stop api worker
scripts/lab -m pytest -q -s
scripts/lab -m feasibility.audit native
scripts/lab -m feasibility.audit verified
scripts/lab -m feasibility.audit_phase2
QUERYLENS_ENV=production scripts/api
scripts/check-api
npm --prefix frontend ls --all
npm --prefix frontend run lint
(cd frontend && node_modules/.bin/prettier --check src tests vite.config.ts vitest.live.ts)
npm --prefix frontend test
(cd frontend && node_modules/.bin/tsc --noEmit)
npm --prefix frontend run build
npm --prefix frontend run test:live
npm --prefix frontend run preview
```

A matching Vite preview was already running. The second launcher refused the duplicate. Its existing index matched dist, so the original process was reused and preserved. Use a second terminal with Chrome installed. Stop only a preview you started yourself before switching profiles. The installed locked frontend tree was reused.

```bash
set -e
curl -fsS http://127.0.0.1:4173/ | cmp - frontend/dist/index.html
npm --prefix frontend run test:browser
node frontend/tests/platform.mjs local
export QUERYLENS_UID=$(id -u) QUERYLENS_ENV=production
docker compose up -d --no-deps --wait worker
scripts/verify-standard
docker compose exec -T worker python -c 'from feasibility.provision import exclusive, build_index
with exclusive(): print(build_index("orders",["customer_id"]))'
docker compose restart worker
docker compose up -d --no-deps --wait worker
scripts/verify-standard
curl -fsS http://127.0.0.1:8000/api/v1/readiness
QUERYLENS_PUBLIC_EXPERIMENTS=false scripts/rehearse
node frontend/tests/platform.mjs disabled
```

The first restart drill exposed an incorrect default UID on recreation. The sequence above is the corrected run. See [recovery](docs/OPERATIONS.md). Chrome completed all 23 checkpoints with zero page overflow at 1440, 820 and 390 CSS pixels. Platform runs at 1440 and 390 verified all six pages, navigation, history and filtering, editor, plans, archive, refresh, A4 printing and JSON equality. The enabled runs recovered preparing and completed states after reload with one submission. Second hosted context denied analysis, copies, candidate, job and cancel. The disabled run passed before and after. This does not cover other browser engines, physical phones or printers.

### Gateway inspection and size checks

```bash
(
export COMPOSE_FILE=compose.yaml:compose.hosted.yaml
docker inspect querylens-phase0-api-1 --format '{{range .Mounts}}{{.Type}} {{.Destination}} {{.RW}} {{println}}{{end}}'
docker network inspect querylens-phase0_private --format '{{.Internal}}'
docker compose exec -T db sh -c 'du -sk "$PGDATA"; du -sk "$PGDATA/pg_wal"; df -ki "$PGDATA"'
for service in db api worker gateway; do docker compose exec -T "$service" du -sk /tmp; done
docker compose exec -T api sh -c 'test ! -e /run/secrets/admin && test ! -e /var/run/docker.sock && test ! -e /lab/backend/worker && test ! -e /history/querylens.sqlite3'
curl --cacert .lab/tls/cert.pem -fsS https://127.0.0.1:8443/THIRD-PARTY-NOTICES.txt | cmp - frontend/dist/THIRD-PARTY-NOTICES.txt
for file in frontend/dist/assets/*.js; do echo "$file"; curl -fsS --cacert .lab/tls/cert.pem -H 'Accept-Encoding: gzip' https://127.0.0.1:8443/${file#frontend/dist/} -o /dev/null -w '%{size_download}\n'; done
)
python3 - <<'PY'
from pathlib import Path
dist = Path("frontend/dist")
files = [p for p in dist.rglob("*") if p.is_file()]
initial = [p for p in files if p.suffix == ".js" and p.name in (dist/"index.html").read_text()]
print(len(files), sum(p.stat().st_size for p in files), sum(p.stat().st_size for p in initial))
for p in files:
    print(p.name, p.stat().st_size)
PY
```

### Sizing and experiment sample

Use a new private output directory for each run. The recorded run used .lab/p5a. The summary files in [verification](docs/verification/phase5a/) contain only timings, resource data and public dependency metadata. No historical benchmark scripts are invoked. The experiment mode submits exactly one existing selective scan in addition to the browser workflow.

```bash
set -e
out=$(mktemp -d .lab/p5a.XXXXXX)
postcheck() {
docker inspect querylens-phase0-{db,api,worker,gateway}-1 --format '{{.Name}} {{.HostConfig.Memory}} {{.HostConfig.NanoCpus}} {{.HostConfig.NetworkMode}} {{.HostConfig.LogConfig.Type}} {{.RestartCount}} {{.State.Health.Status}} {{.State.OOMKilled}}'
for service in db api worker gateway; do docker compose exec -T "$service" sh -c 'du -sk /tmp; cat /sys/fs/cgroup/memory.peak /sys/fs/cgroup/memory.events /sys/fs/cgroup/memory.swap.current'; done
docker compose exec -T db sh -c 'du -sk "$PGDATA"; du -sk "$PGDATA/pg_wal"'
scripts/verify-standard
}
(
for profile in a b c; do
export QUERYLENS_UID=$(id -u) QUERYLENS_PUBLIC_EXPERIMENTS=false
export COMPOSE_FILE=compose.yaml:compose.hosted.yaml:deploy/sizing/$profile.yaml
docker compose config -q
docker compose stop gateway api worker
docker compose up -d --force-recreate --wait db worker api gateway
docker inspect querylens-phase0-{db,api,worker,gateway}-1 --format '{{.Name}} {{.HostConfig.Memory}} {{.HostConfig.NanoCpus}} {{.HostConfig.NetworkMode}} {{.HostConfig.LogConfig.Type}} {{.RestartCount}} {{.State.Health.Status}} {{json .NetworkSettings.Ports}}'

python3 scripts/measure-hosted.py analysis > "$out/$profile.json"
postcheck > "$out/$profile.stats"
done
)
(
set -e
trap 'QUERYLENS_PUBLIC_EXPERIMENTS=false scripts/rehearse || scripts/rehearse stop' EXIT
QUERYLENS_PUBLIC_EXPERIMENTS=true scripts/rehearse
node frontend/tests/platform.mjs hosted
python3 scripts/measure-hosted.py experiment > "$out/experiment.json"
postcheck > "$out/experiment.stats"
)
node frontend/tests/platform.mjs disabled
curl --cacert .lab/tls/cert.pem -fsS -H 'X-QueryLens: 1' https://127.0.0.1:8443/api/v1/capabilities | python3 -c 'import sys,json;d=json.load(sys.stdin);print(d["profile"],d["experiments"],d["limits"]); assert d["profile"]=="hosted" and d["experiments"] is False'
docker compose -f compose.yaml -f compose.hosted.yaml ps
docker compose -f compose.yaml -f compose.hosted.yaml exec -T gateway nginx -t
scripts/rehearse stop
docker compose -f compose.yaml -f compose.hosted.yaml rm -f gateway
QUERYLENS_ENV=production scripts/api
scripts/verify-standard
docker compose ps
docker inspect querylens-phase0-api-1 --format '{{range .Mounts}}{{if eq .Destination "/history"}}{{.Type}} {{.Name}} {{.Destination}}{{end}}{{end}}'
curl -fsS http://127.0.0.1:8000/api/v1/readiness
```

The exit handler restores the default hosted gate on normal completion or error. If interrupted forcibly, stop the rehearsal and run the explicit disabled startup and capability check before further work. The last local startup intentionally restores the original local profile where private experiments are available.

### Dependency and source checks

Use only public package metadata in advisory requests. The audit container has no lab mounts. The first pip wheel download timed out. The longer timeout below succeeded in a disposable image. It did not update the pinned base.

```bash
npm --prefix frontend audit --json
docker compose exec -T api python -m pip check
docker compose exec -T api python -c 'import importlib.metadata as m
for p in sorted(m.distributions(), key=lambda p:p.name.lower()):
    print(p.name, p.version, p.metadata.get("License-Expression") or p.metadata.get("License") or p.metadata.get_all("Classifier"))'
( cat requirements.lock; tail -n +2 backend/requirements.lock ) | docker run --rm -i --entrypoint sh querylens-analysis:local -ec 'python -m venv /tmp/audit; /tmp/audit/bin/pip install --disable-pip-version-check -q pip-audit==2.10.1; /tmp/audit/bin/pip-audit --disable-pip --no-deps --strict -r /dev/stdin -f json'
for version in 25.0.1 26.2; do
  curl -fsS --max-time 20 "https://pypi.org/pypi/pip/$version/json" | python3 -c 'import json,sys;print([(x["id"],x["aliases"],x["fixed_in"],x["withdrawn"]) for x in json.load(sys.stdin)["vulnerabilities"]])'
done
echo 'pip==26.2 --hash=sha256:931c303696af6fa3417112103b1cad26890e5a07eccb5b99783700e33f2b8aad' | docker run -i --rm --entrypoint sh querylens-analysis:local -ec 'python -m pip --disable-pip-version-check install --timeout 90 --no-cache-dir --only-binary=:all: --no-deps --require-hashes -r /dev/stdin; python -m pip check; python -m pip install --no-index --dry-run -r backend/requirements.lock > /tmp/check && tail -2 /tmp/check'
docker run --rm --network none --entrypoint ruff -i querylens-analysis:local check --no-cache --stdin-filename scripts/measure-hosted.py - < scripts/measure-hosted.py
docker run --rm --network none --entrypoint ruff -i querylens-analysis:local format --check --stdin-filename scripts/measure-hosted.py - < scripts/measure-hosted.py
git diff --check 175abd8
git diff --exit-code 175abd8 -- experiments
git status --short --branch
```

Both quota cases were rerun after strengthening the response-code assertions. They are already part of the 66 API tests.

```bash
QUERYLENS_UID=$(id -u) QUERYLENS_ENV=production docker compose run --rm -T --no-deps --entrypoint sh api -ec '
python -m ruff check --no-cache backend
python -m ruff format --check --no-cache backend
python -m pytest -q backend/tests/test_platform.py -k "quotas_and_expiration or global_and_submission_limits"
'
scripts/verify-standard
curl -fsS http://127.0.0.1:8000/api/v1/readiness
```

## Phase 5A.1 user acceptance

20 December 2026 · [coverage, SQL, defects and results](docs/QA_REPORT.md). The prior 311 automated tests and three added frontend cases passed. Browser checks are counted separately.

Use the existing idle standard lab, pinned frontend dependencies and Google Chrome. Run serially from the repository root. The offline integration suite recreates only the disposable candidate. Service restarts discard volatile analysis and experiment state. Keep volumes, .lab and archived evidence. Record initial history count and digest without printing SQL or IDs. Repeat the check after restoration.

```bash
set -e
git status --short --branch
git merge-base --is-ancestor 144f376 HEAD
docker compose ps
scripts/verify-standard
history_digest() {
  curl -fsS -H 'X-QueryLens: 1' http://127.0.0.1:8000/api/v1/history |
    python3 -c 'import hashlib,json,sys; rows=json.load(sys.stdin); print(len(rows),hashlib.sha256(json.dumps(rows,sort_keys=True).encode()).hexdigest())'
}
history_digest
docker compose stop api worker
scripts/lab -m pytest -q -s
scripts/lab -m feasibility.audit native
scripts/lab -m feasibility.audit verified
scripts/lab -m feasibility.audit_phase2
QUERYLENS_ENV=production scripts/api
scripts/check-api
docker compose exec -T api python -m pip check
npm --prefix frontend ls --all
npm --prefix frontend run lint
(cd frontend && node_modules/.bin/prettier --check src tests vite.config.ts vitest.live.ts)
npm --prefix frontend test
(cd frontend && node_modules/.bin/tsc --noEmit)
npm --prefix frontend run build
npm --prefix frontend run test:live
npm --prefix frontend run preview
```

Use a second terminal for the local Chrome checks. The scripts use fresh browser contexts. They save synthetic evidence to private temporary directories and delete only records they created. Keep screenshots, IDs, downloads and logs outside Git.

```bash
set -e
curl -fsS http://127.0.0.1:4173/ | cmp - frontend/dist/index.html
npm --prefix frontend run test:browser
node frontend/tests/platform.mjs local
scripts/check-acceptance
scripts/verify-standard
```

[check-acceptance](scripts/check-acceptance) obtains a fresh catalog and separate reader profiles for the [24 SQL cases](frontend/tests/uat/queries.json) in a temporary directory. It then runs [Chrome](frontend/tests/acceptance.mjs). Supply one or more names to limit the browser work, e.g. `scripts/check-acceptance sql navigation`. The sections are `sql`, `recovery`, `navigation`, `escape`, `lab` and `visual`. The Lab section runs one job per family and recalculates statistics from raw samples. There is no required speedup. The visual section checks six local pages at six CSS sizes. Inspect its PNGs and A4 output as well as the platform exports. Wide numerical tables scroll locally. The estimate test checks the print event separately from PDF generation.

For the optional real outage drill, keep a new SQL draft open in Workbench. Stop only the idle API with `docker compose stop api`. Submit and check the connection message, then open Overview in another tab. Always restore with `docker compose start --wait api`. Retry Overview and resubmit the preserved draft. The separate browser test also simulates failed requests without stopping any service.

Stop only the preview you started. The Phase 5A.1 rehearsal always leaves public experiments disabled. Use the following in the first shell with the digest function. Restore the local profile even if the browser test fails.

```bash
set -e
restore_querylens_local() {
  scripts/rehearse stop
  docker compose -f compose.yaml -f compose.hosted.yaml rm -f gateway
  QUERYLENS_ENV=production scripts/api
}
(
  trap restore_querylens_local EXIT
  QUERYLENS_PUBLIC_EXPERIMENTS=false scripts/rehearse
  docker compose -f compose.yaml -f compose.hosted.yaml ps
  docker compose -f compose.yaml -f compose.hosted.yaml exec -T gateway nginx -t
  curl -fsS --cacert .lab/tls/cert.pem -H 'X-QueryLens: 1' https://127.0.0.1:8443/api/v1/capabilities |
    python3 -c 'import json,sys; d=json.load(sys.stdin); assert d["profile"]=="hosted" and d["experiments"] is False'
  node frontend/tests/platform.mjs disabled
  scripts/verify-standard
)
scripts/verify-standard
history_digest
curl -fsS http://127.0.0.1:8000/api/v1/readiness
docker compose ps
git diff --exit-code 144f376 -- experiments
git diff --check 144f376
```

Platform verification now waits for the inline delete confirmation to close before checking row removal. Reopening the hosted lists verifies persistence after both copies are removed. The test fails if the disabled profile offers live execution of experiments. The [report](docs/QA_REPORT.md) distinguishes the live measurements from archive views and lists outstanding manual coverage.
