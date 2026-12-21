"""Unit tests for the deterministic rule engine (rule_engine.py)."""

from decision_engine import build_priority_questions, build_readiness_check
from rule_engine import (
    contains_ambiguity,
    contains_conditional,
    contains_exclusion,
    extract_candidates,
)
from verification_gate import verify_candidates

SAMPLE_TEXT = (
    "Hi, we need a modern five-page website for our cafe with a menu and a way to book tables. "
    "No online payments. Maybe add a loyalty programme later. We need it ASAP. "
    "My nephew can take photos."
)


def _by_category(text: str):
    candidates = extract_candidates(text, project_type="website", include_missing_defaults=True)
    verified, _ = verify_candidates(candidates, text)
    return {d.category: d for d in verified}


def test_sample_request_expected_classifications():
    decisions = _by_category(SAMPLE_TEXT)

    assert decisions["page_count"].status == "Confirmed"
    assert decisions["page_count"].summary == "Five pages"
    assert decisions["page_count"].evidence_quote == "five-page website"

    assert decisions["menu_capability"].status == "Confirmed"
    assert decisions["menu_capability"].evidence_quote == "with a menu"

    assert decisions["booking_method"].status == "Unclear"
    assert decisions["booking_method"].evidence_quote == "a way to book tables"
    assert decisions["booking_method"].is_critical_blocker is True

    assert decisions["online_payments"].status == "Confirmed exclusion"
    assert decisions["online_payments"].evidence_quote == "No online payments."

    assert decisions["future_optional"].title == "Loyalty programme"
    assert decisions["future_optional"].status == "Unclear"
    assert "Maybe add a loyalty programme later." in decisions["future_optional"].evidence_quote

    assert decisions["launch_deadline"].status == "Unclear"
    assert decisions["launch_deadline"].evidence_quote == "ASAP"

    assert decisions["design_style"].status == "Unclear"
    assert decisions["design_style"].evidence_quote == "modern"

    assert decisions["content_text_owner"].status == "Missing"
    assert decisions["content_text_owner"].evidence_quote == "Not stated"


def test_readiness_check_flags_clarification_needed_and_caps_questions():
    candidates = extract_candidates(SAMPLE_TEXT, project_type="website", include_missing_defaults=True)
    verified, _ = verify_candidates(candidates, SAMPLE_TEXT)
    readiness = build_readiness_check(verified)
    questions = build_priority_questions(verified, max_questions=7)

    assert readiness.status == "Clarification needed"
    assert readiness.is_ready is False
    assert "Booking method" in readiness.open_critical_blockers
    assert "Launch date" in readiness.open_critical_blockers
    assert "Acceptance criteria" in readiness.open_critical_blockers
    assert 1 <= len(questions) <= 7
    assert "booking" in questions[0].question.lower()


def test_trigger_helpers():
    assert contains_conditional("Maybe add a loyalty programme later.") is True
    assert contains_conditional("We definitely need a menu.") is False

    assert contains_exclusion("No online payments.") is True
    assert contains_exclusion("Without a blog please.") is True
    assert contains_exclusion("We need a menu.") is False

    assert contains_ambiguity("We need it ASAP and modern.") is True
    assert contains_ambiguity("Launch by 20 January 2027.") is False


def test_dateparser_parses_explicit_launch_date():
    text = "Launch by 20 January 2027."
    candidates = extract_candidates(text, project_type="website", include_missing_defaults=False)
    verified, _ = verify_candidates(candidates, text)
    deadline = next(d for d in verified if d.category == "launch_deadline")
    assert deadline.status == "Confirmed"
    assert deadline.summary == "20 Jan 2027"
    assert "20 January 2027" in deadline.evidence_quote


def test_small_software_capabilities_detected():
    text = "Build an internal admin dashboard with user auth and CSV export. No notifications needed."
    candidates = extract_candidates(text, project_type="small_software", include_missing_defaults=False)
    verified, _ = verify_candidates(candidates, text)
    titles = {d.title: d.status for d in verified}
    assert titles["Dashboard"] == "Confirmed"
    assert titles["Authentication & user roles"] == "Confirmed"
    assert titles["Reporting & export"] == "Confirmed"
    assert titles["Notifications"] == "Confirmed exclusion"
