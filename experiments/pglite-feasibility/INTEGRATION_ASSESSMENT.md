# Integration assessment · Phase 5B.2

**Conditional GO for a small, desktop-first teaching edition.** Keep the native Docker edition authoritative for PostgreSQL 17 measurements, durable records and the full lab. This proposal follows the [Chrome measurements](FEASIBILITY_REPORT.md). No production integration was made.

## Smallest useful edition

Start with an explicit browser mode, 83,025 synthetic rows, a manual load button, a small query library, restricted custom SELECT, estimate and profile, the existing plan tree, inspector and raw JSON, and a visible reset. Display the engine, dataset, timing precision and ephemeral status throughout. Offer the small scale if initialization fails. Keep standard size out of the default flow until memory is validated across devices. Skip persistent history, public arbitrary DDL, automatic recommendations, background jobs and benchmark rankings initially. A fixed DATE lesson could follow after validation, with both plans and the equality check.

Before publication, resolve the parser notice, inventory bundled attribution, review the grammar mismatch, test a restrictive hosting policy and exercise physical devices and a second engine. Bound worker lifetime, avoid automatic retry loops and include an unsupported-browser state. Do not present the browser as a way to execute private or production SQL.

## Possible boundary

```text
Existing React views
        |
Analysis provider and capabilities
        |                         |
Native provider              Browser provider
        |                         |
Same-origin FastAPI          Dedicated worker
        |                         |
Native PostgreSQL 17         PGlite / PostgreSQL 19
```

Keep the native [client](../../frontend/src/api/client.ts) as one implementation. Select the provider explicitly at startup. Browser mode should have no HTTP fallback. Resolve capabilities, dataset/catalog, validation, analysis, cancel and reset through the provider. Gate optional proposals, jobs, history and reports on supported capabilities. Associate requests with a worker generation and discard stale results on abort, edit or reset. A browser abort destroys the in-memory session. A native request abort has different semantics.

Preserve [analysis types](../../frontend/src/types/api.ts) for the plan view. Add execution environment, exact engine, dataset signature, timing precision, measurement scope and storage lifetime to provenance before sharing or saving evidence. Keep browser records separate from the archived native namespace. Current upstream `source: "PostgreSQL"` alone cannot distinguish them. The experiment creates no durable IDs and supplies an empty recommendation list for rendering only.

## Feature assessment

Only the plan component was exercised against production UI code. Other rows are engineering estimates from source review. Complexity is relative to the existing implementation.

| Feature | Classification | Effort and evidence |
|---|---|---|
| Monaco SQL input | Reusable unchanged | Low. [Editor](../../frontend/src/components/SqlEditor.tsx) already loads a local worker and emits SQL. Verify chunk cost and keyboard behavior with a second worker. |
| Navigation, Workbench and connectivity | Requires partial reimplementation | Medium. [Connection hook](../../frontend/src/hooks/useConnection.ts) polls the API. Replace browser-mode polling, cancellation and stale analysis behavior with worker state. |
| Library and examples | Reusable with a small adapter | Low. Select examples that pass the browser policy, label scale-dependent filters and expose exclusions. |
| API contracts | Reusable with a small adapter | Medium. Core Analysis and PlanNode work. Map provider-specific capabilities, provenance and errors. Native HTTP, ownership and job semantics are separate. |
| SQL validation | Requires substantial reimplementation | High. Python [SQLGlot policy](../../feasibility/sql_validation.py) cannot execute directly in the TS worker. Maintain an allowlist and cross-provider acceptance fixtures. |
| Plan parsing and operations | Reusable with a small adapter | Low. Map the first QUERY PLAN document into root, paths, null metrics and summary. Preserve original JSON. Check new PG19 fields without expecting parallel nodes. |
| Plan graph, table and inspector | Reusable unchanged | Low. [Chrome component test](results/chrome/compatibility.json) verified all nodes and inspector values for both modes on a real nested plan. Production page integration and full styling remain untested. |
| Recommendation rules | Requires partial reimplementation | Medium to high. Port [SCAN01, DUP01, BROAD01 and CARD01](../../feasibility/recommendations.py) with valid leading-key metadata, simple predicates, loop, LIMIT and parallel exclusions. Reassess the 1,000-row work floor, 5% and 50% selectivity and 10×/100-row discrepancy thresholds per scale. Do not infer speed from a rule. |
| Schema explorer | Reusable with a small adapter | Medium. [Relations view](../../frontend/src/features/Relations.tsx) consumes Catalog. Supply exact keys, references, nullable columns, sizes and estimates from trusted local catalog queries. Current probe only checks counts, indexes and fingerprints. |
| Optimization Lab | Requires substantial reimplementation | High. Preserve comparison views where possible. Replace issued proposals, queue, polling, live job recovery and clone lifecycle with local bounded cases and explicit teardown. |
| Benchmark engine and charts | Requires substantial reimplementation | High. Pair statistics translate, but timers, caches, unavailable cancellation and process pressure change interpretation. Reuse charts after adapting results, with precision warnings. |
| Query equivalence | Requires partial reimplementation | Medium to high. Exact cells and typed bags worked for fixed cases. Add streaming bounds, supported value normalization and stable ordering checks before accepting new cases. |
| Analysis history | Reusable with a small adapter | Medium. [Hosted local repository](../../frontend/src/api/history.ts) already caps records and bytes. Use a distinct namespace, versioned evidence, explicit opt-in, quota handling and revalidation. Browser copies are mutable. |
| Report generation | Reusable with a small adapter | Medium. Supply complete Saved records to [Report](../../frontend/src/pages/Report.tsx). Mark browser timing, version and limitations in every export. Printing remains unverified. |
| Error handling | Requires partial reimplementation | Medium. Map parse errors, SQLSTATE, busy state, unsupported WASM, fetch failures, timeout, worker loss and storage errors to stable messages and retry actions. |
| Native persistent SQLite, server ownership and resumable jobs | Unsupported | A static origin cannot supply the existing trusted server identity, isolated service and durable job guarantees. |
| Native benchmark archive | Reusable unchanged | Low if included as read-only historical examples with explicit native provenance. No archive changes or browser remeasurement of native evidence. |
| Physical mobile operation | Unverified | Device testing needed for memory, background suspension, keyboard and touch. |

## Maintenance risk and scope

The reduced edition is a **medium** effort, concentrated in provider state, policy, recovery, capability gating and browser tests. Full Lab and policy parity is **high** effort. Keep one versioned schema and seed, golden COPY fingerprints, shared valid and invalid SQL fixtures and adapter contract tests. Compare semantic results across engines. Avoid exact plan shape or speed equality tests across versions. Recheck plan fields, timing floors, storage limits and licensing at every runtime upgrade.

Browser runtimes have per-tab memory, single-connection scheduling and no reliable server-side resource governor. Snapshot comparisons add another engine and transient buffers. The desktop timings cannot predict a memory-constrained phone, backgrounded tab or slow cold transfer. The origin can be inspected and modified by the visitor. Keep all provider data synthetic and local, never load native secrets and never send a failed browser query to the backend.
