"""Capture real HTTP responses without overwriting previous evidence."""
import json
import sys
from pathlib import Path
from time import monotonic, sleep
from urllib.request import Request, urlopen

BASE = "http://127.0.0.1:8000/api/v1"
cases = json.loads(Path("experiments/definitions/cases.json").read_text())
folder = Path(sys.argv[1])
folder.mkdir(parents=True, exist_ok=False)


def call(path, data=None):
    body = json.dumps(data).encode() if data is not None else None
    request = Request(BASE + path, body, {"Content-Type": "application/json"})
    with urlopen(request, timeout=12) as response:
        return json.load(response)


for case in ("A", "B", "C", "cancel"):
    query = {"dataset_id": "standard", "sql": cases["B" if case == "cancel" else case][0]}
    (proposal,) = call("/optimization/candidates", query)["candidates"]
    job = call("/experiments", {"candidate_id": proposal["candidate_id"]})
    path = "/experiments/" + job["experiment_id"]
    progress = []
    deadline = monotonic() + 315
    while True:
        assert monotonic() < deadline
        point = [job["status"], job["measured_trials"]]
        if not progress or point != progress[-1]:
            progress.append(point)
        if job["completed_at"]:
            break
        if case == "cancel" and job["status"] == "benchmarking" and not job["cancel_requested"]:
            job = call(path + "/cancel", {})
        else:
            sleep(0.02 if case == "cancel" else 0.1)
            job = call(path)
    record = {"query": query, "proposal": proposal, "observed": progress, "job": job}
    (folder / (case + ".json")).write_text(json.dumps(record, indent=2)+"\n")
    results = job["results"]
    print(case, progress, job["error"], results["summary"], flush=True)
    assert results["cleanup_verified"]
    if case == "cancel":
        assert job["status"] == "cancelled"
    else:
        assert job["status"] == "completed" and job["measured_trials"] == 40
        assert results["baseline_intact"] and results["candidate_data_intact"]
        assert results["equivalence"]["status"] == "equivalent_on_dataset"
