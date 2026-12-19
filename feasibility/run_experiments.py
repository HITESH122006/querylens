"""Sequential, independently cloned sessions with full plans and failed trials retained."""
import gzip
import json
import platform
import signal
import sys
from datetime import datetime, timezone
from pathlib import Path
from time import perf_counter

from .benchmark import DEFINITIONS, PROTOCOL, run_pairs, summarize
from .database import reader
from .datasets.generator import manifest
from .equivalence import compare, except_all
from .plan_analyzer import operations
from .plan_extractor import explain, normalize
from .provision import admin, build_index, clone, exclusive
from .recommendations import recommend
from .sql_validation import year_range

CASES = json.loads((DEFINITIONS / "cases.json").read_text())


def catalog(target):
    with admin(target) as conn:
        rows = conn.execute("""
            SELECT t.relname, array_agg(a.attname ORDER BY k.ord)
            FROM pg_index i JOIN pg_class t ON t.oid=i.indrelid
            JOIN pg_class x ON x.oid=i.indexrelid JOIN pg_am m ON x.relam=m.oid
            CROSS JOIN LATERAL unnest(i.indkey) WITH ORDINALITY k(num,ord)
            JOIN pg_attribute a ON a.attrelid=t.oid AND a.attnum=k.num
            WHERE t.relnamespace='shop'::regnamespace AND m.amname='btree'
              AND i.indisvalid AND i.indpred IS NULL AND i.indexprs IS NULL
              AND k.ord<=i.indnkeyatts GROUP BY t.relname,i.indexrelid
        """).fetchall()
        result = {}
        for table, keys in rows:
            result.setdefault(table, []).append(keys)
        return result


def profile(conn, query, indexes):
    estimated = explain(conn, query)
    raw = explain(conn, query, "profile")
    plan = normalize(raw)
    return dict(estimated=estimated, actual=raw, normalized=plan, operations=operations(plan),
                recommendations=recommend(query, plan, indexes))


def experiment(cluster, case, result, original):
    query, keys = CASES[case]
    clone(cluster, "candidate")
    if manifest("candidate") != original:
        raise RuntimeError("candidate clone differs")
    if keys:
        result["index"] = build_index("order_items" if case == "D" else "orders", keys)
    with reader("baseline") as left, reader("candidate") as right:
        candidate = query
        if case == "C":
            oid = left.execute("SELECT created_on FROM shop.orders LIMIT 0").description[0].type_code
            candidate = year_range(query, oid)
            if not candidate:
                raise RuntimeError("ineligible rewrite")
        queries = result["queries"] = [query, candidate]
        result["profiles"] = [profile(c, q, catalog(t)) for c, q, t in
                              zip((left, right), queries, ("baseline", "candidate"))]
        start = perf_counter()
        check = result["equivalence"] = compare(left, right, *queries)
        if case == "C" and check["status"] == "equivalent_on_dataset":
            check["same_snapshot_except_all"] = except_all(left, *queries)
            if not check["same_snapshot_except_all"]:
                check["status"] = "different"
        check["wall_ms"] = (perf_counter() - start) * 1000
        for name in ("warmups", "pairs"):
            result[name] = []
            run_pairs((left, right), queries, PROTOCOL[name], result[name])
        result["summary"] = summarize(result["pairs"], check["status"])
    result["baseline_intact"] = manifest("baseline") == original
    result["candidate_data_intact"] = manifest("candidate")["tables"] == original["tables"]
    if not (result["baseline_intact"] and result["candidate_data_intact"]):
        raise RuntimeError("isolation failure")


def timeout(*_):
    raise TimeoutError("experiment deadline")


def session(destination):
    signal.signal(signal.SIGALRM, timeout)
    with exclusive() as cluster:
        clone(cluster, "baseline")
        data = manifest("baseline")
        if data["tables"]["orders"]["rows"] != 100000:
            raise ValueError("standard dataset required")
        settings = {}
        with reader("baseline") as conn:
            for key in ("server_version", "shared_buffers", "work_mem", "temp_file_limit",
                        "statement_timeout", "lock_timeout", "max_parallel_workers_per_gather",
                        "random_page_cost", "effective_cache_size", "jit", "default_statistics_target",
                        "enable_seqscan", "enable_indexscan", "enable_hashjoin", "enable_nestloop"):
                settings[key] = conn.execute("SHOW " + key).fetchone()[0]
        evidence = dict(start=datetime.now(timezone.utc).isoformat(), protocol=PROTOCOL,
                        machine=platform.machine(), python=platform.python_version(),
                        server=cluster.execute("SELECT version()").fetchone()[0],
                        settings=settings, dataset=data, cases={})
        for case in CASES:
            result = evidence["cases"][case] = {}
            start = perf_counter()
            signal.alarm(PROTOCOL["seconds"])
            try:
                experiment(cluster, case, result, data)
            except Exception as error:
                result["failure"] = str(error)
                result["summary"] = {"classification": "inconclusive"}
                raise
            finally:
                signal.alarm(0)
                result["wall_seconds"] = perf_counter() - start
                with gzip.open(destination, "wt") as file:
                    json.dump(evidence, file)
            print(case, result["summary"])
        clone(cluster, "candidate")


if __name__ == "__main__":
    name = sys.argv[1]
    if not name.isalnum():
        raise ValueError("alphanumeric session name required")
    path = Path("experiments/results") / f"{name}.json.gz"
    if path.exists():
        raise FileExistsError(path)
    session(path)
