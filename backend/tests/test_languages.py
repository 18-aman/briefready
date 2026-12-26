import pytest
from fastapi.testclient import TestClient
from main import app

client = TestClient(app)


@pytest.mark.parametrize(
    "text",
    [
        "हमें पाँच पेज की वेबसाइट चाहिए। मेन्यू चाहिए। ऑनलाइन भुगतान नहीं चाहिए।",
        "Hume paanch pages ki website chahiye. Menu chahiye. Online payments nahi chahiye.",
        "We need a five-page website with a menu. No online payments.",
    ],
)
def test_equivalent_meaning_original_evidence(text):
    r = client.post("/api/analyse", json={"text": text}).json()
    rows = {d["category"]: d for d in r["decisions"]}
    assert rows["page_count"]["summary"] == "Five pages"
    assert rows["online_payments"]["status"] == "Confirmed exclusion"
    assert rows["menu_capability"]["status"] == "Confirmed"
    assert all(
        d["evidence_quote"] in text for d in rows.values() if d["status"] != "Missing"
    )
    assert all(
        "online payments" not in x["label"].lower()
        for x in r["brief"]["confirmed_deliverables"]
    )


@pytest.mark.parametrize(
    "text,category,status,fragment",
    [
        ("शायद बाद में लॉगिन जोड़ें।", "core_capabilities", "Unclear", "confirmation"),
        ("बजट ५०००० रुपये है।", "budget", "Confirmed", "50000"),
        ("20 जनवरी 2035 तक लॉन्च करें।", "launch_deadline", "Confirmed", "2035"),
        ("हमें जल्दी लॉन्च करना है।", "launch_deadline", "Unclear", "soon"),
        ("Content hum denge.", "content_text_owner", "Confirmed", "Client"),
        ("कंटेंट आप लिखेंगे।", "content_text_owner", "Confirmed", "Developer"),
        (
            "No blog, add a contact form.",
            "core_capabilities",
            "Confirmed",
            "Contact form",
        ),
        (
            "हमें तीन पेज चाहिए। अभी पांच पेज चाहिए।",
            "page_count",
            "Unclear",
            "conflicting",
        ),
    ],
)
def test_decision(text, category, status, fragment):
    res = client.post("/api/analyse", json={"text": text}).json()
    d = next(d for d in res["decisions"] if d["category"] == category)
    assert d["status"] == status and fragment in d["summary"]
    assert d["evidence_quote"] in text


def test_changes_across_three_languages():
    msg = "We need a 5 page website. No online payments."
    rows = client.post("/api/analyse", json={"text": msg}).json()["decisions"]
    for reply in [
        "तीन पेज चाहिए।",
        "Ab saat pages karo. Admin dashboard bhi add karo.",
    ]:
        res = client.post(
            "/api/reconcile",
            json={
                "original_text": msg,
                "previous_decisions": rows,
                "reply_text": reply,
            },
        ).json()
        rows = res["decisions"]
        page = next(d for d in rows if d["category"] == "page_count")
        assert page["evidence_quote"] in reply
    assert page["summary"] == "Seven pages" and len(page["history"]) == 2
    assert any(d["title"] == "Dashboard" for d in rows)


@pytest.mark.parametrize(
    "request_text,expected",
    [
        ("We need a five page website.", "Seven pages"),
        ("We need a website.", "Confirm the new page total"),
    ],
)
def test_relative_page_request(request_text, expected):
    rows = client.post("/api/analyse", json={"text": request_text}).json()["decisions"]
    reply = "Add two more pages."
    res = client.post(
        "/api/reconcile",
        json={
            "original_text": request_text,
            "previous_decisions": rows,
            "reply_text": reply,
        },
    ).json()
    item = next(x for x in res["decisions"] if x["category"] == "page_count")
    assert item["summary"] == expected
    assert item["evidence_quote"] == reply
    assert item["status"] == ("Confirmed" if expected == "Seven pages" else "Unclear")
