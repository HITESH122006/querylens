"""Recompute saved HTTP summaries with the frozen Phase 0 classifier."""
import json
from pathlib import Path

from .benchmark import PROTOCOL, summarize

ROOT = Path("experiments/results/phase2")


def audit():
    for case in ("A", "B", "C", "different", "browser", "cancel", "active_cancel", "timeout"):
        record = json.loads((ROOT / f"{case}.json").read_text())
        job = record.get("job", record)
        result = job["results"]
        assert result["cleanup_verified"]
        pairs = result["pairs"]
        assert job["measured_trials"] == sum(
            t["error"] != "interrupted" for pair in pairs for t in pair)
        if case in ("cancel", "active_cancel", "timeout"):
            assert job["status"] == ("timed_out" if case == "timeout" else "cancelled")
            if case != "cancel":
                assert pairs[0][0]["sqlstate"] == "57014"
            print(case, job["status"], job["measured_trials"])
            continue
        assert job["status"] == "completed"
        assert result["baseline_intact"] and result["candidate_data_intact"]
        assert len(result["profiles"]) == 2
        assert len(result["warmups"]) == PROTOCOL["warmups"]
        assert len(pairs) == PROTOCOL["pairs"]
        raw = [[{"Execution Time": t["execution_ms"]} for t in pair] for pair in pairs]
        check = result["equivalence"]
        summary = summarize(raw, check["status"])
        saved = result["summary"]
        assert all(saved[k] == v for k, v in summary.items())
        assert saved["delta_ms"] == saved["candidate"]["median"] - saved["baseline"]["median"]
        if case == "different":
            assert check["status"] == "different" and result["outcome"] == "rejected"
        else:
            assert check["status"] == "equivalent_on_dataset"
            if case == "C":
                assert check["same_snapshot_except_all"]
            classification = summary["classification"]
            assert result["outcome"] == (
                "inconclusive" if classification == "inconclusive" else "measured_" + classification)
        print(case, result["outcome"], saved["wins"], "wins")


if __name__ == "__main__":
    audit()
