"""Client reply reconciliation and Before / After diff generator."""

from __future__ import annotations

import re

from decision_engine import (
    CATEGORY_ORDER,
    build_brief_sections,
    build_dependency_map,
    build_priority_questions,
    build_readiness_check,
    merge_verified_decisions,
)
from rule_engine import extract_candidates, _parse_page_number, _format_page_summary
from schemas import (
    CandidateDecision,
    Decision,
    DiffResult,
    EvidenceRecord,
    ProjectType,
    ReconcileChange,
)
from verification_gate import verify_candidates


def _short_value(decision: Decision) -> str:
    if decision.status == "Missing":
        return "Missing"
    if decision.status == "Confirmed exclusion":
        return decision.summary
    if decision.category == "launch_deadline" and decision.status == "Unclear":
        return decision.evidence_quote if decision.evidence_quote != "Not stated" else "Unclear"
    if decision.category == "booking_method" and decision.status == "Unclear":
        return "Unclear"
    if decision.category == "booking_method" and decision.status == "Confirmed":
        # Keep label crisp e.g. "Request form (manual confirmation)"
        return decision.summary
    return decision.summary


def reconcile_reply(
    previous_decisions: list[Decision],
    original_text: str,
    reply_text: str,
    project_type: ProjectType = "website",
    extra_llm_decisions: list[Decision] | None = None,
) -> tuple[list[Decision], list[ReconcileChange], int]:
    """Reconcile a new client reply against previous decisions.

    Returns (updated_decisions, changes, rejected_proposals_count).
    """
    rule_candidates = extract_candidates(
        reply_text,
        project_type=project_type,
        include_missing_defaults=False,
    )
    # A relative increase needs an accepted total. Never use the increment as the total.
    increment = re.fullmatch(
        r"(?:please\s+)?(?:add\s+|include\s+|we need\s+)?(\w+)\s+(?:more|additional|extra)\s+pages?[.!]?",
        reply_text.strip(), re.I,
    )
    if increment:
        base = next((d for d in previous_decisions if d.category == "page_count" and d.status == "Confirmed"), None)
        total = re.fullmatch(r"(\w+) pages?", base.summary, re.I) if base else None
        old = _parse_page_number(total[1]) if total else None
        delta = _parse_page_number(increment[1])
        if delta:
            count = old + delta if old and old + delta <= 100 else None
            rule_candidates.append(CandidateDecision(
                category="page_count", title="Page count",
                summary=_format_page_summary(count) if count else "Confirm the new page total",
                proposed_status="Confirmed" if count else "Unclear",
                evidence_quote=reply_text.strip(), is_concrete=bool(count),
            ))
    verified_reply_rules, rejected = verify_candidates(
        rule_candidates,
        source_text=reply_text,
        evidence_source="reply",
        id_prefix="rep",
    )

    reply_decisions = merge_verified_decisions(
        verified_reply_rules,
        extra_llm_decisions or [],
    )

    reply_by_category: dict[str, Decision] = {}
    reply_by_title: dict[str, Decision] = {}
    for rd in reply_decisions:
        if rd.category not in {"future_optional", "core_capabilities", "other"}:
            reply_by_category[rd.category] = rd
        else:
            reply_by_title[rd.title.lower()] = rd

    updated_decisions: list[Decision] = []
    changes: list[ReconcileChange] = []
    matched_reply_ids: set[str] = set()

    for prev in previous_decisions:
        match: Decision | None = None
        if prev.category not in {"future_optional", "core_capabilities", "other"}:
            match = reply_by_category.get(prev.category)
        else:
            match = reply_by_title.get(prev.title.lower())

        if match is not None:
            matched_reply_ids.add(match.id)
            before_val = _short_value(prev)
            after_val = _short_value(match)

            # Determine diff result
            result: DiffResult
            if prev.status in {"Unclear", "Missing"} and match.status in {"Confirmed", "Confirmed exclusion"}:
                result = "Resolved"
            elif prev.status in {"Confirmed", "Confirmed exclusion"} and match.status in {"Confirmed", "Confirmed exclusion"}:
                if prev.summary.lower() != match.summary.lower() or prev.status != match.status:
                    result = "Changed"
                else:
                    # Same confirmation reiterated
                    updated_decisions.append(prev)
                    continue
            elif match.status == "Unclear" and prev.status in {"Confirmed", "Confirmed exclusion"}:
                # The reply reopens a settled decision: show it, never resolve it silently.
                result = "Changed"
            else:
                result = "Still open"

            history = list(prev.history)
            history.append(
                EvidenceRecord(
                    status=prev.status,
                    summary=prev.summary,
                    evidence_quote=prev.evidence_quote,
                    source=prev.evidence_source,
                )
            )

            updated = Decision(
                id=prev.id,
                category=prev.category,
                title=prev.title,
                summary=match.summary,
                status=match.status,
                evidence_quote=match.evidence_quote,
                evidence_source="reply",
                origin=match.origin,
                is_critical_blocker=prev.is_critical_blocker or match.is_critical_blocker,
                verification_note=match.verification_note,
                previous_value=f"{prev.status}: {prev.summary}" if prev.evidence_quote == "Not stated" else f'{prev.summary} ("{prev.evidence_quote}")',
                history=history,
            )
            updated_decisions.append(updated)

            changes.append(
                ReconcileChange(
                    decision_id=prev.id,
                    category=prev.category,
                    decision=prev.title,
                    before_value=before_val,
                    after_value=after_val,
                    new_evidence_quote=match.evidence_quote,
                    result=result,
                )
            )
        else:
            updated_decisions.append(prev)
            if prev.status in {"Unclear", "Missing"}:
                changes.append(
                    ReconcileChange(
                        decision_id=prev.id,
                        category=prev.category,
                        decision=prev.title,
                        before_value=_short_value(prev),
                        after_value="No answer in the reply",
                        new_evidence_quote="Not stated",
                        result="Still open",
                    )
                )

    # Append brand new decisions introduced only in the reply, with IDs that stay unique
    # across several reply rounds.
    used_ids = {d.id for d in updated_decisions}
    round_no = 1 + max((len(d.history) for d in previous_decisions), default=0)
    for rd in reply_decisions:
        if rd.id in matched_reply_ids:
            continue
        new_id = rd.id
        suffix = round_no
        while new_id in used_ids:
            new_id = f"{rd.id}-r{suffix}"
            suffix += 1
        used_ids.add(new_id)
        rd = rd.model_copy(update={"id": new_id})
        updated_decisions.append(rd)
        result = "Resolved" if rd.status in {"Confirmed", "Confirmed exclusion"} else "Still open"
        changes.append(
            ReconcileChange(
                decision_id=rd.id,
                category=rd.category,
                decision=rd.title,
                before_value="Not mentioned",
                after_value=_short_value(rd),
                new_evidence_quote=rd.evidence_quote,
                result=result,
            )
        )

    # Order diff table: Changed first, Resolved second, Still open third
    order_map: dict[DiffResult, int] = {"Changed": 1, "Resolved": 2, "Still open": 3}
    changes.sort(key=lambda c: order_map.get(c.result, 99))

    return _sort_decisions(updated_decisions), changes, rejected


def _sort_decisions(decisions: list[Decision]) -> list[Decision]:
    return sorted(decisions, key=lambda d: (CATEGORY_ORDER.get(d.category, 99), d.title.lower()))


def build_reconcile_outputs(
    updated_decisions: list[Decision],
    project_type: ProjectType,
    original_text: str,
):
    readiness = build_readiness_check(updated_decisions)
    dependency_map = build_dependency_map(updated_decisions)
    questions = build_priority_questions(updated_decisions, max_questions=7)
    brief = build_brief_sections(updated_decisions, project_type=project_type, source_text=original_text)
    return readiness, dependency_map, questions, brief
