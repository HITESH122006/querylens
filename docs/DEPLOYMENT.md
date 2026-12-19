# Single-host rehearsal

**Scope.** This runbook exercises the hosted profile privately. Keep host ports on loopback. Do not publish the laboratory, expose a tunnel or enable live public experiments for visitors in Phase 4.

| Property | Local | Hosted rehearsal |
|---|---|---|
| Browser | Vite dev 5173 or preview 4173 | Nginx HTTPS 8443 serving the same built frontend |
| API | 127.0.0.1:8000 and Vite proxy | Internal bridge only, reached through same-origin `/api/v1` |
| SQL | Live synthetic PostgreSQL 17 | Same validator, reader, plans, rules and isolation |
| Ownership | One trusted local operator | Anonymous in-memory visitor sessions |
| Saves | Named SQLite volume, shared by the local lab | Per-origin, per-browser-profile editable copies |
| Experiments | Enabled | Disabled unless explicitly configured for a private test |
| Monitoring | One tab-scoped job ID | Same, subject to session validity |

## Start and stop

Use a POSIX shell, Docker with Linux containers and Compose supporting `!override`, `!reset` and healthcheck start intervals. The rehearsal used Docker Desktop with Compose v5.8.1. Use a non-root host account with access to Docker, Node as pinned in [frontend/.nvmrc](../frontend/.nvmrc), npm and OpenSSL. Run from the repository root on the initialized standard volume. Only on an empty, new installation follow the [one-time initialization](../README.md#open-the-workbench). The generator replaces lab databases. Never rerun it to switch profiles.

Install frontend dependencies once per lockfile. Start local development with

```sh
npm --prefix frontend ci
scripts/api
npm --prefix frontend run dev
```

Open [local development](http://127.0.0.1:5173/workbench). For a production build preview stop Vite with Ctrl+C, wait for jobs to finish, then use

```sh
QUERYLENS_ENV=production scripts/api
npm --prefix frontend run build
npm --prefix frontend run preview
```

Open [the preview](http://127.0.0.1:4173/workbench). The two profiles share one Compose project, database and worker. Run one profile at a time. Stop Vite first. Switching profiles recreates the services and forgets in-memory state. Save results before switching.

```sh
QUERYLENS_PUBLIC_EXPERIMENTS=false scripts/rehearse
curl --cacert .lab/tls/cert.pem -fsS -H 'X-QueryLens: 1' https://127.0.0.1:8443/api/v1/capabilities
node frontend/tests/platform.mjs disabled
```

Open [the private gateway](https://127.0.0.1:8443/workbench). The generated seven-day self-signed certificate is for 127.0.0.1. Chrome may display a warning. Verify with the pinned local certificate above. The automated test uses an isolated Chrome context with the test certificate exception, scoped to the loopback run. Do not change global trust, disable browser security or use this key on an external service.

For the **private experiment rehearsal only**, use the following, with no other lab activity. The browser check uses a second independent context to test denial and makes one live worker submission. Restore the default immediately afterward.

```sh
QUERYLENS_PUBLIC_EXPERIMENTS=true scripts/rehearse
node frontend/tests/platform.mjs hosted
QUERYLENS_PUBLIC_EXPERIMENTS=false scripts/rehearse
```

Stop rehearsal with `scripts/rehearse stop`. This stops the gateway, API and worker, leaving the database running. An optional `docker compose -f compose.yaml -f compose.hosted.yaml rm -f gateway` removes just the stopped gateway to avoid orphan warnings. Return to local development with `scripts/api` and `npm --prefix frontend run dev`. To stop the local stack use Ctrl+C in Vite, then `docker compose stop api worker db`. Avoid `down --volumes` because it erases both the dataset and local saved history.

## Trust and storage

- [Compose override](../compose.hosted.yaml) and [gateway](../deploy/nginx.conf) require the same canonical authority. Hosted settings require `QUERYLENS_PROFILE=hosted`, `QUERYLENS_ENV=production` and `QUERYLENS_ORIGIN=https://127.0.0.1:8443`. The overlay supplies these. A missing HTTPS origin or invalid limits stop startup. The gateway accepts only the exact host. TLS ends there. It discards forwarded identity headers and the API disables Uvicorn proxy header trust. Do not add a trusted external proxy or expose FastAPI directly without new verification.
- The API has only the reader credential, read-only application files, catalog and socket mounts. It has no external route on the internal bridge. PostgreSQL binds only a Unix socket. The trusted worker and database use network mode none. The gateway has a separate host-facing bridge to publish loopback and may have outbound connectivity. A future host needs an independently verified egress policy. No component mounts the Docker daemon.
- `scripts/setup.sh` generates separate random `.lab/admin` and `.lab/reader` files. Keep them owner-only, outside Git and build contexts, alongside the matching volume. Only offline tools, database and worker receive administrative credentials. Keep TLS secrets in `.lab/tls`, mounted read-only only by the gateway. Never pass user connection strings, log cookies or enable SQL/body tracing. API logs use route templates and safe categories. Access logging is off at gateway and Uvicorn. PostgreSQL suppresses ordinary error statements and nonfatal logs, reducing diagnostic detail. Host administrators can still inspect processes, memory, database files and backups.
- Hosted API startup checks `/proc/mounts` for tmpfs at `/history` and rejects detected admin, daemon or SQLite paths. The rehearsal removes the stopped API container before recreating it because Docker can inherit an old named mount. Verify the actual mount and ports after switching. A healthy API container should have `tmpfs /history`, no published port, no local database and no admin secret. The gateway alone should publish `127.0.0.1:8443`.
- Local SQLite permits 48 records and 24 MiB of serialized evidence, with an 8,192-page database cap plus a transient rollback journal. Hosted storage allows 20 copies and 2 MiB of UTF-8 JSON, subject to browser quota. Each complete saved record is capped at 1 MiB. Clear saved data through History. Browser profiles shared on a device share their saved data, independent of anonymous session expiry. Exported files include SQL. Neither format is signed or tamper-proof.

## Admission and lifecycle

The [API guide](API.md) describes the cookie and request contract. Keys below have prefix `QUERYLENS_`. Counts apply to sliding windows in one process, including attempts that later fail validation. Responses include 429 and retry guidance. The gateway can separately reject excess traffic before it reaches FastAPI.

| Setting | Hosted default |
|---|---:|
| `CONCURRENCY` | 2 database requests, configurable down to 1 |
| `SESSION_SECONDS` | 7,200 absolute, submissions blocked in final 360 seconds |
| `SESSIONS` / `NEW_SESSIONS` | 512 active / 30 new per minute globally |
| `ANALYSIS_MINUTE` / `GLOBAL_ANALYSIS_MINUTE` | 10 per visitor / 60 total for validate, analyze and proposal checks |
| `EXPERIMENTS_HOUR` / `GLOBAL_EXPERIMENTS_HOUR` | 3 per visitor / 30 total |
| `POLLS_MINUTE` | 360 per visitor, fixed global 1,800 |
| `CANCELS_MINUTE` | 12 per visitor, fixed global 180 |
| Other reads | 90 per visitor, 600 total per minute |
| Gateway | 32 connections per peer, 20 API requests/s with a 32-request burst |
| `PUBLIC_EXPERIMENTS` | false |

Keep one API process and one worker. The API retains up to 32 analyses and 128 candidate contexts for 15 minutes and 128 ownership contexts for up to two hours. Expiry is checked on access. The worker retains 16 terminal jobs, one active run and two waiting slots. A full queue rejects requests. Worker isolation blocks ordinary reader work during trials. Status and cancellation bypass database slots and have separate limits. If a cancellation request is refused, inspect the error and retry. The worker deadline and cleanup do not depend on browser polling.

One supported statement, 8,192 SQL bytes, 16 KiB request, 1 MiB response, five-second upload and statement timeouts, 500 ms lock wait, 4 MiB work memory per operation, 32 MiB temp files per reader process. Equivalence caps remain 100,000 rows and 16 MiB per side. Work deadline is 300 seconds from submission. Cleanup may extend beyond it.

Health checks cover the gateway, API process, worker socket and database. Readiness additionally runs a restricted reader probe and can return busy during measurement. Worker SIGTERM requests cancellation and allows up to 35 seconds of cleanup within 45 seconds of container grace. API grace is 15 seconds within 20 seconds. A failed worker can restart and restore the candidate. Recreate the gateway with a changed API address. After interruption verify readiness and manifests. Never assume an expired job finished successfully.

## Phase 5A operational guidance

Use the [operator procedures](OPERATIONS.md), [defensive review](SECURITY.md), [measured sizing profiles](PERFORMANCE.md) and [reproduction steps](../TESTING.md#phase-5a-release-verification). Start private analysis-only validation with B limits on 2 vCPU, 4 GiB RAM and 40 GiB SSD. This estimate supersedes the original proposal below. The plain overlay still has the larger default caps. Explicit experiment environment settings must use lowercase true or false. Reapply the invoking UID when using Compose directly.

## Historical Phase 4 proposal and remaining risks

Start Phase 5 sizing tests with **4 vCPU, 8 GiB RAM and 40 GiB SSD** on a dedicated single host. These are proposals, not measured service capacity. PostgreSQL is capped at 2 CPUs and 2 GiB with 256 MiB shared memory. API and worker each have 1 CPU, 768 MiB and 64 MiB temporary memory. Gateway has 0.5 CPU, 128 MiB and a 16 MiB temporary filesystem. CPU ceilings may overlap. Reserve headroom for the OS, Docker, builds, caches and backups. Monitor volume free space and inodes, WAL, clone growth, temporary files, container logs, restart counts and memory pressure. Set disk alerts, log rotation and a host storage quota before any exposure. Compose does not cap the PostgreSQL volume.

Anonymous cookies are bearer credentials, not user accounts. Session rotation can bypass visitor-only quotas and a shared IP can hit gateway limits. Global limits can still deny legitimate use. Process restarts reset ownership and rate windows. A lost submission response can leave a bounded untracked job. Browser storage may be evicted or modified. Parser bugs, resource exhaustion, timing side channels, network configuration, TLS renewal, abuse response and the high-trust provisioning worker remain review items. No public traffic, independent security audit, load test or native Linux deployment was performed. Keep the public experiment gate closed pending Phase 5.
