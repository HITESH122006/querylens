# Decisions and inventory

## Technical decisions

- Use pinned multi-platform Docker images. The Mac exposed only system Python 3.9.6 and no uv or Homebrew on PATH. Containers provided native ARM64 Python 3.12 without changing the host. Both image digests are in the build and Compose files.
- Keep PostgreSQL 17 only. The [PostgreSQL support policy](https://www.postgresql.org/support/versioning/) and [EXPLAIN reference](https://www.postgresql.org/docs/17/sql-explain.html) inform version and measurement choices. Database cloning avoids unrelated initial logical and physical differences. Statistics are sampled once per source.
- Keep SQLGlot for the closed subset. There was no fundamental incompatibility in the regression corpus. PostgreSQL remains authoritative. No pglast dependency was needed.
- Use separate trusted tools and reader service configurations, socket-only SCRAM and a disposable catalog ACL policy. Revoking default function execution exposed necessary built-in numeric and integer conversions. Narrow grants restored extraction and LIMIT. No unrestricted SQL is sent to the index builder.
- Compare complete typed bounded results across databases. The same-snapshot EXCEPT ALL check supplements the DATE rewrite only. Row hashes are used for dataset reproduction, never as a substitute for complete result comparison.
- Use a common initialized source for each batch and a fresh candidate for each case. Preserve null metrics, ordinary planner choices and all outcomes. Do not evaluate early-stop cardinality under LIMIT.
- Keep the approved future architecture. No frontend, FastAPI routes, history service or model dependencies are required to validate feasibility.

## Dependency licensing inventory

Runtime and test versions were read from the actual images and installed Python package metadata. See [requirements.lock](requirements.lock). Image layers contain additional operating system packages with their own notices. This application-level inventory is not a complete image SBOM.

| Dependency | Version or pin | License |
|---|---|---|
| PostgreSQL | 17.12 Debian bookworm, digest in compose.yaml | PostgreSQL License |
| CPython | 3.12.16 slim bookworm, digest in Dockerfile | PSF License |
| psycopg and psycopg-binary | 3.3.10 each | LGPL-3.0-only |
| SQLGlot | 30.41.0 | MIT |
| pytest | 9.2.0 | MIT |
| iniconfig | 2.3.1 | MIT |
| packaging | 26.4 | Apache-2.0 OR BSD-2-Clause |
| pluggy | 1.7.0 | MIT |
| Pygments | 2.21.0 | BSD-2-Clause |
| typing_extensions | 4.16.0 | PSF-2.0 |
| actions/checkout | [de0fac2](https://github.com/actions/checkout/commit/de0fac2e4500dabe0009e67214ff5f5447ce83dd) | MIT |
| Docker CLI and Compose | 29.10.1 and v5.8.1 locally | Apache-2.0, Docker Desktop has separate terms |

The local shell, Git and OpenSSL-compatible random generator are host prerequisites. No third-party dataset, hosted service or model is used.

## Phase 1 decisions · 19 December 2026

- Keep the original images, lockfile and Phase 0 modules. A second Docker build target installs [the backend lockfile](backend/requirements.lock), which includes the Phase 0 pins. The original CLI still uses the lab target. FastAPI, Pydantic, Uvicorn, Ruff, mypy and HTTP test dependencies are isolated from it.
- Export metadata under the trusted lab lock at startup. A read-only snapshot avoids giving catalog access or an administrator path to the API. This fits the fixed baseline. Same-scale changes by trusted operators require a refresh.
- Use a non-root API container and loopback-only publication on a dedicated Docker bridge. Docker Desktop did not publish the port on an internal-only bridge. The DB, trusted tools and Phase 0 reader remain in network mode none. Use one worker and a bounded admission count within the existing four-login limit.
- Keep SQL and plans in memory. Run an estimate on the initial example and require an explicit Run actual action for profiling. Each plan uses the original statement. Keep the DATE rewrite in the experiment harness.
- Use React, React Router, Vite, TypeScript, Tailwind CSS, Monaco, React Flow and Vitest with [exact direct versions](frontend/package.json) and [locked transitives](frontend/package-lock.json). Bundle the PostgreSQL grammar, worker and fonts locally. Override Monaco's DOMPurify dependency to 3.5.1 after npm audit flagged its bundled dependency version. The existing licensing table above covers Phase 0 only.

## Phase 2 · 19 December 2026

- Reuse the Phase 0 registry, SQL policy, clone and index routines, DATE transformation, plan extractor, classifier and typed comparator. Optional connection registration and trial checkpoints allow cancellation without changing the offline methodology.
- Restrict composite generation to the exact validated case F syntax tree. Its deterministic id tie-breaker, registered keys and six matching historical outcomes justify this narrow exception. No general index synthesis, join automation or query rewriting.
- Use a Unix socket, kernel file lock and one in-memory consumer. The worker independently validates IDs and uses a separate reader for SQL. No broker, privileged HTTP route or administrative secret in the API. Restore a pristine candidate after use because existing offline tests require both clones.
- Keep verification before warm-ups as in the frozen protocol. Recheck isolation after trials. Preserve individual timings and root counters, plus estimated and profiled plans. Suppress ratios at or below 0.001 ms. The final outcome takes precedence over performance when rows differ.
- A wrong-year substitution and forced slow statement exist solely in isolated Pytest fixtures. No HTTP request can enable them. CI checks correctness and recomputes saved evidence without requiring a speedup on hosted hardware.

## Phase 3 · 19 December 2026

- Keep React, TypeScript, React Router, Vite, Tailwind, Inter, JetBrains Mono, Lucide, Monaco and React Flow. Use shared dark surfaces, visible focus rings, text labels and distinct operation icons. Table alternatives preserve access when a dense graph must be zoomed.
- Reuse React Flow for the catalog. Reference depth and column order suffice for the fixed shop. The plan graph still uses the backend's normalized paths. The two graphs encode different relationships.
- Pin Recharts 3.11.3 (MIT) for grouped bars. Keep the linear zero origin even when the candidate is extremely fast. Label medians and expose trial values in tables. Keep planning, index build, verification, profile and paired execution measurements separate.
- Pin Playwright Core 1.66.1 (Apache-2.0) as a development dependency. The local production check uses installed Chrome. This adds no runtime browser driver or downloaded browser binary. The existing CI runs the new Vitest cases automatically.
- Keep only the active experiment selection in React memory. In-app navigation preserves polling, while refresh discards the UI context. History and cross-restart recovery require separate Phase 4 decisions.

## Phase 4 · live platform · 19 December 2026

- Supersede the static-only Portfolio Edition proposal. Use the same React production build, FastAPI handlers, restricted database and private experiment engine for both profiles. Static files serve the interface. Validation and plans still come from PostgreSQL. Recorded cases are read-only educational views with fixed original SQL, separate from editor state.
- Save only on explicit request. The local API resolves a live ID, retrieves server evidence and commits it to a separate SQLite volume. Keep authenticated session material out of saved records. For visitors use origin-scoped browser copies with clear limits and provenance. Sharing a browser profile shares access to its saved data.
- Retain a single Uvicorn process, anonymous server-side cookie sessions and volatile job ownership. Keep only a job ID in tab storage. Expiry requires a new manual workflow. No restart or replay is inferred from a missing job.
- Generate report v1 directly from saved evidence. Preserve nulls, planning, profile and paired timing distinctions, authoritative outcomes and partial samples. Standard browser printing avoids adding a PDF service.
- Pin Nginx in the Compose overlay for a single-host HTTPS rehearsal. Keep PostgreSQL and the worker offline, place FastAPI on an internal network and bind only the gateway to host loopback. The experiment switch defaults off. Existing local experiments are independent of that flag.
- An actual Compose recreation retained an earlier named history mount despite the rendered tmpfs configuration. The rehearsal removes only the stopped API container before creation. The hosted process verifies its own mount table and refuses unexpected persistent or privileged paths. A configuration rendering alone was insufficient evidence.

## Phase 5A · 19 December 2026

- Preserve the two-reader admission policy. The [local measurements](docs/PERFORMANCE.md) support profile B as the next private test target. Do not infer a public capacity guarantee from cgroup limits.
- Rotate service logs, bound crash retries and keep public experiments strictly opt-in. A UID mismatch during recreation informed the [restart instructions](docs/OPERATIONS.md).
- Keep the pinned application set and bundle third-party notices. Compress only static assets and measure initial JS including preloads. See [installer advisories and remaining review](docs/SECURITY.md).
