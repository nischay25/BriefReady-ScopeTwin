import json
import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import analyze_api
from app.handoff import sign_analysis
from app.main import app
from app.scope_schemas import ScopeTwinResult
from app.scope_twin import PairReview
from app.schemas import Decision, Requirement
from app.settings import setting

client = TestClient(app)


def signed(body):
    return {**body, "analysis_token": sign_analysis(
        body["original_request"],
        [Requirement.model_validate(item) for item in body["requirements"]],
        [Decision.model_validate(item) for item in body["decisions"]],
    )}


def post_review(body):
    return client.post("/api/scope-twin", json=signed(body))


def review_input(source, quote, status="Unclear"):
    requirement = {
        "id": "req-1", "description": "Review the product workflow", "status": status,
        "evidence": [{"quote": quote}] if quote else [],
    }
    return {
        "original_request": source,
        "requirements": [requirement],
        "decisions": [] if status == "Confirmed" else [{
            "id": "dec-1", "requirement_ids": ["req-1"], "description": "Clarify the workflow",
            "weight": 1, "resolution": "To be confirmed.",
        }],
    }


def option(title, action, kind):
    return {
        "title": title, "workflow": ["Open the service", action],
        "hypothetical_features": [action], "hypothetical_deliverables": [title],
        "technical_components": [{"name": title, "responsibility": action}],
        "preview": [{"kind": kind, "title": title, "items": [action]}],
    }


def ready(quote, a, b):
    return {
        "status": "ready",
        "comparison": {
            "requirement_id": "req-1", "decision_id": "dec-1", "evidence_requirement_id": "req-1",
            "evidence": {"quote": quote}, "uncertainty": "The request leaves the next action open.",
            "functional_difference": f"{a['workflow'][1]} versus {b['workflow'][1]}",
            "question": f"Should the user {a['workflow'][1]} or {b['workflow'][1]}?",
            "options": [a, b],
        },
    }


class FakeModel:
    def __init__(self, result, incompatible=False, cosmetic=False):
        self.result = result
        self.incompatible = incompatible
        self.cosmetic = cosmetic
        self.calls = []

    async def generate(self, instruction, payload, schema):
        self.calls.append((instruction, payload, schema))
        if schema is ScopeTwinResult:
            return schema.model_validate(self.result)
        assert schema is PairReview
        return PairReview(
            option_a_compatible=True, option_b_compatible=not self.incompatible,
            consequential_difference=not self.cosmetic, grounded_question=True,
        )


def test_follow_up_preserves_signed_context_and_limits_model_to_requested_decision(monkeypatch):
    quote_a, quote_b = "Offer booking.", "Send booking reminders."
    body = review_input(f"{quote_a} {quote_b}", quote_a)
    body["requirements"].append({
        **body["requirements"][0], "id": "req-2", "evidence": [{"quote": quote_b}],
    })
    body["decisions"].append({**body["decisions"][0], "id": "dec-2", "requirement_ids": ["req-2"]})
    pair = ready(quote_b, option("Email", "send an email", "workflow"), option("SMS", "send a text", "confirmation"))
    pair["comparison"].update(requirement_id="req-2", decision_id="dec-2", evidence_requirement_id="req-2")
    class WrongEvidenceThenCorrected(FakeModel):
        async def generate(self, instruction, payload, schema):
            result = await super().generate(instruction, payload, schema)
            if len(self.calls) == 1:
                assert result.comparison is not None
                result.comparison.evidence_requirement_id = "req-1"
                result.comparison.evidence.quote = quote_a
            return result

    model = WrongEvidenceThenCorrected(pair)
    monkeypatch.setattr(analyze_api, "get_model", lambda: model)
    adaptive = TestClient(app, client=("adaptive-scope-tests", 50000))
    request = signed(body)
    response = adaptive.post("/api/scope-twin", json={
        **request, "excluded_decision_ids": ["dec-1"], "preferred_decision_id": "dec-2",
    })
    assert response.status_code == 200
    assert response.json()["comparison"]["decision_id"] == "dec-2"
    assert [schema for _, _, schema in model.calls] == [ScopeTwinResult, ScopeTwinResult, PairReview]
    for _, payload, _ in model.calls:
        assert payload["eligible_links"] == [{
            "decision_id": "dec-2", "requirement_id": "req-2",
            "evidence_options": [{"evidence_requirement_id": "req-2", "evidence": {"quote": quote_b}}],
        }]
        assert len(payload["requirements"]) == 2
    verified_pair = model.calls[-1][1]["comparison"]
    assert verified_pair["evidence_requirement_id"] == "req-2"
    assert verified_pair["evidence"]["quote"] == quote_b
    model.calls.clear()
    assert adaptive.post("/api/scope-twin", json={**request, "excluded_decision_ids": ["unknown"]}).status_code == 422
    assert adaptive.post("/api/scope-twin", json={
        **request, "excluded_decision_ids": ["dec-1", "dec-2"], "preferred_decision_id": "dec-2",
    }).status_code == 422
    assert adaptive.post("/api/scope-twin", json={
        **request, "analysis_token": "x", "excluded_decision_ids": ["dec-1"],
    }).status_code == 409
    assert adaptive.post("/api/scope-twin", json={
        **request, "excluded_decision_ids": ["dec-1", "dec-2"],
    }).json()["comparison"] is None
    assert not model.calls


