"""Deterministic eligibility from the original SQL, catalog and actual profile."""

import hashlib
import json

from feasibility.index_registry import INDEXES
from feasibility.sql_validation import validate, year_range

from ..schemas.models import Analysis, Candidate, Catalog, Proposals, Query

ORDER_CONTROL = "SELECT id, amount FROM orders ORDER BY amount, id LIMIT 100"


def digest(value: object) -> str:
    return hashlib.sha256(json.dumps(value, sort_keys=True).encode()).hexdigest()


def schema_id(data: Catalog) -> str:
    return digest(
        [t.model_dump(exclude={"estimated_rows", "pages"}) for t in data.tables]
    )


def propose(query: Query, data: Catalog, analysis: Analysis) -> Proposals:
    proposals = Proposals()
    tree = validate(query.sql)
    tables = {t.name: t for t in data.tables}
    relation = tree.args["from_"].this.name.lower()
    table = tables[relation]

    def add(
        rule: str,
        columns: list[str],
        preconditions: str,
        limitations: str,
        tradeoff: str,
        evidence: dict,
        rewrite: str | None = None,
    ) -> None:
        if not rewrite and (
            (relation, tuple(columns)) not in INDEXES
            or any(
                i.plain_btree and i.keys[: len(columns)] == columns
                for i in table.indexes
            )
        ):
            proposals.unsupported.append(
                f"{rule} · Key is unregistered or already indexed."
            )
            return
        identity = {
            "query_fingerprint": digest(query.sql),
            "dataset_id": data.dataset_id,
            "dataset_version": data.version,
            "schema_fingerprint": schema_id(data),
            "rule": rule,
            "relation": relation,
            "columns": columns,
            "rewritten_sql": rewrite,
        }
        proposals.candidates.append(
            Candidate.model_validate(
                {
                    **identity,
                    "candidate_id": digest(identity),
                    "kind": "date_range" if rewrite else "btree",
                    "index_method": None if rewrite else "btree",
                    "preconditions": preconditions,
                    "tradeoff": tradeoff,
                    "limitations": limitations,
                    "evidence": evidence,
                }
            )
        )

    for finding in analysis.recommendations:
        if finding.rule in ("SCAN01", "BROAD01"):
            column = tree.args["where"].this.left.name.lower()
            add(
                finding.rule,
                [column],
                finding.preconditions,
                finding.limitations,
                finding.tradeoff or "Additional index maintenance.",
                finding.evidence,
            )
        else:
            proposals.unsupported.append(f"{finding.rule} · {finding.action}")
    oid = next((c.type_oid for c in table.columns if c.name == "created_on"), None)
    evidence = {
        "operator": analysis.normalized.root.operation,
        "actual_rows": analysis.normalized.root.actual,
    }
    if rewrite := year_range(query.sql, oid):
        add(
            "DATE01",
            ["created_on"],
            "Whole YEAR equality on orders.created_on (DATE).",
            "Only years 1000–9998. Timestamps are excluded.",
            "A half-open range is more verbose. Planner choice depends on selectivity.",
            dict(evidence, type_oid=oid),
            rewrite,
        )
    if tree == validate(ORDER_CONTROL):
        add(
            "ORDER01",
            ["amount", "id"],
            "Phase 0 ordered LIMIT 100 on amount and id.",
            "Only this measured query shape is eligible. Visibility affects index-only access.",
            "Two keys increase storage and write overhead.",
            evidence,
        )
    if not proposals.candidates and not proposals.unsupported:
        proposals.unsupported.append(
            "No registered equality, DATE rewrite or ordered control matches this plan."
        )
    return proposals
