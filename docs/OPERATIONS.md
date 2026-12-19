# QueryLens single-host operations

Use the [private deployment guide](DEPLOYMENT.md) for prerequisites. The two profiles share one database and worker. Keep one operator, one API process, one worker and no concurrent administration. No public listener, tunnel or cloud credentials are needed.

## Preflight and lifecycle

Use a non-root account with the original numeric UID. Keep .lab owner-only, secrets and the TLS key mode 600. Verify both existing credentials before startup. If either is missing on an initialized volume, stop and recover the matched set. The setup helper generates new files for missing secrets and cannot change the database passwords to match. Never print secrets, browser cookies, private SQL or history into CI, tickets or evidence.

```sh
export QUERYLENS_UID=$(id -u)
export QUERYLENS_PUBLIC_EXPERIMENTS=false
test -s .lab/admin && test -s .lab/reader
docker compose -f compose.yaml -f compose.hosted.yaml config -q
docker compose ps -a
docker volume ls --filter label=com.docker.compose.project=querylens-phase0
```

Check the expected data and history volumes, free space, branch, clean build inputs, certificate lifetime and exact origin. Wait for any work to finish. Stop local preview for a profile change if you manage it. In a fresh checkout install frontend dependencies with `npm --prefix frontend ci`. Never run the generator, scripts/check.sh, volume prune or down with volumes against an initialized lab.

- Local production preview uses `QUERYLENS_ENV=production scripts/api`, `npm --prefix frontend run build` and `npm --prefix frontend run preview`. Check `curl -fsS http://127.0.0.1:8000/api/v1/readiness`. Confirm the named history mount. To stop, end Vite and run `docker compose stop api worker db`.
- Hosted rehearsal uses `QUERYLENS_PUBLIC_EXPERIMENTS=false scripts/rehearse`. It builds assets, replaces the stopped API container to prevent inherited SQLite mounts and starts the gateway on loopback. Verify `node frontend/tests/platform.mjs disabled`, health, capabilities and actual mounts. No user-controlled connection strings. Keep caps and quotas within the [tested configurations](PERFORMANCE.md). The helper starts the default limits. Reapply the selected sizing overlay after a rehearsal rebuild.
- Stop traffic first with `scripts/rehearse stop`. If retiring the rehearsal, remove only its stopped gateway with `docker compose -f compose.yaml -f compose.hosted.yaml rm -f gateway`. Stop the database with `docker compose stop db` for maintenance. To return locally rerun the local startup sequence. Profile switches discard visitor sessions and volatile jobs.

## Monitoring and incidents

Run from the project root. For hosted commands use the same Compose files as startup, including the selected sizing file if applicable. Omit gateway for local operation.

```sh
docker compose -f compose.yaml -f compose.hosted.yaml ps
docker stats --no-stream querylens-phase0-db-1 querylens-phase0-api-1 querylens-phase0-worker-1 querylens-phase0-gateway-1
docker compose exec -T db sh -c 'df -h "$PGDATA" && df -i "$PGDATA" && du -sk "$PGDATA" && du -sk "$PGDATA/pg_wal"'
docker inspect querylens-phase0-worker-1 --format '{{.RestartCount}} {{.State.OOMKilled}} {{.State.Health.Status}}'
docker compose exec -T worker cat /sys/fs/cgroup/memory.events
docker compose exec -T worker du -sk /tmp
scripts/verify-standard
```

The last command requires an idle lab and takes the exclusive lab lock. Check all services for restarts, health, memory pressure and temporary usage. Track PostgreSQL bytes, WAL, temp counters, host disk and inode headroom daily and around experiments. Proposed alerts are 75% disk or inode usage, sustained 80% of a memory cap, any OOM or unexpected restart, repeated timeouts or persistent failed readiness. At 90% storage stop admissions and investigate before new clones. Host alerts and a database volume quota still need implementation and testing. No automatic disk reclamation is assumed. Never remove database files, WAL or live temp files manually. Investigate abandoned sessions and allow PostgreSQL cleanup. Container tmpfs is released on stop. Keep large captures and private browser downloads outside Git.

