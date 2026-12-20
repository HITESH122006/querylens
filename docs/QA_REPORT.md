# QueryLens · Phase 5A.1 user acceptance

**GO for Phase 5B.1 as a separately authorized next phase. NO-GO for public release.** The final Chrome checks passed on both private profiles. All 311 prior automated cases and three new cases passed. No confirmed P0–P2 application defect remains open. The [Phase 5A public-release constraints](SECURITY.md) still apply.

## Environment and scope

- 20 December 2026, macOS 26.6 arm64, Docker 29.10.1, PostgreSQL 17.12, Node 26.13.1, npm 11.20.0, Playwright Core 1.66.1 and headless Google Chrome 159.0.8154.108. Used the installed locked packages.
- Clean `feature/phase-5a1-end-to-end-qa` started at `144f376496597452c6eefe82a0ee856c50131a01`, verified with `git merge-base --is-ancestor`. Tested application changes through `58d7fe3` including `6b7398a`. Browser automation and sanitized timings are in `06244b2`.
- Existing standard shop v1. Docker DB, API and worker were healthy. The Vite preview was stopped at entry. Ran the production build on 127.0.0.1 port 4173 with the local API on 8000. Rehearsed HTTPS on 127.0.0.1 port 8443 with the gate explicitly false. No dataset generator, volume deletion, remote CI, cloud resources or public deployment.
- The 15 gates below were scoped before browser testing. Status applies to the named observations only. Browser scripts and archive audits are outside the automated test count. The historical 108 criteria remain historical. See [reproduction](../TESTING.md#phase-5a1-user-acceptance).

## Coverage matrix

[SQL](../frontend/tests/uat/sql.mjs), [navigation](../frontend/tests/uat/navigation.mjs), [recovery](../frontend/tests/uat/recovery.mjs), [focus](../frontend/tests/uat/escape.mjs), [Lab](../frontend/tests/uat/lab.mjs) and [visual](../frontend/tests/uat/visual.mjs) run via [the acceptance launcher](../scripts/check-acceptance). [Browser](../frontend/tests/browser.mjs) and [platform](../frontend/tests/platform.mjs) are the existing Chrome flows. Each row groups controls with the same outcome.

| Gate | Page or workflow and expected behavior | Observed | Status |
|---|---|---|---|
| 01 | Existing clean branch, live reader, intact standard data and original history | Verified ancestry, readiness, all three manifests, catalogs and history before and after. Started the missing preview for QA. | PASS |
| 02a | Shell links, brand, sidebar collapse/restore, mobile menu, Escape, skip link, back/forward, direct URLs, reload | All six main links opened the right heading. Brand opened Workbench. Tab exposed the focused skip link and Enter focused content. Mobile Escape closed navigation. | PASS |
| 02b | Overview dataset, ready state, counts, SQL guide, table link, Open workbench and five example links | Standard v1, five tables, 415,025 rows, guide and limits shown. Each link loaded its named example with an estimate. | PASS |
| 03 | Workbench dataset selector, Monaco, examples, expand/collapse, Validate, Estimate, Run actual, keyboard submissions, repeat, copy SQL and edit invalidation | One active option. Eight examples and 24 custom cases validated, estimated and profiled. Repeated Q24. Clipboard equaled submitted SQL. Edits cleared result, Save and review controls. | PASS |
| 04 | Empty/whitespace and eight rejection cases | Disabled commands now explain the required SELECT. Policy and semantic errors distinguished below. | PASS |
| 05a | Execution plan, select nodes, graph/table, path selection, fold/unfold, zoom in/out, fit, reset, Raw JSON and Copy JSON | 59 actual nodes and 27 edges across 32 cases. Table, inspector, raw JSON and clipboard checks passed. Browser also refit folded and expanded graphs. | PASS |
| 05b | Separate cost, time, loops, rows and buffers | Matched PostgreSQL fields per node and root. Estimate showed dashes. No addition of overlapping inclusive times or blocks observed. | PASS |
| 06 | Recommendations count, explanation, action, untested status, evidence disclosure, Inspect node, review links and negative controls | All four rules exercised. Matching evidence, limitations and trade-offs. Diagnostic and unregistered cases produced no start action. | PASS |
| 07a | Empty Lab, Open Query Workbench, Back to workbench, candidate review, supporting evidence, explicit Start, progress and proposal disclosure | Four live families produced the expected proposals and 40/40 trials each. Monitor remained visible after reload with one POST. | PASS |
| 07b | Navigate away, paused analysis, return via status notice, cancel and recover | Browser returned to active work, cancelled a broad-filter job and observed terminal cancellation. The worker interrupted active trials, verified cleanup and recovered from test faults. | PASS |
| 08a | Equivalence, overhead, verdict, measured trials and buffers, Baseline plan, Candidate plan, Both and estimated JSON | Recomputed all four summaries. Compared 160 measured trial rows including planning and block counts. Verified estimated and actual plan JSON on both sides. | PASS |
| 08b | Median, Pairs, Variability, shared hits/reads, temp reads/writes, tooltip and recorded selector | All seven choices rendered. Hover exposed series data. Selected all five historical entries, including the rejected wrong year and indexed join. Archive label remained visible. | PASS |
| 09 | Schema Tables, search, no match, ER diagram, table cards, FK buttons, zoom in/out, fit and reset | Checked each of five tables against fresh metadata, including 22 columns, eight indexes and four directed relationships. Search ignored case and outer spaces. | PASS |
| 10a | Local History and Reports lists, save, refresh, reopen, SQL/ID search, type/outcome filters, no matches, Keep, Confirm delete, missing and empty records | Saved estimate, actual and terminal experiment to SQLite. Reopened plans and 40 trials. Confirmed deletion by QA ID, missing-record alert, HTTP 404 and restored empty list. | PASS |
| 10b | Hosted history, browser-only ownership, persistence and deletion | Saved estimate and actual, reopened after refresh, filtered, kept then deleted each. History and Reports empty after reload. Second profile saw no copy. | PASS |
| 11 | View report, All reports, All history, Inspect saved evidence, Export JSON, Print / Save as PDF | Compared v1 downloads with original responses. Observed Chrome beforeprint and inspected rendered A4 output and extracted text. | PASS |
| 12 | Private visitor workflow and unavailable functions | Both HTTPS contexts loaded. Live visitor SQL returned nine rows and SCAN01. Foreign analysis and server history returned 404. Start was absent and POST returned 403. | PASS |
| 13 | All six pages at six CSS sizes, graph fit, overflow, readable controls and stable content dimensions | 36/36 local checks after fixes. Additional legacy and HTTPS coverage below. | PASS |
| 14a | Two-slot limit, slow query timeout, cancellation, refresh, navigation and delayed result | Third request returned 429. Both active requests cancelled. A separate query timed out with 504. New analysis succeeded. Older SQL never replaced the new plan. | PASS |
| 14b | Actual API interruption and browser-side failure | Stopped only the API. The draft survived. After restart, resubmission and cold-page Retry succeeded. Browser request blocking and Retry also passed. | PASS |
| 15 | Baseline reconciliation, lint, types, build, audits, storage and service restoration | 314 tests passed, three audits passed, original profile and volumes restored. | PASS |
| 03x | Switch to another active dataset | Standard was the only option. | NOT APPLICABLE |
| 07x | Run a live public experiment or submit arbitrary rewrites | Deliberately unavailable. Used registered local proposals and worker-only substitutions. | NOT APPLICABLE |
| 10x | Native confirmation modal | Deletion uses inline Keep and Confirm delete buttons. | NOT APPLICABLE |
| 13x | Second browser engine | Safari WebDriver refused a session because Allow Remote Automation was off. No installed Playwright Firefox or WebKit runtime. | BLOCKED |
| 13y | Physical phone, touch gestures, screen reader and system printer | Unexecuted. Only simulated viewports, keyboard checks and Chrome PDF output were available. | BLOCKED |

## SQL and plan evidence

Chrome selected each built-in query and entered the [custom inputs](../frontend/tests/uat/queries.json) through Monaco keyboard events. All 32 passed validation and returned both an unmeasured estimate and an actual PostgreSQL profile. The tables show one final run. Rows describe the plan root. QueryLens displays plans. The result rows themselves stay in PostgreSQL during analysis. Execution time is a single profile in milliseconds, independent of the paired benchmarks.

| Example | Rows | Root | Nodes | Rules | Execution ms | Result |
|---|---:|---|---:|---|---:|---|
| Order details | 27 | Gather | 5 | — | 18.936 | PASS |
| Selective scan | 9 | Seq Scan | 1 | SCAN01 | 3.44 | PASS |
| Broad filter | 88,000 | Seq Scan | 1 | BROAD01 | 10.737 | PASS |
| Existing index | 1 | Index Scan | 1 | DUP01 | 0.025 | PASS |
| Correlated filters | 2,000 | Seq Scan | 1 | CARD01 | 4.534 | PASS |
| Ordered limit | 100 | Limit | 3 | — | 13.978 | PASS |
| Sales by status | 3 | Aggregate | 2 | — | 18.382 | PASS |
| Order dates | 4,862 | Seq Scan | 1 | — | 9.528 | PASS |

For Q01–Q24 the expected structure and root count came from a separate restricted-reader EXPLAIN ANALYZE on the same baseline. All observed counts matched. A dash means there was no finding.

| Case | Exact SQL | Expected = observed rows | Root | Nodes | Rules | Execution ms | Result |
|---|---|---:|---|---:|---|---:|---|
| Q01 | `SELECT id, name FROM categories` | 25 | Seq Scan | 1 | — | 0.024 | PASS |
| Q02 | `SELECT id, price FROM products WHERE id = 42` | 1 | Index Scan | 1 | DUP01 | 0.023 | PASS |
| Q03 | `SELECT id, amount FROM orders WHERE customer_id = 17` | 2 | Seq Scan | 1 | SCAN01 | 2.204 | PASS |
| Q04 | `SELECT id FROM orders WHERE customer_id = 1000001` | 0 | Seq Scan | 1 | SCAN01 | 4.539 | PASS |
| Q05 | `SELECT id FROM orders WHERE status = 'pending'` | 10,000 | Seq Scan | 1 | — | 5.897 | PASS |
| Q06 | `SELECT id FROM orders WHERE status = 'refunded'` | 2,000 | Seq Scan | 1 | SCAN01 | 3.802 | PASS |
| Q07 | `SELECT id, order_id FROM order_items WHERE order_id = 93` | 3 | Gather | 2 | — | 12.635 | PASS |
| Q08 | `SELECT id FROM products WHERE category_id = 4` | 200 | Seq Scan | 1 | SCAN01 | 0.301 | PASS |
| Q09 | `SELECT city, email FROM customers WHERE city IS NULL` | 1,111 | Seq Scan | 1 | — | 0.711 | PASS |
| Q10 | `SELECT id FROM orders WHERE amount BETWEEN 40 AND 50` | 6 | Seq Scan | 1 | — | 5.529 | PASS |
| Q11 | `SELECT id, amount FROM orders WHERE created_on = '2023-01-01'` | 19 | Bitmap Heap Scan | 2 | DUP01 | 0.138 | PASS |
| Q12 | `SELECT id FROM orders WHERE created_on >= '2023-01-01' AND created_on < '2024-01-01'` | 4,862 | Bitmap Heap Scan | 2 | — | 1.904 | PASS |
| Q13 | `SELECT id FROM orders WHERE EXTRACT(YEAR FROM created_on) = 2022` | 4,814 | Seq Scan | 1 | — | 8.934 | PASS |
| Q14 | `SELECT id, name FROM products ORDER BY price DESC, id LIMIT 15` | 15 | Limit | 3 | — | 1.068 | PASS |
| Q15 | `SELECT id, email FROM customers ORDER BY id DESC LIMIT 4` | 4 | Limit | 2 | — | 0.051 | PASS |
| Q16 | `SELECT name FROM categories ORDER BY name, id` | 25 | Sort | 2 | — | 0.043 | PASS |
| Q17 | `SELECT MIN(price), MAX(price), AVG(price) FROM products` | 1 | Aggregate | 2 | — | 1.03 | PASS |
| Q18 | `SELECT status, COUNT(*) FROM orders GROUP BY status HAVING COUNT(*) > 100` | 3 | Aggregate | 2 | — | 14.628 | PASS |
| Q19 | `SELECT category_id, SUM(price) FROM products GROUP BY category_id` | 25 | Aggregate | 2 | — | 0.959 | PASS |
| Q20 | `SELECT o.id, c.city FROM orders o JOIN customers c ON c.id = o.customer_id WHERE o.id = 12` | 1 | Nested Loop | 3 | — | 0.073 | PASS |
| Q21 | `SELECT c.id, p.name FROM categories c LEFT JOIN products p ON p.category_id = c.id` | 5,000 | Hash Join | 4 | — | 1.263 | PASS |
| Q22 | `SELECT i.id, p.name FROM order_items i INNER JOIN products p ON p.id = i.product_id WHERE i.id BETWEEN 2 AND 8` | 7 | Nested Loop | 3 | — | 0.064 | PASS |
| Q23 | `SELECT id FROM orders WHERE customer_id IN (SELECT id FROM customers WHERE active = TRUE)` | 88,513 | Hash Join | 4 | — | 18.804 | PASS |
| Q24 | `SELECT id, email FROM shop.customers WHERE id IN (2, 7, 91)` | 3 | Index Scan | 1 | — | 0.016 | PASS |

Two further successful custom inputs were `SELECT id, amount, created_on FROM orders WHERE customer_id = 814` (nine rows, SCAN01, both profiles) and `SELECT name FROM categories WHERE id = 14` (successful resubmission of the preserved local draft). This totals **26 distinct successful custom inputs**, excluding repeats, timeouts and policy checks.

### Rejection and recovery

| Input or action | Expected and observed | Status |
|---|---|---|
| Empty editor, whitespace in component test | Validate, Estimate and Run actual disabled. Empty-state guidance visible. | PASS |
| `SELECT id FROM orders WHERE` | Invalid parse, PostgreSQL skipped | PASS |
| `SELECT id FROM missing_table` | Unsupported relation, PostgreSQL skipped | PASS |
| `SELECT missing_column FROM orders` | Passed the subset check, failed PostgreSQL name resolution | PASS |
| `DELETE FROM orders` | Unsupported, PostgreSQL skipped | PASS |
| `SELECT id FROM orders; SELECT id FROM products` | Multiple statements rejected, PostgreSQL skipped | PASS |
| `SELECT id FROM orders LIMIT 5` | Missing deterministic ordering, PostgreSQL skipped | PASS |
| `WITH x AS (SELECT id FROM orders) SELECT id FROM x` | CTE rejected, PostgreSQL skipped | PASS |
| `SELECT id FROM orders FOR UPDATE` | Locking rejected, PostgreSQL skipped | PASS |
| `SELECT count(*) FROM order_items a JOIN order_items b ON a.quantity=b.quantity` | Supported, real execution timed out. Browser showed the time-limit message and accepted Q01 next. | PASS |

Two other Chrome tabs submitted the slow query. A third submission showed the capacity error. Cancel in one tab and Escape in the other released capacity for a successful retry. Separate refresh and navigation tests discarded the in-flight draft and returned to the default Order details estimate. For late delivery, Playwright held the real Q01 response, the user edited to Q02 and ran it, then the test released Q01. Q02 JSON remained visible. The component test also resolves a response despite the abort signal.

The outage drill stopped the API container while the editor was open. The proxy returned an unstructured failure. The original draft could be run again and a second page could retry bootstrap after the API started. The worker and database stayed online during that drill.

### Correctness checks

- Walked PostgreSQL `Plan` and `Plans` directly, using child ordinals for expected paths. Checked graph IDs, edge labels and nonzero SVG lengths, selected every node, and compared table rows plus inspector startup/total cost, estimated and actual rows per loop, loops, startup/total ms per loop, filtered counters, shared hit/read and temporary read/write blocks. Summary execution and planning came from the top-level JSON. Estimate and profile JSON were inspected independently of the frontend normalizer.
- A second DB run checked operator, join type, relation, index, estimates, costs and root rows for each custom query. Timings and cache counters were checked against the **same** execution only. Q21's SQL LEFT JOIN became a physical right hash join. Q22 used an inner nested loop with seven inner index loops. The graph identifies the algorithm. The detailed join direction is in Raw JSON. Q07 illustrates rounded parallel per-loop rows.
- SCAN01 matched the nine-row selective scan and Q03. Q01's small unfiltered scan and Q05's 10% filter avoided a selective-index finding. Q08 received a heuristic, but the unregistered product key did not receive an executable proposal. Q07's parallel-aware scan stayed outside that rule.
- DUP01 recognized existing leading keys on the primary-key examples and Q11's date index. The Existing index review offered no new index. BROAD01 warned on 88,000 qualifying rows and retained a scan as the control. The selective predicate did not receive that warning.
- CARD01 flagged the correlated refund filters at the tenfold discrepancy threshold and explained the per-loop limitation. Ordered limit suppressed the early-stop false positive. CARD01 remained diagnostic. The DATE and ordered proposals were available through general review even without plan findings.

## Local Optimization Lab

One final run per candidate family is reported below. These are fresh synthetic measurements from 20 December, approximately 22:45 IST, with shared caches. The [80 raw timing pairs](verification/phase5a1/trials.csv) exclude three warm-up pairs per job. The [independent checker](../frontend/tests/uat/lab.mjs) derives inclusive quartiles by interpolation at `(n − 1) × p`. Change is `100 × (candidate median − baseline median) / baseline median`. Speedup is the baseline median divided by the candidate median. Improvement requires equivalence, 20 complete pairs, at least 10%, over 1 ms and 16 or more wins. Values below are rounded.

| Rule | Baseline → candidate median ms | IQR ms, baseline → candidate | Change | Speedup | Wins | Equal rows | Build ms / bytes | Verdict |
|---|---|---|---:|---:|---:|---:|---|---|
| SCAN01 | 2.025 → 0.006 | 0.41125 → 0.001 | −99.70% | 337.50× | 20 | 9 | 15.549 / 950,272 | Measured improvement |
| BROAD01 | 4.926 → 3.8445 | 1.88975 → 0.6715 | −21.95% | 1.28× | 12 | 88,000 | 21.178 / 712,704 | Inconclusive |
| DATE01 | 5.0115 → 0.4805 | 1.37475 → 0.03525 | −90.41% | 10.43× | 20 | 4,862 | No index built | Measured improvement |
| ORDER01 | 6.017 → 0.008 | 0.72975 → 0 | −99.87% | 752.12× | 20 | 100 | 20.126 / 3,178,496 | Measured improvement |

- SCAN01 changed a sequential scan to bitmap heap/index access on customer ID. BROAD01 retained two sequential scans and missed the win threshold. In an earlier exploratory run the broad filter also remained inconclusive with less than 1 ms median change.
- DATE01 used a half-open 2023 range, bitmap access and the extra same-snapshot EXCEPT ALL check. ORDER01 replaced a sequential scan and sort with an index-only scan under Limit and preserved order. All four verified cleanup, candidate contents and baseline integrity. The comparison is bounded to this dataset. Index write overhead was not benchmarked.
- Across exploratory and regression passes, **14 local browser jobs completed** (two four-family passes, three responsive selective runs and three platform selective runs). One additional browser job was cancelled. The separate live TypeScript test completed a DATE job. No repeated jobs were pooled into the table.
- [Worker tests](../backend/worker/test_worker.py) substituted a deliberately incorrect year inside the process. The outcome was rejected. The shortened deadline and active cancellation both returned SQLSTATE 57014 with cleanup. Post-index failure, failed trials and orphan handling passed. The production API received no arbitrary rewrite or deadline override. The full five-minute deadline was not waited out in Chrome.

## Schema and integrity

The catalog was freshly read from PostgreSQL and compared with every displayed table, column order, type, nullable flag, PK, FK target, index name, ordered keys, definition, exact count, estimate and page count. The four links ran from products to categories, orders to customers and order_items to orders and products.

| Table | Exact = estimated rows | Pages | Columns | Indexes | Before = after ordered SHA-256 |
|---|---:|---:|---:|---:|---|
| categories | 25 | 1 | 2 | 2 | `27fc2f22dfa224c2dd8548ec691f638eae286407361d396ad90a316cc0eeb939` |
| products | 5,000 | 37 | 4 | 1 | `61462c117ff4a827fce528315db5f95f3d0546daac39bd6e43ddf60046d98efa` |
| customers | 10,000 | 83 | 5 | 2 | `91341d1322d14b2e2c61199ff35bbb815a52a0b9e65df4b7c316b39730e4c8f4` |
| orders | 100,000 | 735 | 6 | 2 | `5d043aa1be2dfa1888e037411669a3a3343c279248a1266259688130f6d69848` |
| order_items | 300,000 | 1,911 | 5 | 1 | `d7fcc5fe688d22df32c244784a98cd77dc86353bea4ed4724bbca2381457edec` |

[scripts/verify-standard](../scripts/verify-standard) matched source, baseline and candidate to the [original manifest](../experiments/results/standard.json) before testing, after worker tests, around the profile transition and at the end. Schema SHA-256 stayed `1c81b2ad9fd705ad5136470b5d0c31cec9b5e8a1eeba1061abd293528d4e4444`. All eight index definitions matched. Live baseline and candidate catalogs were equal. A fresh final baseline export matched the entry snapshot byte for byte.

Local history began and ended with zero records, list digest `4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945`. The digest covers the sorted-key JSON list. Deletions targeted IDs from this run. The original named history volume was restored. The existing DB volume remained in place. The offline isolation suite used the disposable candidate. No historical benchmark file changed.

## Profiles and reports

| Capability | Local production preview | Private HTTPS rehearsal |
|---|---|---|
| SQL and plans | Real restricted reader, validation, estimates and actuals | Same live features. The three-column customer 814 query produced nine rows, SCAN01 and 5.526 ms in the final hosted run. |
| Optimization | User-approved registered jobs, monitoring and cancellation | Gate false before and after. No live review/start action. Disabled POST returned 403. Historical measurements were labeled. |
| History | Shared SQLite volume. Saved estimate, actual and completed experiment. | Browser storage only. Saved estimate and actual. Independent context received 404 for the live analysis and no saved copy. |
| Reports | Estimate, actual and experiment JSON matched. A4 output inspected. | Both JSON downloads matched. A4 estimate and actual inspected. |
| Isolation | Original loopback API restored, DB and worker healthy | Only gateway published on 127.0.0.1. API history mount was tmpfs. Nginx configuration and curl with the local CA passed. Gateway then removed. |

Chrome printed the local estimate and analysis on one page each and the experiment on five pages. Text extraction matched all 40 measured execution times to the experiment export. Visual review included all five experiment pages, the local analyses and both single-page hosted outputs. Headless print event and PDF rendering were tested separately. Chrome accepted the private test certificate in disposable contexts. Curl verified the certificate independently.

## Browser and visual scope

| Chrome CSS pixels | Overview | Workbench | Schema | Lab | History | Reports |
|---|---|---|---|---|---|---|
| 1440 × 900 | PASS | PASS | PASS | PASS | PASS | PASS |
| 1280 × 800 | PASS | PASS | PASS | PASS | PASS | PASS |
| 1024 × 768 | PASS | PASS | PASS | PASS | PASS | PASS |
| 768 × 1024 | PASS | PASS | PASS | PASS | PASS | PASS |
| 390 × 844 | PASS | PASS | PASS | PASS | PASS | PASS |
| 360 × 800 | PASS | PASS | PASS | PASS | PASS | PASS |

Local states were the guide, executed join, orders ER view, recorded pair chart, filtered estimate and estimate report. Checked for page overflow, node bounds, clipped commands, numeric wrapping, default editor clipping and stable content dimensions during capture. Inspected screenshots including live proposals, charts, failures and cancellation controls. Visual contrast and keyboard focus were spot-checked. Phone ER labels are small at fit scale. Zoom and the table list provide detail. Wide tables scroll inside their panels.

The existing browser suite passed 23 checkpoints with zero document overflow at 1440 × 940, 820 × 844 and 390 × 844. Local and hosted platform runs added 1440 × 940 and 390 × 844 views including report lists and details. These are simulated screen sizes. The checks do not measure cumulative layout shift or certify accessibility.

## Defect register

| ID | Severity | Initial result and reproduction | Fix and regression | Final |
|---|---|---|---|---|
| U01 | P2 | FAIL · click Run actual on the slow query and press Escape. Focus fell to the body and the request timed out. | `6b7398a` transfers focus to Cancel and restores the initiating command. [Component](../frontend/tests/phase3.test.tsx) and [Chrome](../frontend/tests/uat/escape.mjs) passed. | PASS |
| U02 | P3 | FAIL · at 360 px the last wrapped line of the default SQL was partly hidden until scrolling. | `58d7fe3` allows six lines plus padding on narrow screens and aligns the loading placeholder. Chrome checks visible line bounds. | PASS |
| U03 | P3 | FAIL · narrow report cells split 209.71 and 222.17 at the decimal point. | `58d7fe3` keeps individual numbers intact in the scrolling table. Chrome checks text rectangles. | PASS |
| U04 | P3 | FAIL · empty editor said Ready to validate with all commands disabled. | `58d7fe3` explains the required SELECT. Empty Chrome and whitespace component cases passed. | PASS |
| U05 | P3 | FAIL · stopped API gave generic unexpected-response feedback through Vite. | `58d7fe3` adds connection guidance for unstructured 5xx errors. Structured messages remain intact. Unit and real outage retest passed. | PASS |
| T01 | P2 test coverage | FAIL · the confirmation prompt hid the link used as the row locator. A premature refresh could interrupt the pending browser write and the old test could pass early. | `06244b2` waits for confirmation to close and the list to refresh. Hosted reload verified both saved copies gone. Local ID reads returned 404. | PASS |

Application totals are zero P0, zero P1, one P2 and four P3. One additional P2 affected test reliability. No confirmed defect remains open in the exercised scope. There is no claim that closing a tab before an asynchronous write finishes preserves that write.

## Verification and limits

| Suite | Previous | Added | Passed |
|---|---:|---:|---:|
| Feasibility | 191 | 0 | 191 |
| Restricted API | 66 | 0 | 66 |
| Worker | 16 | 0 | 16 |
| Frontend | 36 | 3 | 39 |
| Live client | 2 | 0 | 2 |
| **Total** | **311** | **3** | **314** |

Ruff lint and format, mypy, pip check, npm dependency tree, ESLint, Prettier, TypeScript, Vite, browser suites, native/verified/Phase 2 archive audits and Git whitespace checks passed. The existing TestClient deprecation, pip cache notice and Vite chunk-size warning remain. The independent lab timeout took 5.004 s and cancellation 0.208 s, both with 57014.

**Remaining verification** includes a second engine, physical touch and screen-reader use, native print dialogs and printers. Alternate dataset switching, hosted live jobs and the full real-time worker deadline were outside this run. Expiry, storage faults, quota enforcement, cross-owner job control, lost polls and worker failure recovery relied on existing defensive or component tests. No new load study, dependency advisory survey, remote CI or public launch verification was performed. Keep public experiments disabled.
