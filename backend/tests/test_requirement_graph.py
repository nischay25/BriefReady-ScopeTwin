import pytest
from fastapi.testclient import TestClient

from app import analyze_api
from app.analysis import Extraction, Verification
from app.main import app

QUOTES = (
    "Deliver the staff report after login is available.",
    "Use employee login.",
    "Never allow employee login.",
    "Export the report after management signs off.",
)
SOURCE = "\n".join(QUOTES)
CANDIDATES = [
    {"kind": "deliverable", "description": "Staff report", "quotes": [QUOTES[0]], "status": "Confirmed"},
    {"kind": "deliverable", "description": "Employee login", "quotes": [QUOTES[1]], "status": "Confirmed"},
    {"kind": "constraint", "description": "No employee login", "quotes": [QUOTES[2]], "status": "Confirmed"},
    {"kind": "deliverable", "description": "Report export", "quotes": [QUOTES[3]], "status": "Confirmed"},
    {"kind": "responsibility", "description": "Who signs off", "quotes": [], "status": "Missing"},
]


def edge(kind, source, target, left, right=None):
    return {
        "type": kind, "source_index": source, "target_index": target,
        "source_quote": left, "target_quote": right,
    }


def analyze(monkeypatch, relationships, unsupported_index=None):
    calls = []

    class Model:
        async def generate(self, instruction, payload, schema):
            calls.append(schema)
            if schema is Extraction:
                return schema(requirements=CANDIDATES)
            assert schema is Verification
            return schema.model_validate({
                "assessments": [
                    {"index": index, "verdict": "unsupported" if index == unsupported_index
                     else "supported" if index < 4 else "missing"}
                    for index in range(5)
                ],
                "relationships": relationships,
            })

    monkeypatch.setattr(analyze_api, "get_model", Model)
    # Keep this suite's requests out of the shared budget used by legacy API tests.
    response = TestClient(app, client=("graph-tests", 50000)).post("/api/analyze", json={"original_request": SOURCE})
    assert response.status_code == 200
    assert calls == [Extraction, Verification]
    return response.json()


def test_relationships_keep_evidence_and_open_conflict_and_missing_prerequisite(monkeypatch):
    contradiction = edge("contradicts", 1, 2, QUOTES[1], QUOTES[2])
    relationships = [
        edge("requires", 0, 1, QUOTES[0], QUOTES[1]),
        contradiction,
        edge("contradicts", 2, 1, QUOTES[2], QUOTES[1]),
        edge("potential_conflict", 2, 1, QUOTES[2], QUOTES[1]),
        edge("missing_prerequisite", 3, 4, QUOTES[3]),
    ]
    brief = analyze(monkeypatch, relationships)
    assert brief == analyze(monkeypatch, list(reversed(relationships)))
    assert brief["original_request"] == SOURCE
    links = {link["type"]: link for link in brief["relationships"]}
    assert len(brief["relationships"]) == len(links) == 3
    conflict = links["contradicts"]
    assert conflict["certainty"] == "supported"
    assert {conflict[key]["quote"] for key in ("source_evidence", "target_evidence")} == set(QUOTES[1:3])
    requirements = {req["description"]: req for req in brief["requirements"]}
    assert requirements["Employee login"]["status"] == "Unclear"
    assert requirements["No employee login"]["status"] == "Unclear"
    assert {d["description"] for d in brief["deliverables"]} == {"Staff report", "Report export"}
    gap = links["missing_prerequisite"]
    assert gap["target_evidence"] is None
    assert requirements["Who signs off"]["status"] == "Missing"
    assert requirements["Who signs off"]["evidence"] == []
    decisions = {item["id"]: item for item in brief["decisions"]}
    for link in (conflict, gap):
        decision = decisions[link["decision_id"]]
        assert decision["resolution"] == "To be confirmed."
        assert any(decision["id"] in item["decision_ids"] for item in brief["questions"])


def test_potential_conflict_opens_decision_without_reclassifying(monkeypatch):
    brief = analyze(monkeypatch, [edge("potential_conflict", 1, 2, QUOTES[1], QUOTES[2])])
    link, = brief["relationships"]
    assert link["certainty"] == "potential"
    assert link["decision_id"]
    assert any(item["description"] == "Employee login" for item in brief["deliverables"])
    assert any(item["description"] == "Employee login" and item["status"] == "Confirmed"
               for item in brief["requirements"])


@pytest.mark.parametrize("invalid", [
    edge("requires", 0, 99, QUOTES[0], QUOTES[1]),
    edge("requires", 0, 6, QUOTES[0], QUOTES[1]),
    edge("requires", 0, 0, QUOTES[0], QUOTES[0]),
    edge("inferred", 0, 1, QUOTES[0], QUOTES[1]),
    edge("requires", 0, 1, "Fabricated quote", QUOTES[1]),
    edge("requires", 0, 1, QUOTES[0], QUOTES[2]),
    edge("missing_prerequisite", 0, 1, QUOTES[0]),
    edge("missing_prerequisite", 3, 4, QUOTES[3], QUOTES[1]),
])
def test_invalid_relationship_does_not_discard_base_analysis_or_valid_neighbor(monkeypatch, invalid):
    brief = analyze(monkeypatch, [invalid, edge("requires", 0, 1, QUOTES[0], QUOTES[1])])
    assert len(brief["relationships"]) == 1
    assert len(brief["requirements"]) == 5
    assert len(brief["deliverables"]) == 3


def test_exact_source_quote_from_unsupported_requirement_cannot_back_a_link(monkeypatch):
    brief = analyze(monkeypatch, [edge("requires", 0, 1, QUOTES[0], QUOTES[1])], unsupported_index=0)
    assert brief["relationships"] == []
    rejected = next(req for req in brief["requirements"] if req["review_candidate"] == "Staff report")
    assert rejected["review_reason"] == "unsupported"
    assert rejected["evidence"] == []
