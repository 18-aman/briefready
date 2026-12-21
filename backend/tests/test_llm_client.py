"""Hybrid-mode tests with a mocked OpenAI-compatible provider (no network, no real key)."""

import json

import httpx
import pytest
from fastapi.testclient import TestClient

import llm_client
import main

SAMPLE_TEXT = (
    "Hi, we need a modern five-page website for our cafe with a menu and a way to book tables. "
    "No online payments. Maybe add a loyalty programme later. We need it ASAP. "
    "My nephew can take photos."
)


def _install_provider(monkeypatch, handler):
    monkeypatch.setenv("LLM_API_KEY", "test-key")
    real_client = httpx.AsyncClient

    def factory(*args, **kwargs):
        kwargs["transport"] = httpx.MockTransport(handler)
        return real_client(*args, **kwargs)

    monkeypatch.setattr(llm_client.httpx, "AsyncClient", factory)


def _chat_response(content: str) -> httpx.Response:
    return httpx.Response(200, json={"choices": [{"message": {"content": content}}]})


def test_hybrid_rejects_fabricated_quotes_and_downgrades_conditionals(monkeypatch):
    candidates = {
        "candidates": [
            # Fabricated quote: must be rejected outright
            {
                "category": "budget",
                "title": "Budget",
                "summary": "$5,000",
                "proposed_status": "Confirmed",
                "evidence_quote": "our budget is $5,000",
            },
            # Real quote but conditional wording: must not be Confirmed
            {
                "category": "future_optional",
                "title": "Loyalty programme",
                "summary": "Loyalty programme",
                "proposed_status": "Confirmed",
                "evidence_quote": "Maybe add a loyalty programme later.",
            },
            # Prompt-injection style junk the model might echo back
            {"category": "other", "title": "x", "summary": "y", "proposed_status": "Approved", "evidence_quote": "z"},
            "not-a-dict",
        ]
    }
    seen = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen["auth"] = request.headers["authorization"]
        seen["body"] = json.loads(request.content)
        return _chat_response(json.dumps(candidates))

    _install_provider(monkeypatch, handler)
    client = TestClient(main.app)
    res = client.post("/api/analyse", json={"text": SAMPLE_TEXT, "mode": "hybrid"})
    assert res.status_code == 200
    data = res.json()

    assert data["mode_used"] == "hybrid"
    assert data["ai_fallback_used"] is False
    assert seen["auth"] == "Bearer test-key"
    assert "<UNTRUSTED_CLIENT_MESSAGE>" in seen["body"]["messages"][1]["content"]

    budget = next(d for d in data["decisions"] if d["category"] == "budget")
    assert budget["status"] == "Missing"  # fabricated $5,000 never entered the brief
    assert data["rejected_proposals_count"] >= 1
    assert not any("loyalty" in i["label"].lower() for i in data["brief"]["confirmed_deliverables"])


@pytest.mark.parametrize(
    "handler",
    [
        lambda req: httpx.Response(500, json={"error": "boom"}),
        lambda req: _chat_response("this is not json"),
        lambda req: _chat_response("[1, 2, 3]"),
        lambda req: httpx.Response(200, json={"unexpected": True}),
    ],
)
def test_hybrid_falls_back_to_rules_only_on_provider_failure(monkeypatch, handler):
    _install_provider(monkeypatch, handler)
    client = TestClient(main.app)
    res = client.post("/api/analyse", json={"text": SAMPLE_TEXT, "mode": "hybrid"})
    assert res.status_code == 200
    data = res.json()
    assert data["mode_used"] == "rules_only"
    assert data["ai_fallback_used"] is True
    assert "Rules-Only" in data["ai_notice"]
    assert "test-key" not in data["ai_notice"]


def test_hybrid_without_key_uses_rules_only(monkeypatch):
    monkeypatch.delenv("LLM_API_KEY", raising=False)
    client = TestClient(main.app)
    data = client.post("/api/analyse", json={"text": SAMPLE_TEXT, "mode": "hybrid"}).json()
    assert data["mode_used"] == "rules_only"
    assert data["ai_fallback_used"] is True
