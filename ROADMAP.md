# Roadmap

## Phase 0 · completed locally

The [acceptance register](HANDOFF.md) covers all 17 feasibility gates. The isolated experiment harness and both recorded batches remain available.

## Phase 1 · verified locally

FastAPI now serves a bounded analysis path over the existing reader. The React workbench supports Monaco editing, validation, real estimated and measured plans, React Flow node inspection, raw JSON and untested findings. The schema explorer uses PostgreSQL metadata. Merged through PR #2 with successful hosted verification.

## Phase 2 · merged

Optimization Lab runs approved index and DATE experiments with a bounded, isolated worker. Review the [results](BENCHMARKS.md#phase-2-integration-measurements) and [handoff](HANDOFF.md). Merged through PR #3. Hosted [PR](https://github.com/HITESH122006/querylens/actions/runs/50481663178) and [develop](https://github.com/HITESH122006/querylens/actions/runs/50483641777) verification passed.

## Phase 3 · verified locally

The four active routes share responsive navigation and reader status. Inspect normalized plans, catalog relationships, measured trials and independent comparison profiles. The [local acceptance register](HANDOFF.md) includes production Chrome coverage. Hosted Phase 3 verification remains pending.

## Phase 4 · deferred

Review persistent history and report exports after Phase 3 review and hosted checks. No Phase 4 implementation has started.

## Later work

Collect evidence for write cost, more data distributions, harder joins and skew before broadening advice. Keep the current SQL subset and fixed targets. A recorded local demo can show the workflow without exposing an execution endpoint.
