"""No-Assumption Gate: programmatically verify every candidate decision and quote."""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Literal

from rule_engine import (
    contains_ambiguity,
    contains_conditional,
    contains_exclusion,
    find_enclosing_sentence,
    normalize_ws,
)
from schemas import CandidateDecision, Decision, DecisionStatus

NO_EVIDENCE_VALUES = {"", "not stated", "none", "n/a", "null", "unknown"}

# Only scope features can be explicitly excluded. Deadlines, budgets, owners etc. cannot.
EXCLUDABLE_CATEGORIES = {
    "menu_capability",
    "booking_method",
    "online_payments",
    "core_capabilities",
    "future_optional",
    "other",
}
# Categories whose quote is usually a whole sentence, so sentence-level rejection wording applies.
SENTENCE_EXCLUSION_CATEGORIES = {"online_payments", "future_optional", "core_capabilities"}


@dataclass(frozen=True)
class GateOutcome:
    accepted: bool
    decision: Decision | None
    rejection_reason: str | None = None


def extract_verbatim_quote(source_text: str, candidate_quote: str) -> str | None:
    """Return the exact verbatim slice from source_text matching candidate_quote.

    Matching is case-insensitive and whitespace-normalized (including smart quotes/dashes),
    while preserving the exact original characters from source_text for UI highlighting.
    Returns None if the quote does not exist verbatim in source_text.
    """
    norm_quote = normalize_ws(candidate_quote)
    if norm_quote.lower() in NO_EVIDENCE_VALUES:
        return None

    # Build a normalized view with index mapping back to original source_text
    norm_chars: list[str] = []
    orig_indices: list[int] = []
    prev_ws = True

    translation = {
        "\u201c": '"',
        "\u201d": '"',
        "\u2018": "'",
        "\u2019": "'",
        "\u2013": "-",
        "\u2014": "-",
        "\u00a0": " ",
    }

    for idx, ch in enumerate(source_text):
        mapped = translation.get(ch, ch)
        if mapped.isspace():
            if not prev_ws:
                norm_chars.append(" ")
                orig_indices.append(idx)
                prev_ws = True
        else:
            norm_chars.append(mapped.lower())
            orig_indices.append(idx)
            prev_ws = False

    norm_source = "".join(norm_chars).strip()
    # Adjust orig_indices if leading whitespace was stripped (prev_ws starts True so no leading space)
    needle = norm_quote.lower()

    pos = norm_source.find(needle)
    if pos == -1:
        return None

    end_norm_idx = pos + len(needle) - 1
    orig_start = orig_indices[pos]
    orig_end = orig_indices[end_norm_idx] + 1
    return source_text[orig_start:orig_end].strip()


def _has_concrete_override(candidate: CandidateDecision, verbatim_quote: str) -> bool:
    """Check whether a quote containing a mild modifier like 'simple' is still concrete."""
    low = verbatim_quote.lower()
    if candidate.category == "booking_method":
        if re.search(
            r"\b(?:booking|reservation|appointment|request)\s+form\b|\breal[-\s]?time\b|\blive\s+slots\b|\binstant\s+booking\b|\bcalendar\s+sync\b",
            low,
        ):
            return True
    if candidate.category == "launch_deadline" and candidate.parsed_date:
        return True
    if candidate.category == "page_count" and re.search(r"\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s*[-\s]pages?\b", low):
        return True
    return False


