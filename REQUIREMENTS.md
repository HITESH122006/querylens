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

Production work remains subject to explicit approval. Future scope includes SQL editing, schema exploration, interactive plans, evidence-backed recommendations, benchmark reports, SQLite history and a recorded portfolio demo. No general database connectivity or AI services are in this phase.
