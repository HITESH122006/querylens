# Phase 5A measurements and sizing

19 December 2026 · Local Docker Desktop, 10 logical CPUs and 8,319,438,848 bytes (7.75 GiB) assigned to the shared Linux VM. Other containers remained running. PostgreSQL 17.12, standard synthetic shop, 415,025 rows per copy. No global Docker changes, remote traffic or new benchmark batches. These are short application observations on one machine. They establish neither sustained throughput nor a cloud latency target.

## Decision

Start **private validation on a dedicated 2 vCPU, 4 GiB Linux host with 40 GiB SSD**, profile B, off-host builds and backups, hosted experiments off. This is an engineering estimate. All three trials handled the paced examples, but B leaves 1,440 MiB outside the service caps for the kernel, Docker, filesystem activity and transient services. The 40 GiB allowance includes images, rollback copies, WAL and maintenance space. It is a proposed budget, far above the observed cluster size. Enforce disk alerts and a separate growth limit. Measure again on the target before admitting visitors.

| Proposed host | Service CPU caps | Memory caps in MiB | Sum / nominal remainder in MiB | Assessment |
|---|---|---|---|---|
| [A](../deploy/sizing/a.yaml) · 2 vCPU, 2 GiB | 1 / .5 / .35 / .15 | 896 / 256 / 288 / 64 | 1,504 / 544 | Passed this sample. Little reserve at caps. Avoid as a public starting point. |
| [B](../deploy/sizing/b.yaml) · 2 vCPU, 4 GiB | 1 / .5 / .35 / .15 | 1,536 / 512 / 512 / 96 | 2,656 / 1,440 | Minimum proposed for analysis only. |
| [C](../deploy/sizing/c.yaml) · 4 vCPU, 8 GiB | 2 / 1 / .75 / .25 | 2,048 / 768 / 768 / 128 | 3,712 / 4,480 | More maintenance headroom. Same two admissions. No demonstrated need for this cost at this load. |

Order throughout is database, API, worker, gateway. These are independent cgroup ceilings. CPU quotas do not reserve cores or model shared CPU credits. Memory caps do not constrain the whole VM, emulate host swap policy or measure OS overhead. C's nominal RAM even exceeds the Docker VM allocation. The unmodified hosted stack allows 4.5 CPU and 3,712 MiB across containers. **Do not apply those defaults to B.** The [verification commands](../TESTING.md#phase-5a-release-verification) select and remove the overlays explicitly.

## Controlled analysis

[Sampler](../scripts/measure-hosted.py) and raw results for [A](verification/phase5a/a.json), [B](verification/phase5a/b.json) and [C](verification/phase5a/c.json). Each profile began with recreated services and the existing volume. Each group used fresh independent cookies over pinned loopback HTTPS. Three rounds used the Workbench's Selective scan, Sales by status and Broad filter in actual mode. Each round waited for the previous round plus three seconds. Groups of 1, 2 and 5 submitted together. The 10-person group staggered starts by 400 ms within each round, giving each visitor roughly 6.6 s between actions. No retries or concurrent experiments.

Each profile made 54 analysis attempts, 18 session bootstraps and eight successful pre/post readiness probes. The two-slot limit and all original hosted quotas stayed in force. Each visitor made three analysis attempts, below 10/minute, and the total stayed below 60/minute. A separate regression checks visitor and global quota rejection. Busy is an immediate API 429 with code `busy`. A quota 429 carries `rate_limit`. Other statuses or transport errors require investigation. Readiness confirmed both database and analysis after every group.

| Profile | Visitors | OK | Busy | Rate limited | Unexpected | HTTP median ms | HTTP p95 ms | PostgreSQL execution median ms | Peak sum MiB | Mean CPU % |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| A | 1 | 3 | 0 | 0 | 0 | 14.72 | — | 6.78 | 191.8 | 5.04 |
| A | 2 | 6 | 0 | 0 | 0 | 27.08 | — | 12.32 | 197.8 | 5.33 |
| A | 5 | 6 | 9 | 0 | 0 | 33.11 | — | 14.38 | 192.4 | 4.90 |
| A | 10 | 30 | 0 | 0 | 0 | 26.83 | 41.61 | 14.41 | 197.0 | 8.10 |
| B | 1 | 3 | 0 | 0 | 0 | 31.48 | — | 14.38 | 198.9 | 4.23 |
| B | 2 | 6 | 0 | 0 | 0 | 32.66 | — | 13.98 | 196.4 | 5.01 |
| B | 5 | 6 | 9 | 0 | 0 | 29.97 | — | 13.99 | 191.2 | 4.94 |
| B | 10 | 30 | 0 | 0 | 0 | 24.72 | 43.60 | 13.76 | 199.9 | 8.32 |
| C | 1 | 3 | 0 | 0 | 0 | 32.07 | — | 14.20 | 193.9 | 4.67 |
| C | 2 | 6 | 0 | 0 | 0 | 30.65 | — | 14.12 | 193.1 | 4.83 |
| C | 5 | 6 | 9 | 0 | 0 | 30.54 | — | 14.12 | 192.0 | 5.11 |
| C | 10 | 30 | 0 | 0 | 0 | 31.28 | 43.66 | 14.57 | 196.5 | 8.34 |

