# QueryLens

QueryLens is a local PostgreSQL 17 laboratory for exploring how the planner estimates a query and what happens when PostgreSQL runs it. The workbench connects to a synthetic shop through a restricted FastAPI reader. The [Phase 0 experiments](BENCHMARKS.md) remain independently reproducible.

## Explore the interface

| Page | What to inspect |
|---|---|
| [Overview](http://127.0.0.1:4173/overview) | Reader availability, active shop, exact totals, SQL limits and runnable examples |
| [Query Workbench](http://127.0.0.1:4173/workbench) | Monaco SQL, validation, estimated or actual plan, node details, recommendations and raw JSON |
| [Schema Explorer](http://127.0.0.1:4173/schema) | Searchable tables, ordered index keys, column definitions and interactive foreign keys |
| [Optimization Lab](http://127.0.0.1:4173/lab) | Proposal review, live progress, paired samples, equivalence and independent baseline and candidate plans |

These links use the local production preview. The development server uses port 5173 with the same paths. History and Reports are reserved for Phase 4.

## Open the workbench

Use Docker Desktop with Compose supporting healthcheck start_interval, a POSIX shell, OpenSSL and Node.js with npm. The tested Node version is 26.13.1 in [frontend/.nvmrc](frontend/.nvmrc). Run from the repository root. The first build and installation need registry access.

On a **new, empty lab only**, initialize standard data once. The generator replaces the lab databases. Skip this block when resuming with an initialized volume.

```sh
scripts/setup.sh
scripts/lab -m feasibility.datasets.generator standard
```

For normal startup, including the existing Phase 0 volume, run

```sh
scripts/api
npm --prefix frontend ci
npm --prefix frontend run dev
```

Open [Query Workbench](http://127.0.0.1:5173/workbench). The default join requests a real estimate. Select **Validate** to check SQL and **Run actual** to execute it under EXPLAIN ANALYZE. Select an operator to inspect its estimates and measurements. Try **Selective scan** and run actual analysis to inspect SCAN01 on standard data. [Schema Explorer](http://127.0.0.1:5173/schema) shows the catalog captured at startup. Only the active scale appears in the selector.

In the editor, press Ctrl or Command with Enter for actual execution. Add Shift for an estimate. Escape cancels an in-flight request while focus is in the editor panel. Changing SQL clears the previous plan. Select **Table view** for a path-ordered alternative to the graph. **Reset view** restores the initial framing. Use **Raw JSON → Copy JSON** to inspect the original PostgreSQL plan.

## Run an optimization experiment

Select **Selective scan**, **Broad filter**, **Order dates** or **Ordered limit**, then **Run actual** and **Review optimization candidates**. For an eligible scan you can also choose **Recommendations → Review in Optimization Lab**. Inspect the proposal and trade-offs before selecting **Start experiment**. The Lab shows real progress and supports cancellation. Inspect each plan, expand the paired trials and compare verification, planning, buffers and index cost with the median execution times.

The API sends only the original query and an issued ID to a private worker. The worker provisions the disposable candidate, runs the read-only comparisons and restores a fresh clone. One job runs at a time with two waiting slots. Database-backed analysis returns 429 while the worker has exclusive access. Switching pages within the app keeps the monitor active. A browser refresh loses the monitor and does not stop the worker. Restarting the worker clears job state. Run `scripts/api` while idle because it refreshes the catalog and recreates the worker and API. Never expose this lab publicly.

Switch the chart between median execution time, pairs, variability and root blocks. The change is candidate minus baseline. Check the absolute change alongside the speedup. Short bars can be less than a pixel tall. The numerical tables retain the individual trials. A faster mismatched result is rejected. Compare both profiles side by side on a wide screen or select one at a time on a phone.

See the [Phase 2 evidence](BENCHMARKS.md#phase-2-integration-measurements) and [acceptance record](HANDOFF.md).

Check [readiness](http://127.0.0.1:8000/api/v1/readiness), the [API guide](docs/API.md) or [local OpenAPI schema](http://127.0.0.1:8000/openapi.json). Stop Vite with Ctrl+C, then run `docker compose stop api worker db`. This preserves data. Restart with `scripts/api` and `npm --prefix frontend run dev` when packages are already installed.

For a local preview with the production origin policy, stop the dev server and run

```sh
QUERYLENS_ENV=production scripts/api
npm --prefix frontend run build
npm --prefix frontend run preview
```

Open [the built workbench](http://127.0.0.1:4173/workbench). The preview is for local use only. Return to the development origin policy with `scripts/api` in a shell without a production override. See [testing](TESTING.md) for all quality checks.

## Phase 0 reproduction

Stop the API and worker before rebuilding or benchmarking. These commands are optional and replace the private data. Choose an unused session prefix.

```sh
scripts/check.sh
scripts/experiments.sh local
scripts/lab -m feasibility.audit local
```

The check builds the tools, creates private credentials, starts PostgreSQL, runs unit tests, independently regenerates both scales twice and runs integration tests on standard data. Experiments add three separate sessions. Use a fresh alphanumeric prefix for each batch. Only the private QueryLens databases are rebuilt. Do not run the reset and experiment commands concurrently.

Inspect the committed evidence without taking new measurements after setup.

```sh
scripts/setup.sh
scripts/lab -m feasibility.audit verified
```

Stop with `docker compose stop db`. To delete only this project's disposable lab volumes and containers use `docker compose down --volumes`. The next check recreates them. Credentials in `.lab/` stay local. The DB and Phase 0 tools publish no ports. They require no remote data sources, API keys or host Python changes.

## Guide

- [Scope and SQL subset](REQUIREMENTS.md) and [architecture and trust boundaries](ARCHITECTURE.md)
- [Benchmark protocol and all outcomes](BENCHMARKS.md) and [verification commands](TESTING.md)
- [Decisions and licenses](DECISIONS.md) and [development record](DEVELOPMENT_LOG.md)
- [Gate evidence and handoff](HANDOFF.md) and [roadmap](ROADMAP.md)

The repository is MIT licensed. See [LICENSE](LICENSE) for the terms.