@pytest.mark.parametrize("quote,first,second", [
    ("Offer online ordering.", ("Order and pay", "pay before submission", "checkout"),
     ("Order and collect", "place an unpaid pickup order", "cart")),
    ("Let customers book bakery pickups.", ("Choose a day", "submit a preferred pickup date", "calendar"),
     ("Reserve a slot", "reserve an available pickup slot", "time_slots")),
    ("Include checkout for the online store.", ("Guest checkout", "check out as a guest", "form"),
     ("Staff-assisted checkout", "ask staff to process a submitted cart", "product_list")),
    ("Give students access.", ("Read school notices", "view public announcements", "navigation"),
     ("Student workspace", "open an individual dashboard", "dashboard")),
    ("Let patients arrange appointments.", ("Instant booking", "receive an immediate confirmation", "confirmation"),
     ("Approval queue", "submit a request for staff approval", "approval")),
])
def test_domain_specific_hypotheticals(monkeypatch, quote, first, second):
    body = review_input(quote, quote)
    model = FakeModel(ready(quote, option(*first), option(*second)))
    monkeypatch.setattr(analyze_api, "get_model", lambda: model)
    response = post_review(body)
    assert response.status_code == 200
    result = response.json()
    assert result["status"] == "ready"
    pair = result["comparison"]
    assert pair["evidence"]["quote"] == quote
    assert pair["decision_id"] == body["decisions"][0]["id"]
    assert pair["requirement_id"] in body["decisions"][0]["requirement_ids"]
    assert [item["preview"][0]["kind"] for item in pair["options"]] == [first[2], second[2]]
    assert pair["options"][0]["workflow"] != pair["options"][1]["workflow"]
    assert "requirements" not in result and "deliverables" not in result
    assert model.calls[0][1]["original_request"] == quote
    assert [item["id"] for item in pair["options"]] == [
        item["id"] for item in post_review(body).json()["comparison"]["options"]
    ]
    assert pair["options"][0]["id"] != pair["options"][1]["id"]
    assert model.calls[1][1]["comparison"]["decision_id"] == pair["decision_id"]


def test_fully_specified_request_skips_model(monkeypatch):
    quote = "Download a static PDF menu. The site has no ordering or login."
    monkeypatch.setattr(analyze_api, "get_model", lambda: pytest.fail("unnecessary model call"))
    result = post_review(review_input(quote, quote, "Confirmed"))
    assert result.json() == {"status": "no_meaningful_ambiguity", "comparison": None}


def test_vague_request_can_abstain(monkeypatch):
    source = "Make the site better."
    model = FakeModel({"status": "insufficient_information", "comparison": None})
    monkeypatch.setattr(analyze_api, "get_model", lambda: model)
    result = post_review(review_input(source, source))
    assert result.json() == model.result
    assert len(model.calls) == 1


def test_negative_constraint_rejects_entire_pair(monkeypatch):
    quote = "Offer online ordering."
    constraint = "Do not take online payments."
    body = review_input(f"{quote} {constraint}", quote)
    body["requirements"].append({
        "id": "req-2", "description": constraint, "status": "Confirmed",
        "evidence": [{"quote": constraint}],
    })
    model = FakeModel(ready(quote, option("Cash", "pay at pickup", "workflow"),
                            option("Card", "pay online", "checkout")), incompatible=True)
    monkeypatch.setattr(analyze_api, "get_model", lambda: model)
    response = post_review(body)
    assert response.json() == {"status": "insufficient_information", "comparison": None}
    assert constraint in model.calls[1][1]["original_request"]
    assert model.calls[1][1]["requirements"][1]["description"] == constraint


