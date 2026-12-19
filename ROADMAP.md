# Roadmap

## Phase 0 · completed locally

The [acceptance register](HANDOFF.md) covers all 17 feasibility gates. The isolated experiment harness and both recorded batches remain available.

## Phase 1 · verified locally

FastAPI now serves a bounded analysis path over the existing reader. The React workbench supports Monaco editing, validation, real estimated and measured plans, React Flow node inspection, raw JSON and untested findings. The schema explorer uses PostgreSQL metadata. Merged through PR #2 with successful hosted verification.

## Phase 2 · merged

Optimization Lab runs approved index and DATE experiments with a bounded, isolated worker. Review the [results](BENCHMARKS.md#phase-2-integration-measurements) and [handoff](HANDOFF.md). Merged through PR #3. Hosted [PR](https://github.com/HITESH122006/querylens/actions/runs/50481663178) and [develop](https://github.com/HITESH122006/querylens/actions/runs/50483641777) verification passed.

## Phase 3 · merged

The four active routes share responsive navigation and reader status. Inspect normalized plans, catalog relationships, measured trials and independent comparison profiles. The [local acceptance register](HANDOFF.md) includes production Chrome coverage. GitHub verified [PR #4](https://github.com/HITESH122006/querylens/actions/runs/50485607774) and [develop f7fefbd](https://github.com/HITESH122006/querylens/actions/runs/50500782017).

## Phase 4 · live platform and rehearsal

One app now provides explicit SQLite saves locally, browser copies in the hosted profile, refresh recovery, structured reports, static frontend assets and a private HTTPS gateway to real PostgreSQL. Public experiment execution defaults off. The [handoff](HANDOFF.md) covers verification and outstanding risks. Original captures remain educational controls.

## Phase 5A · verified privately

Phase 4 merged through PR #5 at 175abd8. All [17 local gates](HANDOFF.md) passed. Review [resource evidence](docs/PERFORMANCE.md), [security findings](docs/SECURITY.md) and [operations](docs/OPERATIONS.md). No public deployment or experiment approval.

## Phase 5B · pending separate authorization

Prepare a private Linux validation target, remediate installer and image risks, test external controls and restore procedures, and review abuse resistance. Decide on public analysis separately from live experiments.

## Later work

Collect evidence for write cost, more distributions, harder joins and skew before broadening advice. Keep the SQL subset and database targets fixed.
