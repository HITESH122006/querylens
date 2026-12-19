# Roadmap

## Phase 0 · completed locally

The [acceptance register](HANDOFF.md) covers all 17 feasibility gates. The isolated experiment harness and both recorded batches remain available.

## Phase 1 · verified locally

FastAPI now serves a bounded analysis path over the existing reader. The React workbench supports Monaco editing, validation, real estimated and measured plans, React Flow node inspection, raw JSON and untested findings. The schema explorer uses PostgreSQL metadata. Merged through PR #2 with successful hosted verification.

## Phase 2 · verified locally

Optimization Lab runs approved index and DATE experiments with a bounded, isolated worker. Review the [results](BENCHMARKS.md#phase-2-integration-measurements) and [handoff](HANDOFF.md). Hosted Phase 2 verification is pending a push.

## Later work

- After review, improve comparison charts and Lab presentation in Phase 3.
- Add evidence for write cost, more data distributions, harder join shapes and skew before broadening advice.
- Consider interactive schema diagrams, Recharts comparisons, SQLite history, structured reports and browser automation. Record a local demo without publishing a SQL execution endpoint.

Keep the current SQL subset and fixed targets. Phase 3 has not started.
