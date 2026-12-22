import pytest
from fastapi.testclient import TestClient
from main import app
import scope_agent

client = TestClient(app)
body = {"topics": [{"category": c, "critical": i == 2} for i, c in enumerate(
    ["page_count", "launch_deadline", "booking_method", "budget"])],
    "goal": "launch", "mode": "hybrid"}


@pytest.mark.parametrize("order,expected", [
    ([3, 2, 1, 0], {"source": "ai", "indices": [2, 3, 1]}),
    ([3, 3, 2, 1], {"source": "rules", "indices": [2, 1, 0]}),
    ([False, 1, 2, 3], {"source": "rules", "indices": [2, 1, 0]}),
])
def test_guardrails(monkeypatch, order, expected):
    async def provider(plan):
        return order
    monkeypatch.setenv("LLM_API_KEY", "mock")
    monkeypatch.setattr(scope_agent, "select_order", provider)
    assert client.post("/api/plan", json=body).json() == expected


def test_rules_skip_provider(monkeypatch):
    monkeypatch.setenv("LLM_API_KEY", "mock")
    monkeypatch.setattr(scope_agent, "select_order", lambda p: pytest.fail())
    assert client.post("/api/plan", json=dict(body, mode="rules_only")).json()["source"] == "rules"
    assert client.post("/api/plan", json=dict(body, topics=[])).status_code == 422


def test_event_example():
    result = client.post("/api/analyse", json={"text": "Build a modern website quickly.",
                                               "mode": "rules_only", "project_type": "website"}).json()
    quotes = {d["evidence_quote"].lower() for d in result["decisions"] if d["status"] == "Unclear"}
    assert {"modern", "quickly"} <= quotes
