# Measured Phase 0 results

## Frozen protocol

Commit 91e1d0d contains the [protocol](experiments/definitions/protocol.json), [cases](experiments/definitions/cases.json) and manifests before timed trials. No threshold changed. Each session runs in a fresh Python container with new connections, a new baseline clone and a fresh candidate clone per case. Sessions share a PostgreSQL server and a source within each batch. The second batch followed another independent dataset rebuild. Normal planner settings, JIT on, no forced scan or join algorithms. Buffers and OS cache are shared and uncontrolled. There is no cold-cache claim.

Per case and variant, collect an estimated JSON plan, a detailed ANALYZE BUFFERS TIMING ON profile, a bounded result comparison, three warm-ups and twenty measured ANALYZE BUFFERS TIMING OFF trials. Within each phase baseline goes first on odd pairs, candidate first on even pairs. The 5 s statement timeout and 300 s case deadline were in force. The primary metric is PostgreSQL Execution Time in milliseconds. Planning Time, index build wall time, result verification wall time and full case duration are separate. Execution excludes client result transfer. Ratios near the timer resolution are sensitive to rounding.

Improvement requires successful dataset equivalence, 20 complete pairs, no failed measured trial, at least 10% median reduction relative to baseline, strictly more than 1 ms saved and at least 16 paired wins. Regression uses the corresponding increase and losses. Otherwise the outcome is inconclusive. These operational criteria do not test statistical significance. IQR is the inclusive 75th minus 25th percentile. A negative percentage means faster. Speedup divides the baseline median by the candidate median.

## Findings

| Case | Observed change | Equivalent rows per side | Outcome in all six sessions |
|---|---|---:|---|
| A | orders.customer_id B-tree replaced a sequential scan with bitmap access | 9 | Improvement |
| B | orders.status B-tree was ignored for paid orders, 88% of the table | 88,000 | Inconclusive |
| C | DATE range used the existing date index via bitmap access | 4,862 | Improvement |
| D | order_items.order_id B-tree changed a hash join to a nested loop with index access | 27 | Improvement |
| E | Correlated refund predicates, unchanged query and schema as a control | 2,000 | Inconclusive |
| F | (amount, id) B-tree served ordered LIMIT via index-only scan in place of sequential scan and sort | 100 | Improvement |

E estimated 39 rows for 2,000 actual, about 51-fold underestimation. B changed direction between batches. Neither control cleared the absolute or paired-win thresholds. No measured regression or failed warm-up or measured trial occurred. C passed both typed comparison and bidirectional EXCEPT ALL on one snapshot. Only F compares the complete deterministic ordered sequence. All 36 case comparisons were equivalent on this dataset.

## Confirmatory batch

The suffix is the session number. IQR shows baseline then candidate. The [raw artifacts](experiments/results/) include min, max, planning and execution time, buffers, all trial plans, schema, settings and before/after profiles. Recompute with `scripts/lab -m feasibility.audit verified`.

| Case | Baseline ms | Candidate ms | IQRs ms | Change | Speedup × | Wins / 20 | Result |
|---|---:|---:|---:|---:|---:|---:|---|
| A1 | 2.0410 | 0.0125 | 0.1162 / 0.0050 | -99.39% | 163.28 | 20 | improvement |
| B1 | 4.9585 | 4.7075 | 0.9317 / 1.0180 | -5.06% | 1.05 | 10 | inconclusive |
| C1 | 6.5425 | 0.7260 | 0.9318 / 0.2015 | -88.90% | 9.01 | 20 | improvement |
| D1 | 10.0835 | 2.0960 | 0.5740 / 0.4053 | -79.21% | 4.81 | 20 | improvement |
| E1 | 2.6075 | 2.2095 | 0.5957 / 0.2110 | -15.26% | 1.18 | 12 | inconclusive |
| F1 | 7.8590 | 0.0110 | 1.5905 / 0.0050 | -99.86% | 714.45 | 20 | improvement |
| A2 | 1.8570 | 0.0070 | 0.0720 / 0.0010 | -99.62% | 265.29 | 20 | improvement |
| B2 | 4.6320 | 4.3695 | 0.8022 / 1.4610 | -5.67% | 1.06 | 10 | inconclusive |
| C2 | 6.7690 | 0.9625 | 2.3760 / 0.9595 | -85.78% | 7.03 | 20 | improvement |
| D2 | 10.3915 | 2.4130 | 1.0408 / 0.6355 | -76.78% | 4.31 | 20 | improvement |
| E2 | 2.3320 | 2.5945 | 0.9170 / 0.2698 | +11.26% | 0.90 | 10 | inconclusive |
| F2 | 7.8385 | 0.0140 | 1.2145 / 0.0075 | -99.82% | 559.89 | 20 | improvement |
| A3 | 1.8820 | 0.0070 | 0.0950 / 0.0020 | -99.63% | 268.86 | 20 | improvement |
| B3 | 4.1335 | 4.1120 | 1.3097 / 1.2722 | -0.52% | 1.01 | 8 | inconclusive |
| C3 | 5.3455 | 0.6215 | 0.4410 / 0.1175 | -88.37% | 8.60 | 20 | improvement |
| D3 | 10.1195 | 2.5030 | 0.4647 / 0.9430 | -75.27% | 4.04 | 20 | improvement |
| E3 | 2.4795 | 2.6615 | 0.3735 / 0.9167 | +7.34% | 0.93 | 10 | inconclusive |
| F3 | 7.7770 | 0.0110 | 1.4245 / 0.0025 | -99.86% | 707.00 | 20 | improvement |

