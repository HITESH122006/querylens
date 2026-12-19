# Phase 0 development record

## 19 December 2026

1. Started from clean main at edccbaa, tracking origin/main. Created local develop at that base and feature/phase-0-feasibility from develop. The initial repository contained a README, MIT license and Python ignore rules. Preserved them and expanded the README and ignore rules.
2. Inspected macOS 26.6, arm64 M5, 16 GiB memory, disk and Docker. The system Python was 3.9.6. Chose a pinned Python 3.12 container and verified both official images were arm64. Left existing unrelated containers untouched.
3. Created the socket-only lab, cloned synthetic databases and independently regenerated both scales. Revoking default catalog function access initially broke the implicit conversions for EXTRACT and LIMIT. Added the required numeric and integer conversions and verified all cases through the reader. Committed the protocol and generation evidence in 91e1d0d before measured trials.
4. Implemented policy, JSON plans, four rules, bounded typed comparison, the DATE rewrite and the paired trial runner. Restored default JIT before performance runs. The native batch completed three sessions with four improving cases and two inconclusive controls. The first complete Pytest run passed 180 tests. See b8cb175.
5. An audit identified a false cardinality warning for F because LIMIT stopped child execution early. Excluded limited queries from that heuristic, tightened LEFT JOIN checks and collection guards, added tests, CI and a saved-plan audit. No recorded measurement was edited and no performance threshold changed.
6. Ran scripts/check.sh with another independent rebuild, followed by scripts/experiments.sh verified. All 191 tests passed. Recomputed both batches from the raw plans. B moved from small slowdowns to small speedups, and E varied in direction. Both remained inconclusive. See 10a7f86 and the [benchmark record](BENCHMARKS.md).
7. Completed repository documentation and local gate review. No remote branch, deployment, merge or production feature was created.
