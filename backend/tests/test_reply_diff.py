"""Unit tests for client reply reconciliation (reply_diff.py)."""

from reply_diff import reconcile_reply
from rule_engine import extract_candidates
from verification_gate import verify_candidates

INITIAL_TEXT = (
    "Hi, we need a modern five-page website for our cafe with a menu and a way to book tables. "
    "No online payments. Maybe add a loyalty programme later. We need it ASAP. "
    "My nephew can take photos."
)

REPLY_TEXT = (
    "Actually, make it three pages. A simple booking request form is enough. "
    "Launch by 20 January 2027."
)


def test_sample_reply_reconciliation_diff():
    initial_candidates = extract_candidates(INITIAL_TEXT, project_type="website", include_missing_defaults=True)
    initial_decisions, _ = verify_candidates(initial_candidates, INITIAL_TEXT)

    updated, changes, rejected = reconcile_reply(
        previous_decisions=initial_decisions,
        original_text=INITIAL_TEXT,
        reply_text=REPLY_TEXT,
        project_type="website",
    )

    assert rejected == 0
    by_cat_change = {c.category: c for c in changes}

    # Page count -> Changed (Five pages -> Three pages)
    page_change = by_cat_change["page_count"]
    assert page_change.result == "Changed"
    assert page_change.before_value == "Five pages"
    assert page_change.after_value == "Three pages"
    assert "three pages" in page_change.new_evidence_quote.lower()

    # Booking method -> Resolved (Request form)
    booking_change = by_cat_change["booking_method"]
    assert booking_change.result == "Resolved"
    assert booking_change.before_value == "Unclear"
    assert "request form" in booking_change.after_value.lower()
    assert "booking request form" in booking_change.new_evidence_quote.lower()

    # Launch deadline -> Resolved (20 Jan 2027)
    deadline_change = by_cat_change["launch_deadline"]
    assert deadline_change.result == "Resolved"
    assert deadline_change.before_value == "ASAP"
    assert deadline_change.after_value == "20 Jan 2027"
    assert "20 January 2027" in deadline_change.new_evidence_quote

    # Text ownership -> Still open
    text_change = by_cat_change["content_text_owner"]
    assert text_change.result == "Still open"
    assert text_change.new_evidence_quote == "Not stated"

    # Previous evidence is preserved in decision history
    updated_page = next(d for d in updated if d.category == "page_count")
    assert updated_page.status == "Confirmed"
    assert updated_page.summary == "Three pages"
    assert len(updated_page.history) == 1
    assert updated_page.history[0].evidence_quote == "five-page website"
