"""Recompute outcomes from saved trials. No performance gates in CI."""
import gzip
import json
from pathlib import Path
import sys

from .benchmark import PROTOCOL, summarize
from .plan_extractor import normalize
from .run_experiments import CASES

RESULTS = Path("experiments/results")


def audit(prefix):
    starts = set()
    observed = set()
    for scale, multiplier in (("small", 1), ("standard", 10)):
        a, b = json.loads((RESULTS / f"{scale}.json").read_text())
        assert a == b
        for table, n in dict(customers=1000, products=500, orders=10000, order_items=30000).items():
            assert a["tables"][table]["rows"] == n * multiplier
    for i in range(1, PROTOCOL["sessions"] + 1):
        with gzip.open(RESULTS / f"{prefix}{i}.json.gz") as file:
            run = json.load(file)
        starts.add(run["start"])
        assert run["dataset"] == a and run["protocol"] == PROTOCOL
        assert run["cases"].keys() == CASES.keys()
        for name, case in run["cases"].items():
            assert case["queries"][0] == CASES[name][0]
            assert case["baseline_intact"] and case["candidate_data_intact"]
            assert case["wall_seconds"] < PROTOCOL["seconds"]
            assert case["equivalence"]["status"] == "equivalent_on_dataset"
            if name == "C":
                assert case["equivalence"]["same_snapshot_except_all"]
            for profile in case["profiles"]:
                observed.update(profile["operations"])
                assert "Actual Rows" not in profile["estimated"]["Plan"]
                assert "Actual Total Time" in profile["actual"]["Plan"]
                assert normalize(profile["actual"]) == profile["normalized"]
            for phase in ("warmups", "pairs"):
                assert len(case[phase]) == PROTOCOL[phase]
                for pair in case[phase]:
                    assert len(pair) == 2
                    for raw in pair:
                        assert raw["Execution Time"] >= 0 and raw["Planning Time"] >= 0
                        assert "Actual Total Time" not in raw["Plan"]
                        assert "Shared Hit Blocks" in raw["Plan"]
            summary = summarize(case["pairs"], case["equivalence"]["status"])
            assert summary == case["summary"]
            base, cand = summary["baseline"], summary["candidate"]
            print(f"| {name}{i} | {base['median']:.4f} | {cand['median']:.4f} | "
                  f"{base['iqr']:.4f} / {cand['iqr']:.4f} | {summary['change_pct']:+.2f}% | "
                  f"{summary['speedup']:.2f} | {summary['wins']} | {summary['classification']} |")
    assert len(starts) == PROTOCOL["sessions"]
    print("Observed operations:", ", ".join(sorted(observed)))


if __name__ == "__main__":
    audit(sys.argv[1])
