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
