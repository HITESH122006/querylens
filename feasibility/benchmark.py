import json
from pathlib import Path
from statistics import median, quantiles

import psycopg

from .plan_extractor import explain

DEFINITIONS = Path("experiments/definitions")
PROTOCOL = json.loads((DEFINITIONS / "protocol.json").read_text())


def stats(values):
    if not values:
        return None
    cuts = quantiles(values, method="inclusive") if len(values) > 1 else values * 3
    return dict(median=median(values), minimum=min(values), maximum=max(values),
                iqr=cuts[2] - cuts[0])


def summarize(pairs, status):
    times = [[trial.get("Execution Time") for trial in pair] for pair in pairs]
    complete = [(a, b) for a, b in times if a is not None and b is not None]
    wins = sum(a > b for a, b in complete)
    losses = sum(a < b for a, b in complete)
    result = dict(classification="inconclusive", wins=wins, losses=losses,
                  ties=len(complete)-wins-losses, failed_pairs=len(times)-len(complete))
    if not complete:
        return result
    base, candidate = (stats(v) for v in zip(*complete))
    a, b = base["median"], candidate["median"]
    change = 100 * (b - a) / a if a else None
    result.update(baseline=base, candidate=candidate, change_pct=change,
                  speedup=a / b if b else None)
    p = PROTOCOL
    if (len(complete) == len(times) == p["pairs"] and status == "equivalent_on_dataset"
            and change is not None and abs(change) >= p["percent_at_least"]
            and abs(a - b) > p["absolute_ms_over"]):
        if b < a and wins >= p["wins_at_least"]:
            result["classification"] = "improvement"
        if b > a and losses >= p["wins_at_least"]:
            result["classification"] = "regression"
    return result


def run_pairs(connections, queries, count, output, checkpoint=None):
    for i in range(count):
        pair = [{}, {}]
        output.append(pair)
        for j in (1, 0) if i % 2 else (0, 1):
            if checkpoint:
                checkpoint()
            try:
                # Savepoint isolates a failed trial from subsequent pairs.
                with connections[j].transaction():
                    pair[j] = explain(connections[j], queries[j], "trial")
            except psycopg.Error as error:
                pair[j] = {"error": type(error).__name__, "sqlstate": error.sqlstate}
            if checkpoint:
                checkpoint()
