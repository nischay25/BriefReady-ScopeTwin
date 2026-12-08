from typing import Annotated, Literal

from pydantic import Field, StringConstraints

from .schemas import Contract, Evidence

Label = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=180)]
Detail = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]
PreviewKind = Literal[
    "form", "navigation", "product_list", "cart", "calendar", "time_slots", "checkout",
    "dashboard", "approval", "confirmation", "workflow",
]


class PreviewComponent(Contract):
    kind: PreviewKind
    title: Label
    items: list[Label] = Field(min_length=1, max_length=8)


class TechnicalComponent(Contract):
    name: Label
    responsibility: Detail
    category: Literal[
        "frontend", "backend", "storage", "integration", "responsibility", "deliverable", "testing",
    ] | None = None


class TwinOption(Contract):
    id: Label | None = None
    title: Label
    workflow: list[Label] = Field(min_length=2, max_length=6)
    hypothetical_features: list[Label] = Field(min_length=1, max_length=6)
    hypothetical_deliverables: list[Label] = Field(min_length=1, max_length=6)
    technical_components: list[TechnicalComponent] = Field(min_length=1, max_length=8)
    preview: list[PreviewComponent] = Field(min_length=1, max_length=6)


class Comparison(Contract):
    requirement_id: Label
    decision_id: Label
    evidence_requirement_id: Label
    evidence: Evidence
    uncertainty: Detail
    functional_difference: Detail
    question: Detail
    options: list[TwinOption] = Field(min_length=2, max_length=2)


class ScopeTwinResult(Contract):
    status: Literal["ready", "no_meaningful_ambiguity", "insufficient_information"]
    comparison: Comparison | None
