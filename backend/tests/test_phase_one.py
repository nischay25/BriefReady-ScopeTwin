import json
from pathlib import Path

from fastapi.testclient import TestClient

from app.main import app
from app.schemas import Brief, RequirementStatus


def test_health():
    response = TestClient(app).get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_shared_schema_matches_backend():
    schema_path = Path(__file__).resolve().parents[2] / "docs" / "brief.schema.json"
    assert json.loads(schema_path.read_text(encoding="utf-8")) == Brief.model_json_schema()


def test_contract_preserves_source_text():
    source = "  Add a dashboard.\r\nKeep it simple.  "
    brief = Brief(
        original_request=source,
        requirements=[{
            "id": "r1",
            "description": "Add a dashboard",
            "status": "Confirmed",
            "evidence": [{"quote": "Add a dashboard."}],
        }],
        decisions=[],
        deliverables=[],
        interpretations=[],
        questions=[],
    )
    restored = Brief.model_validate_json(brief.model_dump_json())
    assert restored.original_request == source
    assert restored.requirements[0].status is RequirementStatus.CONFIRMED
    assert restored.requirements[0].evidence[0].quote == "Add a dashboard."
