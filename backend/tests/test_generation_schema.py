import json

import pytest
from pydantic import ValidationError

from app.analysis import Extraction, Verification
from app.gemini import generation_schema
from app.scope_schemas import ScopeTwinResult


@pytest.mark.parametrize("model", [Extraction, Verification, ScopeTwinResult])
def test_provider_bounds_are_guidance_only(model):
    original = model.model_json_schema()
    compact = generation_schema(model)
    for key in ("maxItems", "minItems", "minLength", "maxLength", "minimum"):
        assert f'"{key}":' not in json.dumps(compact)
    assert compact["required"] == original["required"]
    assert model.model_json_schema() == original
    assert "maxItems=" in json.dumps(compact)


def test_server_still_rejects_excessive_model_output():
    with pytest.raises(ValidationError):
        Verification.model_validate({"assessments": [{"index": 0, "verdict": "supported"}] * 41})
