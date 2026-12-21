"""Unit tests for the No-Assumption Gate (verification_gate.py)."""

from schemas import CandidateDecision
from verification_gate import extract_verbatim_quote, verify_candidate, verify_candidates

SAMPLE_TEXT = (
    "Hi, we need a modern five-page website for our cafe with a menu and a way to book tables. "
    "No online payments. Maybe add a loyalty programme later. We need it ASAP. "
    "My nephew can take photos."
)


def test_exact_quote_match_case_and_whitespace_insensitive():
    quote = extract_verbatim_quote(SAMPLE_TEXT, "FIVE-PAGE   website")
    assert quote == "five-page website"


def test_fabricated_llm_quote_is_rejected():
    candidate = CandidateDecision(
        category="design_style",
        title="Brand colours",
        summary="Dark green and gold theme",
        proposed_status="Confirmed",
        evidence_quote="dark green and gold theme",
        origin="llm",
    )
    outcome = verify_candidate(candidate, SAMPLE_TEXT, decision_id="llm-1", drop_unverified_llm=True)
    assert outcome.accepted is False
    assert outcome.decision is None
    assert outcome.rejection_reason is not None


def test_fabricated_rule_quote_is_downgraded_never_confirmed():
    candidate = CandidateDecision(
        category="budget",
        title="Budget",
        summary="$5000 budget",
        proposed_status="Confirmed",
        evidence_quote="$5000 budget",
        origin="rules",
    )
    outcome = verify_candidate(candidate, SAMPLE_TEXT, decision_id="rule-1", drop_unverified_llm=True)
    assert outcome.accepted is True
    assert outcome.decision is not None
    assert outcome.decision.status == "Unclear"
    assert outcome.decision.evidence_quote == "Not stated"


def test_conditional_maybe_cannot_enter_confirmed():
    candidate = CandidateDecision(
        category="future_optional",
        title="Loyalty programme",
        summary="Loyalty programme",
        proposed_status="Confirmed",
        evidence_quote="Maybe add a loyalty programme later.",
        origin="llm",
    )
    outcome = verify_candidate(candidate, SAMPLE_TEXT, decision_id="llm-2")
    assert outcome.accepted is True
    assert outcome.decision is not None
    assert outcome.decision.status == "Unclear"
    assert "conditional" in (outcome.decision.verification_note or "").lower()


def test_explicit_exclusion_reclassified_to_confirmed_exclusion():
    candidate = CandidateDecision(
        category="online_payments",
        title="Online payments",
        summary="Online payments",
        proposed_status="Confirmed",
        evidence_quote="No online payments.",
        origin="llm",
    )
    outcome = verify_candidate(candidate, SAMPLE_TEXT, decision_id="llm-3")
    assert outcome.accepted is True
    assert outcome.decision is not None
    assert outcome.decision.status == "Confirmed exclusion"


def test_ambiguous_asap_downgraded_from_confirmed():
    candidate = CandidateDecision(
        category="launch_deadline",
        title="Launch date",
        summary="Launch soon",
        proposed_status="Confirmed",
        evidence_quote="ASAP",
        origin="llm",
    )
    outcome = verify_candidate(candidate, SAMPLE_TEXT, decision_id="llm-4")
    assert outcome.accepted is True
    assert outcome.decision is not None
    assert outcome.decision.status == "Unclear"


def test_concrete_simple_booking_request_form_stays_confirmed():
    reply = "Actually, make it three pages. A simple booking request form is enough. Launch by 20 January 2027."
    candidate = CandidateDecision(
        category="booking_method",
        title="Booking method",
        summary="Request form (manual confirmation)",
        proposed_status="Confirmed",
        evidence_quote="booking request form",
        origin="rules",
        is_concrete=True,
    )
    outcome = verify_candidate(candidate, reply, decision_id="rep-1", evidence_source="reply")
    assert outcome.accepted is True
    assert outcome.decision is not None
    assert outcome.decision.status == "Confirmed"


def test_verify_candidates_counts_rejected_llm_proposals():
    candidates = [
        CandidateDecision(
            category="page_count",
            title="Page count",
            summary="Five pages",
            proposed_status="Confirmed",
            evidence_quote="five-page website",
            origin="rules",
        ),
        CandidateDecision(
            category="budget",
            title="Budget",
            summary="$2000",
            proposed_status="Confirmed",
            evidence_quote="our budget is $2000",
            origin="llm",
        ),
    ]
    verified, rejected = verify_candidates(candidates, SAMPLE_TEXT)
    assert len(verified) == 1
    assert rejected == 1