| Case | New index bytes | Build ms range | Equivalence ms range |
|---|---:|---:|---:|
| A | 950,272 | 17.08–32.18 | 2.91–4.47 |
| B | 712,704 | 27.72–41.08 | 158.37–317.25 |
| C | None | — | 25.87–37.97 |
| D | 4,947,968 | 27.08–35.62 | 13.85–14.55 |
| E | None | — | 8.47–9.30 |
| F | 3,178,496 | 23.97–24.35 | 7.78–9.24 |

The common date index exists on both clones. Index sizes exclude future growth and write amplification. This read-only protocol does not quantify update cost.

## Original batch

Retained in native1–3.json.gz. The original analyzer emitted a spurious cardinality warning beneath F's LIMIT. The corrected analyzer suppresses that warning. The raw plans, latency data and classification logic are unchanged. Recompute with `scripts/lab -m feasibility.audit native`.

| Case | Baseline ms | Candidate ms | IQRs ms | Change | Speedup × | Wins / 20 | Result |
|---|---:|---:|---:|---:|---:|---:|---|
| A1 | 1.6855 | 0.0070 | 0.0212 / 0.0030 | -99.58% | 240.79 | 20 | improvement |
| B1 | 3.4510 | 3.7340 | 0.9950 / 0.6250 | +8.20% | 0.92 | 8 | inconclusive |
| C1 | 5.1820 | 0.6215 | 1.1637 / 0.1797 | -88.01% | 8.34 | 20 | improvement |
| D1 | 9.0960 | 2.2475 | 1.0117 / 0.2263 | -75.29% | 4.05 | 20 | improvement |
| E1 | 2.3020 | 1.9545 | 0.8527 / 0.1078 | -15.10% | 1.18 | 14 | inconclusive |
| F1 | 6.4350 | 0.0120 | 0.5917 / 0.0043 | -99.81% | 536.25 | 20 | improvement |
| A2 | 1.9085 | 0.0150 | 2.1140 / 0.0140 | -99.21% | 127.23 | 20 | improvement |
| B2 | 3.6590 | 3.8825 | 1.0487 / 0.9532 | +6.11% | 0.94 | 8 | inconclusive |
| C2 | 4.6985 | 0.5695 | 1.3572 / 0.1723 | -87.88% | 8.25 | 20 | improvement |
| D2 | 9.0335 | 2.1945 | 0.6608 / 0.4153 | -75.71% | 4.12 | 20 | improvement |
| E2 | 2.0870 | 2.0355 | 0.7610 / 0.0892 | -2.47% | 1.03 | 14 | inconclusive |
| F2 | 6.5910 | 0.0100 | 0.4965 / 0.0040 | -99.85% | 659.10 | 20 | improvement |
| A3 | 1.8030 | 0.0095 | 0.0353 / 0.0040 | -99.47% | 189.79 | 20 | improvement |
| B3 | 3.6340 | 3.7660 | 0.1670 / 0.5250 | +3.63% | 0.96 | 6 | inconclusive |
| C3 | 4.7655 | 0.5670 | 0.8615 / 0.0787 | -88.10% | 8.40 | 20 | improvement |
| D3 | 9.2915 | 2.0230 | 0.8767 / 0.3908 | -78.23% | 4.59 | 20 | improvement |
| E3 | 2.1795 | 2.0245 | 0.5642 / 0.1192 | -7.11% | 1.08 | 15 | inconclusive |
| F3 | 6.6535 | 0.0105 | 0.6488 / 0.0043 | -99.84% | 633.67 | 20 | improvement |

## G and H

The [verification transcript](experiments/results/verification.txt) records G's equivalence cases and H's policy, privileges, quotas, lock, timeout, cancellation and recovery checks. They are correctness experiments with no before/after latency claim. See [TESTING.md](TESTING.md).

## Resources and limitations