[Docker local logging](https://docs.docker.com/engine/logging/drivers/local/) rotates three 10m files per long-running container. Inspect bounded logs locally with `docker compose logs --tail=50 worker api`. Review before sharing. Access logging is disabled. Early denials and gateway 429s may be absent from route logs, so add privacy-safe aggregate counters before public use. Do not enable body, cookie, SQL or parameter tracing.

- API health checks the process. Gateway health checks TLS routing to health without authenticating the rehearsal certificate. Verify pinned TLS separately. DB checks server readiness and worker health checks its socket. Readiness performs a real restricted query. During trials 429 can be expected. Retry after cleanup. Investigate persistent 503 or repeated 5xx, memory events and disk first.
- Worker and hosted API and gateway have [on-failure retries](https://docs.docker.com/engine/containers/start-containers-automatically/) capped at three. Health failures alone do not trigger these retries. DB recovery and startup after a daemon or host restart require operator checks. Allow API 15 s within 20 s grace, worker 35 s within 45 s and DB 60 s grace. Gateway receives SIGQUIT. Avoid forced kills. A lost ID or failed response does not prove completion.
- A bare Compose up after restart recreated the worker with UID 1000 instead of 501 in the first drill. It failed closed on /coord/admission and reached seven retries under the previous unlimited policy. Restore the correct UID, without widening permissions. Use the matching Compose files and preserve the production environment when recreating containers. The corrected restart removed a deliberately created candidate-only index and restored baseline equality. If verification fails, keep traffic stopped. Do not regenerate source or baseline.
- On API replacement also recreate the gateway so Nginx resolves the new address. After DB disruption stop gateway, API and worker, recover the DB first, then start worker, API and gateway in order. Check manifests, readiness and disabled capability before resuming. Worker restart loses jobs. API restart loses owners, issued proposals and rate windows. Browser copies can outlive sessions.

## Backup, update and rollback

1. Save the release commit, Compose files, selected limits, image digests, frontend artifact and migration version. Export important reports privately. Stop all services including DB and verify clean shutdown. Snapshot the complete named data and local history volumes separately using the host's volume backup tooling. Include WAL, permissions and numeric owners. Back up matching .lab/admin and .lab/reader separately in encrypted secret storage. Keep off-host copies, checksums, retention and access logs. Browser history is outside these volumes. Follow [PostgreSQL's whole-cluster backup guidance](https://www.postgresql.org/docs/17/backup-file.html).
2. Test restore on an isolated host with no public ports. Restore into fresh empty volumes, never over the live set. Use matching PostgreSQL major, platform, release, UID and secrets. Start DB, then recreate catalog, coordination and services with the profile helper. Check all manifests, readiness, saved record counts and selected private export equality. Check hosted history isolation again. No actual backup restore was attempted on the developer's volumes.
3. For updates build and test a separate checkout or artifact before maintenance. Do not edit bind-mounted live code or dist in place during traffic. Drain, back up, stop, switch release and pinned images, then restart and verify. Never mix the two API profiles. Keep the previous artifact and volume set through acceptance.
4. Roll back for failed readiness, missing history, integrity differences or unexpected 5xx. Stop traffic, preserve the failed set for diagnosis, restore the known-good release and matching configuration. If storage formats changed, attach verified restored copies from the same recovery point. Never force a SQLite downgrade. Recheck health, mount isolation, manifests, representative reports and the gate before reopening private access.

## TLS, network and secrets

The seven-day local certificate is for 127.0.0.1 only. Check with `openssl x509 -in .lab/tls/cert.pem -noout -dates -checkend 86400`. Keep private keys outside the image. Rehearsal replaces expired or near-expiry local material. For any future approved public configuration assign a certificate owner, trusted issuer and renewal automation. Alert ahead of expiry, validate SAN, key pairing and full chain, stage replacements atomically, test Nginx configuration, reload and verify externally trusted TLS in the approved environment. Retain a valid previous certificate for rollback. Update the exact host in Nginx, both health probes and API origin together. Never reuse local keys or trust exceptions.

Keep database and worker offline, API internal and gateway ingress on loopback here. Verify host firewall and Docker forwarding together. Deny unnecessary gateway egress at the host and test policy before exposure. Keep build downloads separate. For suspected credential compromise stop service, rotate database roles and their matching secret files together under trusted administration, replace affected keys, invalidate volatile sessions by restarting, verify manifests and review access. Never place secrets in Compose arguments or checked-in environment files.
