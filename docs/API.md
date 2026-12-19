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