The Apple M5 host had 10 CPUs, 16 GiB RAM and about 327 GiB free on a 460 GiB filesystem at inspection. Docker reported 10 CPUs and 8,319,438,848 bytes. Other local containers remained running. Docker stats samples for the confirmatory batch reached 101.47% CPU and 169.4 MiB for PostgreSQL, 69.35% and 42.52 MiB for Python. Docker reports 100% per logical CPU. PostgreSQL data directory usage was 209,632 KiB before and 209,736 KiB after. The original batch sampled up to 150.1 MiB for PostgreSQL and 40.43 MiB for Python. See [original](experiments/results/native-resources.tsv) and [confirmatory](experiments/results/verified-resources.tsv) traces. These are samples and endpoint disk measurements, not absolute peaks or host-wide totals. WAL recycling, background load, sampling, caching and millisecond-scale work constrain generalization. Sub-millisecond timings are especially noisy. No claim extends to production distributions.

## Phase 2 integration measurements

19 December 2026, existing standard volume, PostgreSQL 17, warm shared buffers and uncontrolled OS cache. These are separate local integration observations. All Phase 0 artifacts above are unchanged. Three warm-ups and 20 alternating pairs per case used the [frozen protocol](experiments/definitions/protocol.json). PostgreSQL Execution Time excludes planning, index creation, result transfer, verification and cleanup. Each row below had 20 complete pairs and no failed measured trial.

| Case and evidence | Baseline median ms | Candidate median ms | Change | Wins | Rows left / right | Outcome |
|---|---:|---:|---:|---:|---:|---|
| [A · customer_id](experiments/results/phase2/A.json) | 1.6445 | 0.0055 | −99.67% | 20 | 9 / 9 | measured_improvement |
| [B · paid status](experiments/results/phase2/B.json) | 3.6005 | 3.2620 | −9.40% | 14 | 88,000 / 88,000 | inconclusive |
| [C · DATE range](experiments/results/phase2/C.json) | 4.3715 | 0.4655 | −89.35% | 20 | 4,862 / 4,862 | measured_improvement |
| [Wrong year, test fixture](experiments/results/phase2/different.json) | 4.7615 | 0.4705 | −90.12% | 20 | 4,862 / 4,835 | rejected |
| [Built UI · selective scan](experiments/results/phase2/browser.json) | 1.6555 | 0.0060 | −99.64% | 20 | 9 / 9 | measured_improvement |

A and C switched from sequential scans to bitmap access. B stayed sequential on both sides. The observed 0.3385 ms reduction missed all three improvement thresholds. A built 950,272 bytes in 14.899 ms and B built 712,704 bytes in 22.342 ms. C reused the common date index. Verification took 2.529, 133.361 and 21.900 ms respectively. Complete typed multisets matched in A–C and C passed both EXCEPT ALL directions. The wrong-year fixture replaced only the approved worker's candidate in an isolated API test and compared real PostgreSQL rows. Its faster result was rejected. Conclusions apply only to these inputs and this dataset.

[HTTP cancellation](experiments/results/phase2/cancel.json) retained one completed measurement and an interrupted partner. [Active cancellation](experiments/results/phase2/active_cancel.json) and [shortened deadline](experiments/results/phase2/timeout.json) used a deliberately slow first trial in the test worker. Both recorded SQLSTATE 57014 and verified cleanup. The early HTTP captures contain raw and normalized profiles. The later browser capture additionally contains separate estimated plans. Individual trial records include planning and execution times and root block counters. The UI and integration recordings are observations from separate runs. Recompute their summaries with `scripts/lab -m feasibility.audit_phase2`.

## Phase 4 · hosted-profile verification only

19 December 2026, loopback HTTPS rehearsal on the existing standard shop, PostgreSQL 17.12, shared caches. These were workflow checks. The frozen Phase 0 and Phase 2 artifacts above are unchanged.

- The custom [analysis export](docs/verification/phase4/analysis.json) selected id, amount and created_on for customer 814. The sequential scan estimated eight rows, observed nine and removed 99,991 by filter. Planning was 0.122 ms and execution 5.792 ms in this single timed profile. SCAN01 was unverified.
- A **separate** [experiment export](docs/verification/phase4/experiment.json) used the Selective scan example with id and amount only. The original and candidate returned nine equivalent rows each. The measured medians were 1.6535 and 0.0060 ms, delta −1.6475 ms, change −99.64%, with 20 paired wins. The index took 16.264 ms to build and used 950,272 bytes. The worker classified this run as measured improvement. Baseline, candidate data and cleanup checks passed.

Do not transfer the second query’s measurements to the first. The JSON files are editable browser downloads checked against the actual responses, with no signature or cross-host performance claim.
