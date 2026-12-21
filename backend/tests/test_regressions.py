"""Regression tests for misclassifications found during the Round 2 review.

Each case was a real bug: most were false confirmations, the error the
No-Assumption Gate exists to prevent.
"""

import pytest

from rule_engine import extract_candidates
from verification_gate import verify_candidates


def _decide(text: str, project_type: str = "website"):
    candidates = extract_candidates(text, project_type=project_type, include_missing_defaults=False)
    verified, _ = verify_candidates(candidates, text)
    return {d.category: d for d in verified}


def test_historical_year_is_not_a_confirmed_launch_date():
    decisions = _decide("Our cafe opened in 2019 and we want a new website.")
    assert "launch_deadline" not in decisions


def test_past_launch_date_is_unclear():
    d = _decide("Launch on 1 June 2025.")["launch_deadline"]
    assert d.status == "Unclear"
    assert "past" in d.summary


def test_date_without_year_is_unclear_not_assumed():
    d = _decide("We need it live by March 15.")["launch_deadline"]
    assert d.status == "Unclear"
    assert "year not stated" in d.summary


def test_relative_deadline_is_unclear():
    d = _decide("We need it next Friday.")["launch_deadline"]
    assert d.status == "Unclear"
    assert d.evidence_quote == "next Friday"


def test_design_reference_not_provided_yet_is_unclear():
    d = _decide("No figma yet, we want something modern.")["design_style"]
    assert d.status == "Unclear"


def test_design_reference_url_placeholder_is_detected():
    d = _decide("Design should be like [URL_1] please.")["design_style"]
    assert d.status == "Confirmed"
    assert d.evidence_quote == "like [URL_1]"


def test_recipe_book_is_not_a_booking_request():
    assert "booking_method" not in _decide("Our recipe book should be featured on the homepage.")


def test_booking_at_sentence_end_is_detected():
    d = _decide("We need booking.")["booking_method"]
    assert d.status == "Unclear"
    assert d.is_critical_blocker is True


def test_dont_add_is_an_exclusion():
    d = _decide("Please don't add a blog.")["future_optional"]
    assert d.status == "Confirmed exclusion"


def test_conditional_exclusion_is_unclear_with_consistent_summary():
    d = _decide("We don't need online payments, but maybe later.")["online_payments"]
    assert d.status == "Unclear"
    assert not d.summary.lower().startswith("excluded")


def test_well_provide_text_confirms_owner():
    d = _decide("We need a 3 page site. We'll provide all the text content.")["content_text_owner"]
    assert d.status == "Confirmed"


def test_rejection_wording_cannot_exclude_a_non_feature():
    # "No ... yet" about photos must not turn the photo owner into a "Confirmed exclusion".
    d = _decide("No photos yet, my nephew can take them.")["content_photo_owner"]
    assert d.status == "Unclear"


@pytest.mark.parametrize(
    "text, expected",
    [
        ("We already have a domain and hosting.", "Confirmed"),
        ("Not sure about hosting.", "Unclear"),
    ],
)
def test_hosting_decision(text, expected):
    assert _decide(text)["hosting_domain"].status == expected


def test_revision_rounds_with_number_confirmed():
    d = _decide("Please include two rounds of revisions.")["revisions"]
    assert d.status == "Confirmed"
    assert d.summary == "Two rounds of revisions"


def test_menu_without_article_pattern_detected():
    assert _decide("We need a menu.")["menu_capability"].status == "Confirmed"
