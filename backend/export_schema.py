import json
from pathlib import Path

from app.schemas import Brief
from app.scope_schemas import ScopeTwinResult


if __name__ == "__main__":
    docs = Path(__file__).resolve().parents[1] / "docs"
    for name, contract in (("brief", Brief), ("scope-twin", ScopeTwinResult)):
        (docs / f"{name}.schema.json").write_text(
            json.dumps(contract.model_json_schema(), ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
