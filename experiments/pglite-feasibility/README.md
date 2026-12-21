# QueryLens · PostgreSQL in a browser worker

**Phase 5B.2 · local technical experiment · 21 December 2026**

[Decision and measurements](FEASIBILITY_REPORT.md) · [Frozen protocol](ACCEPTANCE.md) · [Future integration](INTEGRATION_ASSESSMENT.md) · [Chrome evidence](results/chrome/)

This directory contains a standalone TypeScript/Vite probe. The native QueryLens application remains primary. No production provider, public release, persistent database or network database connection is included.

## Reproduce

Use the repository checkout including the existing frontend types and archived standard manifest. The tested environment was Apple M5, 16 GiB, arm64 macOS 26.6, Node 26.13.1, npm 11.20.0 and installed Google Chrome 159.0.8154.108. Use a foreground session on a comparably provisioned desktop. Close other heavy applications first. The full run starts independent headless Chrome processes sequentially and reads their RSS with macOS `ps`.

```sh
cd experiments/pglite-feasibility
npm ci --ignore-scripts --no-audit --no-fund
npm run verify
npm run compat
```

- With a populated npm cache the first command also works with `--offline`. No global installs or browser downloads. Port 4173 on 127.0.0.1 must be free. The initial install needs the registry unless cached.
- `verify` runs `npm run build` (strict TypeScript check, then Vite), `npm test` (Node's test runner), `node tests/browser.mjs` (starts and closes static preview), then `node tests/check.mjs` (recomputes gates, equivalence and trial summaries from disk). No app services are needed. Vite warns about externalized Node branches and upstream Emscripten eval usage. Review CSP before release.
- `compat` is a separate optional integration **test** using the already installed dependencies in `../../frontend/node_modules`. It builds the existing Plan component in memory with Vite, then tests the previous run's real JSON in an empty Chrome page. It writes no frontend files. Skip this check if that installation is absent. The proof's production bundle never imports React or the application at runtime.
- Default output is ignored `results/local/`. Use `OUT=results/another-run npm run verify` and the same OUT for compat to keep separate runs. To audit the committed final evidence without a browser, run `OUT=results/chrome node tests/check.mjs`. Do not point a fresh measurement at the archived folder.
- Optional macOS check with preconfigured Safari automation and free ports 4173 and 51987, `node tests/safari.mjs`. It starts its own loopback preview and requests one temporary session. It leaves browser settings unchanged. Both local attempts failed at session creation. See [browser availability](results/browser-availability.md).

For manual use run the following in this directory and open [the preview](http://127.0.0.1:4173/). Stop with Ctrl+C.

```sh
npm run build
npm run preview
```

Choose a scale and **Initialize**. The editor takes a single shop SELECT without a trailing semicolon. Execute to see up to 100 sample rows, detected operations and both raw plans. For example, try

```sql
SELECT c.name, count(*)
FROM order_items i
JOIN products p ON p.id = i.product_id
JOIN categories c ON c.id = p.category_id
GROUP BY c.name ORDER BY c.name
```

Choose A, B or C for a fixed comparison independent of the editor. A and B build a controlled B-tree on the restored copy and remove it after measuring. C uses the existing date index. The standard scale has comparisons disabled to bound memory. Cancel terminates the worker immediately. Choose Initialize to rebuild. Reset replaces the current database. Closing the tab discards all database state.

## Boundaries

- [main.ts](src/main.ts) owns a single active request, status, raw JSON, 50 ms heartbeat, timeout and worker termination. The test interface on `window.lab` exercises these same paths.
- [worker.ts](src/worker.ts) loads local WASM, the runtime filesystem and parser before starting PGlite. [dataset.ts](src/dataset.ts) adapts the shop DDL and seeded SQL from [the existing generator](../../feasibility/datasets/generator.py). Only fixed scale constants enter generated statements. There is no native setup path. A table-by-table COPY digest audit runs separately from startup.
- [policy.ts](src/policy.ts) admits a small AST subset. [plan.ts](src/plan.ts) uses a read-only transaction and local viewer role, profiles the original SELECT, bounds the separate preview and adapts real JSON using the [existing TypeScript contracts](../../frontend/src/types/api.ts). SQL and result text are displayed as text.
- [bench.ts](src/bench.ts) restores and verifies an independent candidate, collects exact result cells, rejects mismatches, runs balanced pairs and checks cleanup. The driver blocks every URL outside the static build allowlist. Never place secrets or trusted data in this environment.
- [queries.mjs](tests/queries.mjs) lists the 19 valid queries and negative probes. The browser driver records first-run plan documents and every timing. Plain JSON files contain metrics and network logs. Gzip JSON contains plans and complete synthetic comparison results including the negative control. No database images are saved. For example, inspect a case with `gzip -dc results/chrome/case-C.json.gz | node --input-type=module -e 'import {readFileSync} from "node:fs"; console.log(JSON.parse(readFileSync(0)).value.summary)'`.

## Upstream capabilities and release considerations

Checked 21 December 2026. The following describes upstream interfaces. The report identifies what ran locally.

| Topic | Primary documentation and implications |
|---|---|
| Engine | The [official package](https://www.npmjs.com/package/@electric-sql/pglite/v/0.6.3) and registry latest tag were 0.6.3. The [changelog](https://github.com/electric-sql/pglite/blob/main/packages/pglite/CHANGELOG.md) records PostgreSQL 19.0. [Architecture](https://github.com/electric-sql/pglite#how-it-works) uses Emscripten, PostgreSQL single-user mode and a JS protocol bridge. The [source](https://github.com/electric-sql/pglite/blob/main/packages/pglite/src/pglite.ts) disables parallel workers. Single connection per instance. |
| JS, TypeScript and storage | The [API](https://pglite.dev/docs/api) supports async creation, parameterized query, trusted exec batches, transactions, result fields, parsers, blob COPY and data-directory tar export/import. The [filesystem matrix](https://pglite.dev/docs/filesystems) lists in-memory and IndexedDB on Chrome, Safari and Firefox. IndexedDB loads files in memory and flushes changed files. OPFS AHP needs a worker and has a Safari limitation. No minimum versions inferred. Persistence, contention and quota behavior were outside this in-memory test. |
| Execution | [PostgreSQL 19 EXPLAIN](https://www.postgresql.org/docs/19/sql-explain.html) describes JSON, actual execution, buffers and timing overhead. The PGlite API does not independently promise every plan field. Test each against the pinned runtime. |
| Concurrency and interruption | Upstream offers a [multi-tab worker](https://pglite.dev/docs/multi-tab-worker) with leader election. Here one dedicated module worker owns each disposable session. Synchronous WASM can prevent in-worker cancellation messages. No active-query AbortSignal in the reviewed public query options. A [worker termination](https://developer.mozilla.org/en-US/docs/Web/API/Worker/terminate) skips cleanup. |
| Hosting | Follow [Vite bundling guidance](https://pglite.dev/docs/bundler-support) for ES workers and explicit local modules and filesystem. Serve HTTP loopback or HTTPS, module JS and [WASM streaming MIME](https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/instantiateStreaming_static) correctly. Allow same-origin fetch and workers, WebAssembly compilation and secure-context Web Crypto for the audit. Test the actual CSP and asset paths in staging. This path uses no shared memory or third-party CDN. |
| Memory | Pinned engine code initializes 2,048 64 KiB WASM pages and allows growth to 32,768 pages (128 MiB initial, 2 GiB logical limit for that memory). This does not cap total process memory. Files, archives, copies, browser overhead and JS allocations add up. [Chromium heap reporting limits](https://developer.mozilla.org/en-US/docs/Web/API/Performance/memory) matter especially with workers. |

## Dependencies and attribution

[Lockfile](package-lock.json) pins the npm tree and integrity values. Runtime packages have no separately installed npm dependencies. Bundled code still needs review before distribution.

| Component | Review |
|---|---|
| @electric-sql/pglite 0.6.3 | npm declares Apache-2.0. The [upstream license section](https://github.com/electric-sql/pglite#license) offers Apache-2.0 or the PostgreSQL License for PGlite, with PostgreSQL source changes under the latter. Preserve [PostgreSQL copyright and permission notices](https://github.com/electric-sql/pglite/blob/main/POSTGRES-LICENSE) and the applicable engine notices. For the [Apache option](https://www.apache.org/licenses/LICENSE-2.0), include its license, preserve required notices and attribution, carry applicable NOTICE content and identify modifications. |
| @supabase/pg-parser 0.1.7 | [Package metadata](https://github.com/supabase-community/pg-parser/blob/main/packages/pg-parser/package.json) declares MIT. Its PG17 build references libpg_query 17-6.1.0. Retain the wrapper copyright and permission text, [libpg_query BSD-3-Clause notice and disclaimer](https://github.com/pganalyze/libpg_query/blob/17-6.1.0/LICENSE), PostgreSQL and applicable embedded dependency notices. The npm artifact and reviewed upstream root/package listings lacked standalone wrapper license text. Confirm attribution with upstream or change parser and retest before distributing. |
| Tooling | Vite 8.4.4 (MIT), TypeScript 5.9.3 and playwright-core 1.66.1 (Apache-2.0). Chrome and optional native frontend modules are local test tools. No browser binaries, compiled bundles or vendored dependencies are committed. |

F18 remains partial pending a complete redistributable notice set, including embedded dependencies. This engineering inventory leaves redistribution clearance open.
