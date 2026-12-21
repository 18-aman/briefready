"""API integration tests for BriefReady FastAPI endpoints."""

from fastapi.testclient import TestClient

from main import app

client = TestClient(app)

SAMPLE_TEXT = (
    "Hi, we need a modern five-page website for our cafe with a menu and a way to book tables. "
    "No online payments. Maybe add a loyalty programme later. We need it ASAP. "
    "My nephew can take photos."
)

SAMPLE_REPLY = (
    "Actually, make it three pages. A simple booking request form is enough. "
    "Launch by 20 January 2027."
)


def test_health_endpoint():
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert "ai_configured" in body


def test_analyse_rules_only_and_reconcile_roundtrip():
    analyse_res = client.post(
        "/api/analyse",
        json={"text": SAMPLE_TEXT, "mode": "rules_only", "project_type": "website"},
    )
    assert analyse_res.status_code == 200
    data = analyse_res.json()
    assert data["mode_used"] == "rules_only"
    assert data["readiness"]["status"] == "Clarification needed"
    assert len(data["questions"]) <= 7
    assert any(item["label"].startswith("Online payments") for item in data["brief"]["confirmed_exclusions"])
    assert not any("loyalty" in item["label"].lower() for item in data["brief"]["confirmed_deliverables"])

    reconcile_res = client.post(
        "/api/reconcile",
        json={
            "previous_decisions": data["decisions"],
            "original_text": SAMPLE_TEXT,
            "reply_text": SAMPLE_REPLY,
            "mode": "rules_only",
            "project_type": "website",
        },
    )
    assert reconcile_res.status_code == 200
    rec = reconcile_res.json()
    change_results = {c["category"]: c["result"] for c in rec["changes"]}
    assert change_results["page_count"] == "Changed"
    assert change_results["booking_method"] == "Resolved"
    assert change_results["launch_deadline"] == "Resolved"
    assert change_results["content_text_owner"] == "Still open"


def test_payload_size_limit_returns_413():
    oversized = "a" * 10050
    res = client.post("/api/analyse", json={"text": oversized, "mode": "rules_only"})
    assert res.status_code == 413


def test_oversized_raw_body_rejected_before_parsing():
    body = b'{"text": "' + b"a" * 500_000 + b'"}'
    res = client.post("/api/analyse", content=body, headers={"content-type": "application/json"})
    assert res.status_code == 413


def test_not_assessed_lists_sentences_no_rule_covers():
    text = "We need a menu page. We also want online ordering and delivery tracking for drivers."
    data = client.post("/api/analyse", json={"text": text}).json()
    assert data["not_assessed"] == ["We also want online ordering and delivery tracking for drivers."]


def test_recompute_after_manual_override_updates_questions():
    data = client.post("/api/analyse", json={"text": SAMPLE_TEXT}).json()
    decisions = data["decisions"]
    for d in decisions:
        if d["category"] == "booking_method":
            d["status"] = "Confirmed"
            d["summary"] = "Request form (manual confirmation)"
            d["evidence_source"] = "user"
            d["origin"] = "user"
    res = client.post("/api/recompute", json={"decisions": decisions, "original_text": SAMPLE_TEXT})
    assert res.status_code == 200
    rec = res.json()
    assert "Booking method" not in rec["readiness"]["open_critical_blockers"]
    assert not any(q["category"] == "booking_method" for q in rec["questions"])
    booking_item = next(i for i in rec["brief"]["confirmed_deliverables"] if i["label"].startswith("Booking"))
    assert booking_item["evidence_source"] == "user"


def test_multiple_reply_rounds_keep_ids_unique():
    data = client.post("/api/analyse", json={"text": SAMPLE_TEXT}).json()
    first = client.post(
        "/api/reconcile",
        json={"previous_decisions": data["decisions"], "original_text": SAMPLE_TEXT, "reply_text": "We also want a blog."},
    ).json()
    second = client.post(
        "/api/reconcile",
        json={"previous_decisions": first["decisions"], "original_text": SAMPLE_TEXT, "reply_text": "And a newsletter too."},
    ).json()
    ids = [d["id"] for d in second["decisions"]]
    assert len(ids) == len(set(ids))


def test_reply_reopening_an_exclusion_is_changed_not_silently_kept():
    data = client.post("/api/analyse", json={"text": SAMPLE_TEXT}).json()
    rec = client.post(
        "/api/reconcile",
        json={
            "previous_decisions": data["decisions"],
            "original_text": SAMPLE_TEXT,
            "reply_text": "Online payments might be useful after all.",
        },
    ).json()
    change = next(c for c in rec["changes"] if c["category"] == "online_payments")
    assert change["result"] == "Changed"
    payments = next(d for d in rec["decisions"] if d["category"] == "online_payments")
    assert payments["status"] == "Unclear"
    assert payments["history"][0]["status"] == "Confirmed exclusion"


def test_rate_limit_returns_429(monkeypatch):
    import main

    monkeypatch.setattr(main, "RATE_LIMIT_PER_MINUTE", 2)
    for _ in range(2):
        assert client.post("/api/analyse", json={"text": "We need a menu."}).status_code == 200
    assert client.post("/api/analyse", json={"text": "We need a menu."}).status_code == 429
