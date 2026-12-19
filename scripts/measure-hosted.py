"""Small, fixed HTTPS rehearsal. Never log SQL, cookies, IDs or response content."""

import argparse
import json
import math
import ssl
import subprocess
import threading
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPSConnection
from statistics import median

ORIGIN = "https://127.0.0.1:8443"
SERVICES = ("db", "api", "worker", "gateway")
EXAMPLES = (
    "SELECT id, amount FROM orders WHERE customer_id = 814",
    "SELECT status, COUNT(*), SUM(amount) FROM orders GROUP BY status",
    "SELECT id FROM orders WHERE status = 'paid'",
)
# Keep one small shell per service throughout. No docker socket in the stack.
PROBE = """
set -eu
cd /sys/fs/cgroup
while read -r tick; do
    read -r mem < memory.current
    while read -r key value; do
        case "$key" in
          usage_usec) cpu=$value ;;
          nr_throttled) throttled=$value ;;
        esac
    done < cpu.stat
    while read -r key value; do
        case "$key" in
          max) hits=$value ;;
          oom_kill) kills=$value ;;
        esac
    done < memory.events
    echo "$mem $cpu $throttled $hits $kills"
done
"""


class Visitor:
    def __init__(self, enabled):
        self.conn = HTTPSConnection(
            "127.0.0.1",
            8443,
            timeout=15,
            context=ssl.create_default_context(cafile=".lab/tls/cert.pem"),
        )
        self.headers = {
            "Origin": ORIGIN,
            "X-QueryLens": "1",
            "Content-Type": "application/json",
        }
        status, data, _ = self.request("capabilities")
        if (
            status != 200
            or data["profile"] != "hosted"
            or data["experiments"] is not enabled
        ):
            raise RuntimeError("Unexpected profile or experiment gate")

    def request(self, path, body=None):
        payload = json.dumps(body) if body is not None else None
        start = time.monotonic()
        self.conn.request(
            "POST" if payload else "GET", "/api/v1/" + path, payload, self.headers
        )
        response = self.conn.getresponse()
        raw = response.read()
        elapsed = (time.monotonic() - start) * 1000
        if cookie := response.getheader("Set-Cookie"):
            self.headers["Cookie"] = cookie.split(";")[0]
        return response.status, json.loads(raw), round(elapsed, 3)

    def ready(self):
        status, data, _ = self.request("readiness")
        if status != 200 or not (data["database"] and data["analysis"]):
            raise RuntimeError("Reader did not recover")

    def analyze(self, sql):
        status, data, http = self.request(
            "analyses", {"dataset_id": "standard", "sql": sql, "mode": "actual"}
        )
        if status == 200:
            return ["ok", http, data["normalized"]["execution_ms"]]
        if status == 429 and data["code"] in ("busy", "rate_limit"):
            return [data["code"], http, None]
        return [f"unexpected_{status}", http, None]


def experiment(visitor):
    status, proposal, _ = visitor.request(
        "optimization/candidates", {"dataset_id": "standard", "sql": EXAMPLES[0]}
    )
    if status != 200:
        raise RuntimeError("Proposal unavailable")
    status, job, _ = visitor.request(
        "experiments", {"candidate_id": proposal["candidates"][0]["candidate_id"]}
    )
    if status != 202:
        raise RuntimeError("Submission failed")
    for _ in range(90):
        time.sleep(1)
        status, job, _ = visitor.request("experiments/" + job["experiment_id"])
        if status != 200:
            raise RuntimeError("Poll failed")
        if job["completed_at"]:
            result = job["results"]
            if job["status"] != "completed" or not all(
                result[k]
                for k in (
                    "cleanup_verified",
                    "baseline_intact",
                    "candidate_data_intact",
                )
            ):
                raise RuntimeError("Incomplete experiment or integrity failure")
            return {
                "trials": job["measured_trials"],
                "index_bytes": result["index"]["bytes"],
            }
    raise RuntimeError("Observation ended before cleanup. Wait for readiness.")


def workload(visitors):
    def run(index):
        if len(visitors) == 10:
            time.sleep(index * 0.4)
        return visitors[index].analyze(sql)

    rows = []
    with ThreadPoolExecutor(max_workers=len(visitors)) as pool:
        for i, sql in enumerate(EXAMPLES):
            if i:
                time.sleep(3)
            rows.extend(pool.map(run, range(len(visitors))))
    times = sorted(row[1] for row in rows if row[0] == "ok")
    return {
        "counts": dict(Counter(row[0] for row in rows)),
        "http_median_ms": median(times) if times else None,
        "http_p95_ms": times[math.ceil(0.95 * len(times)) - 1]
        if len(times) >= 20
        else None,
        "rows": rows,
    }


def measure(probes, action):
    samples = []
    done = threading.Event()

    def sample():
        for p in probes:
            p.stdin.write("tick\n")
            p.stdin.flush()
        values = [list(map(int, p.stdout.readline().split())) for p in probes]
        if any(len(row) != 5 for row in values):
            raise RuntimeError("cgroup v2 counters unavailable")
        samples.append((time.monotonic(), list(zip(*values))))

    def monitor():
        while not done.wait(0.2):
            sample()

    sample()
    with ThreadPoolExecutor(max_workers=1) as pool:
        observer = pool.submit(monitor)
        try:
            output = action()
        finally:
            done.set()
            observer.result()
    sample()
    duration = samples[-1][0] - samples[0][0]
    deltas = [
        tuple(b - a for a, b in zip(before, after))
        for before, after in zip(samples[0][1], samples[-1][1])
    ]
    memory = [v[0] for _, v in samples]
    return {
        "seconds": round(duration, 3),
        "samples": len(samples),
        "max_bytes": list(map(max, zip(*memory))),
        "peak_sum_bytes": max(map(sum, memory)),
        "cpu_pct": [round(n / duration / 10000, 2) for n in deltas[1]],
        "throttled_periods": deltas[2],
        "memory_max_events": deltas[3],
        "oom_kills": deltas[4],
        "result": output,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=["analysis", "experiment"])
    enabled = parser.parse_args().mode == "experiment"
    probes = []
    try:
        for service in SERVICES:
            probes.append(
                subprocess.Popen(
                    [
                        "docker",
                        "exec",
                        "-i",
                        f"querylens-phase0-{service}-1",
                        "sh",
                        "-c",
                        PROBE,
                    ],
                    stdin=subprocess.PIPE,
                    stdout=subprocess.PIPE,
                    text=True,
                )
            )
        results = {"services": SERVICES, "idle": measure(probes, lambda: time.sleep(3))}
        for size in [1] if enabled else [1, 2, 5, 10]:
            visitors = [Visitor(enabled) for _ in range(size)]
            visitors[0].ready()
            record = measure(
                probes,
                lambda visitors=visitors: (
                    experiment(visitors[0]) if enabled else workload(visitors)
                ),
            )
            visitors[0].ready()
            record["ready_before_after"] = True
            results[str(size)] = record
            for visitor in visitors:
                visitor.conn.close()
        print(json.dumps(results, indent=2))
        for record in list(results.values())[1:]:
            if any(record["oom_kills"]) or any(record["memory_max_events"]):
                raise SystemExit("Memory pressure recorded")
            if record["result"] and not enabled:
                counts = record["result"]["counts"]
                if not counts.get("ok") or set(counts) - {"ok", "busy", "rate_limit"}:
                    raise SystemExit("Unexpected workload result")
    finally:
        for probe in probes:
            probe.stdin.close()
            probe.wait(timeout=10)


if __name__ == "__main__":
    main()