@pytest.mark.parametrize("invalid", ["quote", "decision", "requirement", "cosmetic", "duplicate"])
def test_rejects_invalid_links_and_nonfunctional_differences(monkeypatch, invalid):
    quote = "Offer online ordering."
    result = ready(quote, option("Cash", "pay at pickup", "workflow"), option("Card", "pay online", "checkout"))
    pair = result["comparison"]
    if invalid == "quote":
        pair["evidence"]["quote"] = "online ordering"  # Substring, but not the locked evidence.
    elif invalid == "decision":
        pair["decision_id"] = "fake-decision"
    elif invalid == "requirement":
        pair["requirement_id"] = "fake-requirement"
    elif invalid == "duplicate":
        pair["options"][1]["workflow"] = pair["options"][0]["workflow"]
    model = FakeModel(result, cosmetic=invalid == "cosmetic")
    monkeypatch.setattr(analyze_api, "get_model", lambda: model)
    response = post_review(review_input(quote, quote))
    if invalid in ("cosmetic", "duplicate"):
        assert response.json() == {"status": "no_meaningful_ambiguity", "comparison": None}
    else:
        assert response.status_code == 502
        assert response.json()["detail"]["code"] == "invalid_model_output"


def test_missing_checkout_behavior_can_anchor_to_confirmed_context(monkeypatch):
    quote = "Include checkout for the online store."
    body = review_input(quote, None, "Missing")
    body["requirements"][0]["review_reason"] = "missing"
    body["requirements"].append({
        "id": "checkout", "description": quote, "status": "Confirmed", "evidence": [{"quote": quote}],
    })
    result = ready(quote, option("Guest", "check out without an account", "checkout"),
                   option("Member", "sign in before checking out", "form"))
    result["comparison"]["evidence_requirement_id"] = "checkout"
    monkeypatch.setattr(analyze_api, "get_model", lambda: FakeModel(result))
    response = post_review(body)
    assert response.json()["comparison"]["evidence_requirement_id"] == "checkout"


def test_raw_markup_is_not_an_allowed_preview_type():
    quote = "Offer online ordering."
    result = ready(quote, option("Cash", "pay at pickup", "raw_html"), option("Card", "pay online", "checkout"))
    with pytest.raises(ValueError):
        ScopeTwinResult.model_validate(result)


def test_schema_matches_export():
    path = Path(__file__).resolve().parents[2] / "docs" / "scope-twin.schema.json"
    assert json.loads(path.read_text(encoding="utf-8")) == ScopeTwinResult.model_json_schema()


@pytest.mark.parametrize("change", ["unsigned", "source", "classification", "evidence", "decision"])
def test_scope_twin_rejects_unsigned_or_modified_analysis(monkeypatch, change):
    quote = "Let customers book a pickup."
    body = signed(review_input(quote, quote))
    if change == "unsigned":
        del body["analysis_token"]
    elif change == "source":
        body["original_request"] += " Use only paper forms."
    elif change == "classification":
        body["requirements"][0]["status"] = "Confirmed"
    elif change == "evidence":
        body["requirements"][0]["evidence"][0]["quote"] = "book a pickup"
    else:
        body["decisions"][0]["requirement_ids"] = ["unrelated"]
    monkeypatch.setattr(analyze_api, "get_model", lambda: pytest.fail("unverified analysis reached Gemini"))
    response = client.post("/api/scope-twin", json=body)
    assert response.status_code == 409
    assert response.json()["detail"]["code"] == "analysis_unverified"
    assert quote not in response.text


@pytest.mark.skipif(
    os.getenv("RUN_LIVE_GEMINI") != "1" or not setting("GEMINI_API_KEY") or not setting("GEMINI_MODEL"),
    reason="Live ScopeTwin requires opt-in and configured Gemini credentials",
)
def test_live_scope_twin_with_actual_analysis():
    source = (
        "Build a community class booking site. People should be able to book a class. "
        "We have not decided whether bookings are immediately confirmed or reviewed by staff first. "
        "Do not accept online payments."
    )
    analysis = client.post("/api/analyze", json={"original_request": source})
    assert analysis.status_code == 200
    brief = analysis.json()
    result = client.post("/api/scope-twin", json={key: brief[key] for key in (
        "original_request", "requirements", "decisions", "analysis_token",
    )})
    assert result.status_code == 200
    pair = result.json()["comparison"]
    assert pair is not None
    assert pair["evidence"]["quote"] in source