def verify_candidate(
    candidate: CandidateDecision,
    source_text: str,
    decision_id: str,
    evidence_source: Literal["initial", "reply", "user"] = "initial",
    drop_unverified_llm: bool = True,
) -> GateOutcome:
    """Verify a single candidate decision via exact quote match + commitment context check."""
    # Missing items legitimately carry no quote
    if candidate.proposed_status == "Missing" and normalize_ws(candidate.evidence_quote).lower() in NO_EVIDENCE_VALUES:
        return GateOutcome(
            accepted=True,
            decision=Decision(
                id=decision_id,
                category=candidate.category,
                title=candidate.title,
                summary=candidate.summary or "Not stated",
                status="Missing",
                evidence_quote="Not stated",
                evidence_source=evidence_source,
                origin=candidate.origin,
                is_critical_blocker=candidate.is_critical_blocker,
                verification_note="No supporting statement found in message.",
            ),
        )

    # Check 1: Exact Quote Match
    verbatim = extract_verbatim_quote(source_text, candidate.evidence_quote)
    if verbatim is None:
        reason = (
            f"Quote not found verbatim in source message: '{candidate.evidence_quote[:80]}'."
        )
        if drop_unverified_llm and candidate.origin == "llm":
            return GateOutcome(accepted=False, decision=None, rejection_reason=reason)
        return GateOutcome(
            accepted=True,
            decision=Decision(
                id=decision_id,
                category=candidate.category,
                title=candidate.title,
                summary=f"{candidate.summary} (unverified quote removed)",
                status="Unclear" if candidate.proposed_status != "Missing" else "Missing",
                evidence_quote="Not stated",
                evidence_source=evidence_source,
                origin=candidate.origin,
                is_critical_blocker=candidate.is_critical_blocker,
                verification_note=f"No-Assumption Gate downgraded this item: {reason}",
            ),
            rejection_reason=reason,
        )

    # Check 2: Commitment Context Check
    enclosing_sentence = find_enclosing_sentence(source_text, verbatim)
    status: DecisionStatus = candidate.proposed_status
    notes: list[str] = []

    is_excl_quote = contains_exclusion(verbatim)
    is_excl_sentence = contains_exclusion(enclosing_sentence)
    # Do not transfer a negation from a different clause to a quoted feature.
    if candidate.category == "core_capabilities" and not is_excl_quote and re.search(r"[,;]|\bbut\b|लेकिन", enclosing_sentence, re.I):
        is_excl_sentence = False
    is_cond_quote = contains_conditional(verbatim)
    is_cond_sentence = contains_conditional(enclosing_sentence)

    summary = candidate.summary
    is_excludable = candidate.category in EXCLUDABLE_CATEGORIES

    # A non-feature decision (deadline, budget, owner...) can never be an "exclusion".
    if status == "Confirmed exclusion" and not is_excludable:
        status = "Unclear"
        notes.append("Downgraded to Unclear: this decision type cannot be excluded from scope.")

    # Explicit exclusions MUST be Confirmed exclusion (unless the clause is conditional like "maybe no blog")
    if candidate.origin == "rules" and "has conflicting statements" in candidate.summary:
        status = "Unclear"
        notes.append("Check conflicting statements before confirming.")
    elif is_excludable and (
        is_excl_quote
        or (is_excl_sentence and len(enclosing_sentence) <= 120 and candidate.category in SENTENCE_EXCLUSION_CATEGORIES)
    ):
        if is_cond_quote or is_cond_sentence:
            if status in {"Confirmed", "Confirmed exclusion"}:
                status = "Unclear"
                notes.append("Downgraded to Unclear: exclusion appears conditional.")
        else:
            if status != "Confirmed exclusion":
                notes.append("Reclassified as Confirmed exclusion due to explicit rejection wording.")
            status = "Confirmed exclusion"
    # Conditional wording MUST NEVER enter Confirmed
    elif is_cond_quote or is_cond_sentence:
        if status == "Confirmed":
            status = "Unclear"
            notes.append("Downgraded from Confirmed to Unclear due to conditional/uncommitted wording.")
        elif status == "Unclear":
            notes.append("Verified conditional wording; kept outside confirmed deliverables.")
    # Ambiguity check on proposed Confirmed decisions
    elif status == "Confirmed" and contains_ambiguity(verbatim) and not _has_concrete_override(candidate, verbatim):
        status = "Unclear"
        notes.append("Downgraded from Confirmed to Unclear due to ambiguous wording.")

    # Never allow Missing if we actually have a quote for it? Leave explicit Missing only when quote empty.
    if status == "Missing":
        status = "Unclear"
        notes.append("Upgraded from Missing to Unclear because related wording exists in the message.")

    # Keep the summary consistent with the final status (never "Excluded: x" on an Unclear item)
    if status != "Confirmed exclusion" and summary.lower().startswith("excluded:"):
        summary = f"Possibly excluded: {summary.split(':', 1)[1].strip()} (not committed)"

    if not notes:
        notes.append("Exact quote matched and commitment context verified.")

    return GateOutcome(
        accepted=True,
        decision=Decision(
            id=decision_id,
            category=candidate.category,
            title=candidate.title,
            summary=summary,
            status=status,
            evidence_quote=verbatim,
            evidence_source=evidence_source,
            origin=candidate.origin,
            is_critical_blocker=candidate.is_critical_blocker,
            verification_note=" ".join(notes),
        ),
    )


def verify_candidates(
    candidates: list[CandidateDecision],
    source_text: str,
    evidence_source: Literal["initial", "reply", "user"] = "initial",
    id_prefix: str = "dec",
) -> tuple[list[Decision], int]:
    """Run all candidate decisions through the No-Assumption Gate.

    Returns (verified_decisions, rejected_count).
    """
    verified: list[Decision] = []
    rejected = 0

    for idx, candidate in enumerate(candidates, start=1):
        dec_id = f"{id_prefix}-{candidate.category}-{idx}"
        outcome = verify_candidate(
            candidate=candidate,
            source_text=source_text,
            decision_id=dec_id,
            evidence_source=evidence_source,
            drop_unverified_llm=True,
        )
        if outcome.rejection_reason:
            rejected += 1
        if outcome.accepted and outcome.decision is not None:
            verified.append(outcome.decision)

    return verified, rejected
