# QueryLens HTTP API v1

The base URL is `http://127.0.0.1:8000/api/v1`. See [Pydantic models](../backend/app/schemas/models.py) and [OpenAPI](http://127.0.0.1:8000/openapi.json). All POST requests use application/json. Additional request fields are rejected.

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

The API returns 409 stale_candidate for unknown or expired IDs, 404 for unavailable jobs, 429 for a full queue or exclusive benchmark access and 503 for an unavailable worker. Malformed IDs and extra parameters return 422. Async errors include stale_candidate, database_error, worker_error, timeout, response_limit and cleanup_failed. Refresh metadata after trusted changes. Recent IDs and results are volatile. No history endpoint exists.

```sh
base=http://127.0.0.1:8000/api/v1
curl -fsS "$base/optimization/candidates" -H 'Content-Type: application/json' \
  -d '{"dataset_id":"standard","sql":"SELECT id FROM orders WHERE customer_id=814"}'
# Use an issued candidate_id and the returned experiment_id.
curl -fsS "$base/experiments" -H 'Content-Type: application/json' -d "{\"candidate_id\":\"$candidate_id\"}"
curl -fsS "$base/experiments/$experiment_id"
curl -fsS "$base/experiments/$experiment_id/cancel" -H 'Content-Type: application/json' -d '{}'
```
