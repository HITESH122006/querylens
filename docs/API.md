# QueryLens HTTP API v1

The browser uses same-origin `/api/v1`. The direct local base URL is `http://127.0.0.1:8000/api/v1`. See [Pydantic models](../backend/app/schemas/models.py) and [OpenAPI](http://127.0.0.1:8000/openapi.json). All POST requests use application/json. Additional request fields are rejected.

| Method and path | Successful response |
|---|---|
| GET /health | Process status and application version, independent of PostgreSQL |
| GET /readiness | Database and analysis flags after a restricted real profile and catalog check |
| GET /capabilities | Supported subset, exclusions, modes and numeric budgets |
| GET /datasets | Active dataset array with id, version, description, table_count and row_count |
| GET /datasets/{dataset_id}/schema | Catalog snapshot with columns, type names and OIDs, nullable and primary flags, foreign key targets, index definitions and keys, exact counts, estimated rows and pages |
| POST /queries/validate | Query input with dataset_id and sql. Result includes status, semantic and findings |
| POST /analyses | Query input plus required mode estimated or actual. Returns source, dataset_id, mode, raw, normalized, operations and recommendations |

Try the standard dataset from a terminal.

```sh
base=http://127.0.0.1:8000/api/v1
curl -fsS "$base/datasets"
curl -fsS "$base/datasets/standard/schema"
curl -fsS "$base/queries/validate" -H 'Content-Type: application/json' \
  -d '{"dataset_id":"standard","sql":"SELECT id FROM orders WHERE customer_id = 814"}'
curl -fsS "$base/analyses" -H 'Content-Type: application/json' \
  -d '{"dataset_id":"standard","sql":"SELECT id FROM orders WHERE customer_id = 814","mode":"actual"}'
```

**Validation.** A valid request returns HTTP 200 with `supported`, `unsupported` or `invalid`. PostgreSQL semantic status is `passed`, `failed` or `not_checked`. A policy failure skips the server. A parser failure can be invalid before the server runs. Validation uses estimated EXPLAIN. Runtime failures remain possible.

**Plans.** The raw object is the PostgreSQL JSON EXPLAIN document inside the single-element envelope. Estimated mode only plans. Actual mode executes with ANALYZE, TIMING and BUFFERS. Neither returns result rows. Normalized data includes planning_ms, execution_ms and recursive root with id, parent and children. Operator fields retain PostgreSQL spelling. Costs are optimizer units. Row counts and actual node times are per loop. Inclusive buffers and times overlap across nodes. Missing values are null. Operations lists recognized types, while the tree retains all nodes.

**Findings.** SCAN01, DUP01, BROAD01 and CARD01 use the [existing evidence checks](../ARCHITECTURE.md). Each contains rule, node, evidence, explanation, action, preconditions, limitations, nullable tradeoff and status `unverified`. Estimated profiles have no measured evidence. LIMIT suppresses these rules to avoid early-stop artifacts.

**Failures.** Application errors use a code and a safe message. Expect 400 or 403 for a disallowed host or origin, 404 for inactive datasets, 408 for a slow upload, 413 for size limits, 415 for non-JSON, 422 for bad input or a rejected analysis, 429 for capacity, 503 for unavailable resources, database or catalog, 504 for timeout or cancellation and 500 for unexpected failures. A disconnected client may receive no response. The HTTP server can reject malformed traffic before application routing.

**Configuration.** `QUERYLENS_ENV` accepts development (default) or production. Both accept browser origins on localhost or 127.0.0.1 over HTTP on ports 4173 and 8000. Development adds 5173. `QUERYLENS_CONCURRENCY` accepts integers 1–4, default 2. Set either variable before `scripts/api`. The scripts pass the local numeric user ID to Compose for secret file access. No external database setting exists. PostgreSQL enforces 5 s per statement, 500 ms lock waits, 4 MiB work memory per operation and 32 MiB temporary files per process. Request bodies allow 16 KiB within 5 s and responses allow 1 MiB. The [SQL contract](../REQUIREMENTS.md) separately limits SQL to 8,192 bytes.

## Optimization and experiments

All paths below use the same v1 prefix, local origin rules, JSON body and size limits. Extra request fields, DDL, caller-selected targets, candidate SQL and protocol overrides are forbidden. The [models](../backend/app/schemas/models.py) and local OpenAPI schema define field types and nullability.

| Method and path | Request | Response |
|---|---|---|
| POST /optimization/candidates | Query with dataset_id and original sql | 200 Proposals with candidates and unsupported explanations. Performs a real actual profile. |
| POST /experiments | Start with only candidate_id, a 64-character lowercase hex string | 202 Experiment with a UUID and queued status. Approval is checked again during preparation. |
| GET /experiments/{experiment_id} | UUID path parameter | 200 Experiment with live status or final results |
| POST /experiments/{experiment_id}/cancel | UUID path and empty JSON object | 200 Experiment. Queued work cancels immediately. Active work sets cancel_requested. Poll until completed_at is set. Terminal jobs are unchanged. |

`Candidate` includes candidate_id, query_fingerprint, dataset_id, dataset_version, schema_fingerprint, rule, kind, relation, columns, index_method, rewritten_sql, preconditions, evidence, limitations, tradeoff and validation. The index proposal is structured as method, relation and ordered keys. A DATE proposal carries only the generated SQL in rewritten_sql. Eligible means suitable for testing. SCAN01 and BROAD01 require registered equality keys. DATE01 and ORDER01 are experiment rules. CARD01 and DUP01 remain diagnostic.

`Experiment` includes experiment_id, candidate_id, status, measured_trials, total_trials, created_at, completed_at, cancel_requested, error and results. UTC timestamps use ISO 8601. Status progresses through queued, preparing, verifying, warming_up, benchmarking and verifying again for isolation checks. Polling may skip short stages. Terminal states are completed, failed, cancelled and timed_out. Measured progress counts attempted executions across both sides, up to 40. A completed experiment can still reject the proposal.

`Results` exposes outcome, explanation, summary, equivalence, index, estimates, profiles, warmups, pairs, baseline_intact, candidate_data_intact, cleanup_verified and wall_ms. Partial evidence is retained on interruption. Arrays use baseline then candidate even when candidate ran first. Each trial carries execution_ms, planning_ms, shared_hits, shared_reads, temp_reads, temp_writes, error and sqlstate. A missing interrupted sample has null metrics. Estimates are PostgreSQL JSON and profiles use the Analysis model. Index fields are server-generated ddl, build_ms and bytes. The summary reports median, minimum, maximum and inclusive iqr per side, candidate minus baseline delta_ms, change_pct, speedup, wins, losses, ties, failed_pairs and the frozen classification. The top-level outcome is authoritative.

`Check` reports status, optional reason, rows and bytes per side, ordered, type OIDs, optional same_snapshot_except_all and wall_ms. Only equivalent_on_dataset permits measured_improvement or measured_regression. Different results mean rejected. Unsupported types or incomplete comparison are inconclusive. See the [protocol](../BENCHMARKS.md).

The API returns 409 stale_candidate for unknown or expired IDs, 404 for unavailable jobs, 429 for a full queue or exclusive benchmark access and 503 for an unavailable worker. Malformed IDs and extra parameters return 422. Async errors include stale_candidate, database_error, worker_error, timeout, response_limit and cleanup_failed. Refresh metadata after trusted changes. Recent IDs and results are volatile. Local history can persist a terminal result explicitly.

```sh
base=http://127.0.0.1:8000/api/v1
curl -fsS "$base/optimization/candidates" -H 'Content-Type: application/json' \
  -d '{"dataset_id":"standard","sql":"SELECT id FROM orders WHERE customer_id=814"}'
# Use an issued candidate_id and the returned experiment_id.
curl -fsS "$base/experiments" -H 'Content-Type: application/json' -d "{\"candidate_id\":\"$candidate_id\"}"
curl -fsS "$base/experiments/$experiment_id"
curl -fsS "$base/experiments/$experiment_id/cancel" -H 'Content-Type: application/json' -d '{}'
```

## Hosted admission and retries

Read the response code as well as HTTP status. API 429 `busy` signals capacity, `benchmark_active` signals exclusive work and `rate_limit` signals a quota window. Respect Retry-After when present. A gateway denial may lack JSON. Do not automatically resubmit an experiment after a lost response. See [workload observations](PERFORMANCE.md) and [operator recovery](OPERATIONS.md).

## Phase 4 additions

The local OpenAPI document contains 16 paths and 17 operations. The hosted application omits OpenAPI and the five SQLite operations. `GET /capabilities` includes `profile` (local or hosted) and effective boolean `experiments`. The browser uses `/api/v1` through the Vite proxy or gateway. An optional Vite build-time `VITE_API_BASE` must be a relative rooted path ending in `/api/v1`. A custom prefix requires matching gateway routing. Requests reject redirects.

Hosted clients bootstrap with `GET /api/v1/capabilities` and `X-QueryLens: 1` before starting other requests. Retain the host-only `__Host-querylens` cookie, set Secure, HttpOnly, SameSite=Strict and Path=/. The private health check needs the configured Host only. All other hosted requests require the custom header and a valid visitor, except capabilities can initialize a visitor. The request must match the exact configured Host and any supplied Origin. Unsafe methods require Origin. Cross-site fetch metadata is rejected and there is no hosted CORS allowance. A visitor session lasts two hours by default. Reload after expiry to create a new session. New sessions cannot reclaim old jobs.

| Operation | Contract |
|---|---|
| GET /analyses/{analysis_id} | Return a recent owned analysis by UUID, including original evidence and provenance. |
| POST /history/analyses/{analysis_id} | Local only. Send `{}` to save a recent analysis. |
| POST /history/experiments/{experiment_id} | Local only. Send `{}` to save a terminal worker result. Includes failures and partial samples where available. |
| GET /history | Local only. Bounded array of summaries, newest first. |
| GET /history/{record_id} | Local only. Return the summary, format_version 1 and full evidence. |
| DELETE /history/{record_id} | Local only. Delete a record and return 204. |

The analysis response adds `analysis_id`. Both live analyses and experiments include `provenance` with SQL, dataset ID and version, schema version and fingerprint, PostgreSQL version, UTC capture time and optional issued proposal. For experiments capture time describes the original proposal profile. Use the job timestamps for the experiment. A save returns record_id, kind, sql, dataset_id, saved_at and outcome. An identical save returns the first summary while the live source remains available. No body metrics are accepted.

Unknown, expired and foreign analyses or jobs return 404. A stale or unissued proposal returns 409. A nonterminal save returns 409. Hosted session expiry returns 401. Disabled submission and invalid origin return 403. API limits return 429 with Retry-After, including separate windows for status and cancellation. Storage capacity returns 507, excess evidence 413 and inaccessible storage or unsupported migrations 503. See [operational limits](DEPLOYMENT.md#admission-and-lifecycle).

```sh
base=http://127.0.0.1:8000/api/v1
curl -fsS -H 'Content-Type: application/json' -d '{}' "$base/history/analyses/$analysis_id"
curl -fsS "$base/history"
curl -fsS "$base/history/$analysis_id"
```

The Reports page produces JSON v1 with report_id, format_version, provenance, methodology, limitations and the full record. The print representation uses the same evidence. Neither operation sends measurements to a report server. See [an actual export](verification/phase4/experiment.json).
