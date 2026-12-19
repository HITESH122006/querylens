import pytest

from feasibility.benchmark import stats, summarize
from feasibility.plan_analyzer import OPERATIONS, operations
from feasibility.plan_extractor import normalize
from feasibility.recommendations import recommend


def test_unknown_recursive():
    tree = normalize({"Plan": {"Node Type": "Future", "Plans": [
        {"Node Type": "Gather", "Plans": [{"Node Type": "Seq Scan", "Actual Rows": 2,
                                          "Actual Loops": 3}]}]}})
    child = tree["root"]["children"][0]["children"][0]
    assert (child["id"], child["parent"]) == ("0.0.0", "0.0")
    assert child["Actual Rows"] == 2 and child["Actual Loops"] == 3
    assert child["Shared Hit Blocks"] is child["Actual Total Time"] is tree["execution_ms"] is None
    assert operations(tree) == ["Seq Scan"]


@pytest.mark.parametrize("kind", sorted(OPERATIONS))
def test_recognizes_fixture(kind):
    assert operations(normalize({"Plan": {"Node Type": kind}})) == [kind]


@pytest.mark.parametrize("rows,estimate,removed,keys,rules", [
    (10, 10, 9990, [], ["SCAN01"]), (10, 10, 9990, [("customer_id", "id")], ["DUP01"]),
    (9000, 9000, 1000, [], ["BROAD01"]), (2000, 30, 8000, [], ["CARD01"]),
    (9, 9, 100, [], []), (None, 10, None, [], []),
])
def test_rules(rows, estimate, removed, keys, rules):
    plan = normalize({"Plan": {"Node Type": "Seq Scan", "Relation Name": "orders",
                      "Actual Rows": rows, "Plan Rows": estimate, "Actual Loops": 1,
                      "Rows Removed by Filter": removed}})
    result = recommend("SELECT id FROM orders WHERE customer_id=814", plan, {"orders": keys})
    assert [r["rule"] for r in result] == rules
    assert all(r["status"] == "unverified" and r["evidence"] for r in result)


@pytest.mark.parametrize("a,b,wins,expected", [
    (20, 18, 16, "improvement"), (20, 22, 16, "regression"),
    (20, 18, 15, "inconclusive"), (10, 9, 20, "inconclusive"),
    (100, 91, 20, "inconclusive"), (5, 5, 20, "inconclusive"),
])
def test_protocol(a, b, wins, expected):
    pairs = [[{"Execution Time": a}, {"Execution Time": b if i < wins else a}]
             for i in range(20)]
    assert summarize(pairs, "equivalent_on_dataset")["classification"] == expected
    assert summarize(pairs, "different")["classification"] == "inconclusive"
    pairs[-1][0] = {"error": "timeout"}
    result = summarize(pairs, "equivalent_on_dataset")
    assert result["classification"] == "inconclusive" and result["failed_pairs"] == 1


def test_statistics():
    assert stats([1, 2, 3, 4, 9]) == dict(minimum=1, maximum=9, median=3, iqr=2)


def test_limit_early_stop_is_not_misestimation():
    plan = normalize({"Plan": {"Node Type": "Index Only Scan", "Relation Name": "orders",
                      "Actual Rows": 100, "Plan Rows": 100000, "Actual Loops": 1}})
    assert not recommend("SELECT id FROM orders ORDER BY id LIMIT 100", plan, {})