Of 162 attempts, 135 succeeded and 27 met expected capacity rejection. Five simultaneous visitors lost 60% of submissions. Adding RAM or CPU alone cannot fix admission contention. Do not promise five concurrent executions. HTTP measures request through final byte over an established connection, excluding decoding, rendering and session setup. Successful responses alone feed latency statistics. Nearest-rank p95 requires at least 20 successes here. PostgreSQL execution comes from `normalized.execution_ms` and excludes planning. Raw rows store outcome, HTTP ms and execution ms or null. These samples must stay separate from [optimization evidence](../BENCHMARKS.md).

## Memory, CPU and recovery

A shell in each cgroup reported `memory.current` including page cache and `cpu.stat` approximately every 200 ms, plus endpoints. The table above uses the largest synchronized sum. The following per-service maxima can occur at different instants. Idle windows lasted three seconds. CPU is change in usage microseconds divided by elapsed time, summed across services, with one full core equal to 100%. Averages include pacing, probes, health checks and gaps. Brief peaks can be missed. Kernel high-water counters include startup. Idle can exceed active after a health probe.

| Profile | Idle maxima MiB by service | Idle sum peak MiB / mean CPU | Lifetime memory.peak MiB by service at post-check | CPU throttled periods during sampled windows |
|---|---|---|---|---|
| [A](verification/phase5a/a.txt) | 81.9 / 57.4 / 45.3 / 10.3 | 194.0 / 2.60% | 101.4 / 66.2 / 57.5 / 12.1 | 0 / 2 / 0 / 1 |
| [B](verification/phase5a/b.txt) | 82.6 / 55.0 / 51.1 / 10.8 | 199.7 / 1.99% | 98.2 / 64.7 / 54.4 / 11.9 | 0 / 1 / 0 / 2 |
| [C](verification/phase5a/c.txt) | 84.9 / 57.7 / 50.9 / 10.5 | 204.1 / 2.29% | 101.5 / 64.7 / 55.7 / 14.6 | 0 / 0 / 0 / 0 |
| [Hosted defaults after browser run](verification/phase5a/experiment.txt) | 145.9 / 57.7 / 46.8 / 9.7 | 260.1 / 2.48% | 160.8 / 61.1 / 53.5 / 11.3 | 0 / 0 / 0 / 0 |

The [separate private SCAN01 sample](verification/phase5a/experiment.json) used default limits only. Proposal through first completed poll took 1.033 s, six samples, 40 trials, 256.0 MiB maximum combined, 152.2 / 53.1 / 46.6 / 5.0 MiB component maxima, 132.57% mean CPU including 61.95% DB and 69.36% worker. All integrity checks passed. The post-browser idle window already included cache. This single short run says little about the largest allowed equivalence checks or a filled queue.

All four post-checks showed healthy services, zero observed restarts, no OOM kills or memory-limit events and zero swap at inspection. The separate UID error during restart rehearsal reached seven worker retries before correction. See [operations](OPERATIONS.md). Each text file starts with service, memory bytes, nano-CPUs, network mode, log driver, restart count, health and OOM flag. Each service then has /tmp KiB, peak bytes, memory.events and current swap bytes.

## Storage

The retained cluster initially used 249,860 KiB. Post-checks measured 209,540–209,860 KiB including 98,316 KiB in pg_wal. Allocation can shrink or grow with checkpoints and recycling. Source and restored candidate each occupied 43,366,067 bytes, baseline 43,316,915 bytes, about 82.7 MiB for both clones beyond source. The test index added 950,272 bytes on candidate before cleanup. This excludes transient clone WAL and is no upper bound.

After workloads, /tmp used 4 / 0 / 0 / 4 KiB. PostgreSQL reported zero temp files and bytes on baseline and the restored candidate, with an unchanged historical source counter of 4 files and 25,949,760 bytes. Dropping a candidate loses its counters. Endpoint checks cannot establish peak temporary space. The independent spill regression exercised the 32 MiB reader limit. Never infer disk safety from these small measurements.

## Production frontend

Vite 8.4.4 emitted **30 files, 4,781,689 bytes** including 185,705 bytes of notices. Size is file length, excluding filesystem blocks. The entry and five module preloads total 516,944 JS bytes before route-dependent loads. Explicit diagram grouping separates caching and measurement without materially shrinking the original roughly 516 kB initial JS. The gateway compresses static JS and CSS only. Below are actual response-body bytes with gzip negotiated, excluding headers, TLS and caching.

| Asset | Raw bytes | Gateway bytes |
|---|---:|---:|
| Initial JS total | 516,944 | 194,336 |
| Entry, included above | 244,503 | 89,800 |
| Shared React Flow graph group for plans and ER, included above | 137,133 | 51,401 |
| Lab and shared app logic, included above | 104,133 | 39,876 |
| Lazy Monaco editor | 2,799,794 | 863,813 |
| Editor worker | 341,081 | 115,481 |
| PostgreSQL grammar | 11,913 | 4,749 |
| Lazy charts | 401,554 | 132,805 |
| Lazy archive | 69,375 | 10,318 |

Plan rendering also uses shared application and vendor code. The graph chunk is not the exclusive cost of a plan. Monaco adds 101,325 bytes of CSS and the diagram stylesheet adds 15,413 bytes. Workbench loads the editor on entry. The Vite large-chunk warning remains visible. No cold mobile network or browser performance score is claimed.
