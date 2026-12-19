# Requirements and scope

## Phase 0

Validate an isolated, PostgreSQL 17-only laboratory on Apple Silicon. The acceptance criteria cover server-backed validation, reproducible data, normalized plans, four explainable heuristics, measured improvements, negative controls, bounded equality checks and independent database protection. The [gate register](HANDOFF.md) lists G01–G17.

## SQL contract

The input is one ASCII SELECT of at most 8,192 bytes, 300 syntax nodes and depth 32, without comments, semicolons, quoted identifiers, explicit casts or schema qualification outside shop. Columns and aliases must be ordinary identifiers. Tables are customers, categories, products, orders and order_items. PostgreSQL resolves names, grouping and types in the original statement. A successful AST check alone does not mean the query is valid.

- Allow literals, plain projections, comparisons, boolean logic, NULL checks, BETWEEN, IN including one SELECT subquery, equality joins between columns, WHERE, GROUP BY and HAVING.
- An explicit LEFT JOIN must reference both sides, use an id key and be the sole join. PostgreSQL can still reject ill-typed predicates.
- The exposed function nodes are COUNT, SUM, AVG, MIN, MAX and EXTRACT of YEAR from a column. Unrecognized nodes fail closed.
- ORDER BY needs a single base relation, plain column keys including id, no projection alias and no grouping. LIMIT needs this order and a literal from 1 to 10,000. More elaborate deterministic orderings are outside the supported subset.
- Reject modifications, administration, locking, CTEs, transaction control, additional statements, set operations, window expressions, unapproved functions and relations. The policy intentionally rejects some safe PostgreSQL statements.

The single rewrite targets a whole WHERE equality on EXTRACT(YEAR FROM created_on) on unaliased orders. The orchestrator inspects the actual column OID and permits DATE only, years 1000–9998. The lower bound is January 1 inclusive, the next January 1 exclusive. NULL fails both predicates. Original and candidate must pass bounded type and row comparison. A second check compares both multiset differences in one snapshot. Timestamp semantics and unrestricted transformations remain out of scope.

## Budgets and acceptance

The lab runs one benchmark session at a time. The [protocol](experiments/definitions/protocol.json) governs the paired trials. Queries have a 5 s statement timeout and a 500 ms lock timeout. Results must fit 100,000 rows and 16 MiB of typed wire payload per variant. Performance evidence must come from local standard data. Shared CI checks correctness only.

## Phase 1 · local analysis

The API exposes the active standard or small shop baseline. The browser cannot choose a connection, candidate clone, role, SQL rewrite or DDL. Its workflow covers dataset discovery, SQL editing, validation, estimated or actual analysis, inspection of every plan node and unverified findings. Overview explains the subset and budgets. Schema Explorer shows catalog columns, types, keys, indexes, rows and statistics. Optimization Lab, History and Reports remain labeled as deferred.

[The versioned contract](docs/API.md) defines seven routes. Validation distinguishes unsupported policy, SQL errors and successful PostgreSQL checks. A plan request passes the same unmodified SQL through policy and PostgreSQL. Estimates carry no invented measurements. Actual analysis measures PostgreSQL execution separately from planning and API latency. Recommendations have no automatic effect. The DATE candidate and bounded comparison still belong solely to the trusted experiments.

The HTTP request and response budgets are 16 KiB and 1 MiB. The existing 100,000-row and 16 MiB comparison budgets apply to experiments. Analysis returns plans only. The API defaults to two simultaneous database requests and rejects excess work. No history, authentication, external targets, public service, benchmark orchestration, index changes, AI or report export are included. See the [handoff](HANDOFF.md) for acceptance evidence.

## Phase 2 · local optimization experiments

An actual profile can nominate registered single-key B-trees, the exact Phase 0 F ordered scan or the existing DATE transformation. The broad status filter is a negative control. Existing indexes and diagnostic findings do not authorize changes. Explicit selection is required. The worker revalidates the original query, catalog, eligible ID, dataset version and checksums. Client DDL, rewritten SQL, timing settings and external targets are excluded.

The [eleven-route contract](docs/API.md) retains the analysis budgets. Experiments add one active slot, two waiting slots, a five-minute work deadline, per-statement limits and cancellation. The Phase 0 protocol, complete comparison budgets and classification thresholds remain fixed. A mismatch means rejection. An unavailable comparison precludes a measured verdict. Keep raw samples, failures and both profiles visible. Cleanup restores a disposable clone and preserves the baseline. The Lab has no persistent history. Authentication, public execution, external databases, AI, exports and unrestricted transformations remain outside scope.

## Phase 3 · local frontend

The four active routes share the dark interface, active dataset and connection state. Support desktop, tablet and phone layouts, keyboard controls, alternative table views and direct entry. Use server metadata for all counts, keys and edges. Keep estimates, recorded measurements and unavailable metrics distinct. Present cost in planner units and show actual rows and times per loop. Never total inclusive parent and child counters.

Analysis must invalidate edited SQL, discard stale replies and support cancellation. Preserve proposal evidence, restrictions and explicit start. Show actual worker progress, failures, cleanup, equivalence and verdict. Compare measured pairs, execution distributions and root blocks with numerical alternatives. Keep profile comparison independent of the repeated timing trials. A mismatch overrides favorable timing. The [Phase 3 register](HANDOFF.md) maps these requirements to verification.

The eleven endpoints, safety limits, supported transformations and experiment protocol are unchanged. History, exports, deployment, authentication, additional engines, external connections and AI remain out of scope.

## Phase 4 · shared live profiles

This section supersedes the earlier deferrals for history, reports, anonymous ownership, monitoring recovery and deployment rehearsal.

1. Keep the SQL contract, restricted reader, worker revalidation, registered transformations, measurement isolation, timeout, equivalence and cleanup controls above. Accept custom supported queries against the synthetic baseline in either profile.
2. Save a complete estimate, profile or terminal job only on an explicit action. Preserve unsuccessful and unavailable evidence. Reject excess size or capacity without replacing another record. Local writes resolve server-owned evidence, hosted writes stay in this browser profile.
3. All six pages support direct navigation. Search and filter history, inspect saved plans and comparisons, confirm deletion and export v1 JSON or print. Put provenance, SQL, versions, caveats, distributions, raw samples and authoritative outcomes in the report where applicable.
4. Reconcile tab monitoring with the current server job. Reuse a valid anonymous session. Reject expired and foreign references before any worker action. Isolate cancellation and cleanup from analysis quotas. Never auto-submit on recovery.
5. Use one same-origin browser client. Require HTTPS configuration, host and origin checks, bounded visitors, work and storage for the hosted profile. Default public experiments off. Only rehearse on loopback. Refer to the [runbook](docs/DEPLOYMENT.md) and [acceptance evidence](HANDOFF.md).

Public launch, accounts, arbitrary targets or DDL, optimizer expansion, distributed scheduling, AI and a separate static app remain excluded.
