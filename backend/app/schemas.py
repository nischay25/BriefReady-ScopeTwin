from enum import Enum
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class Contract(BaseModel):
    model_config = ConfigDict(extra="forbid")


class RequirementStatus(str, Enum):
    CONFIRMED = "Confirmed"
    UNCLEAR = "Unclear"
    MISSING = "Missing"


class Complexity(str, Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"


class RequirementKind(str, Enum):
    DELIVERABLE = "deliverable"
    FEATURE = "feature"
    CONSTRAINT = "constraint"
    DEADLINE = "deadline"
    RESPONSIBILITY = "responsibility"


class ReviewReason(str, Enum):
    AMBIGUITY = "ambiguity"
    CONTRADICTION = "contradiction"
    INVALID_QUOTE = "invalid_quote"
    MISSING = "missing"
    UNCERTAIN = "uncertain"
    UNSUPPORTED = "unsupported"


class Evidence(Contract):
    quote: str = Field(min_length=1, description="Verbatim substring of original_request")


class Requirement(Contract):
    id: str
    description: str
    status: RequirementStatus
    evidence: list[Evidence]
    kind: RequirementKind | None = None
    review_reason: ReviewReason | None = None
    review_candidate: str | None = Field(default=None, description="Unverified candidate wording for human review")


class Decision(Contract):
    id: str
    requirement_ids: list[str]
    description: str
    weight: float = Field(gt=0, allow_inf_nan=False)
    resolution: str | None


class Deliverable(Contract):
    id: str
    description: str
    requirement_ids: list[str]
    completed: bool


class Impact(Contract):
    component: str
    change: str
    complexity: Complexity
    rationale: str


class Interpretation(Contract):
    id: str
    title: str
    summary: str
    assumed_decision_ids: list[str]
    simulation_steps: list[str]
    impacts: list[Impact]


class Question(Contract):
    source_prompt: str | None = None
    id: str
    prompt: str
    decision_ids: list[str]
    conditional_decision_ids: list[str] | None = None


class RequirementRelationship(Contract):
    type: Literal["requires", "contradicts", "missing_prerequisite"]
    certainty: Literal["supported", "potential"]
    source_requirement_id: str
    target_requirement_id: str
    source_evidence: Evidence
    target_evidence: Evidence | None = None
    decision_id: str | None = None


class Brief(Contract):
    original_request: str
    output_language: Literal["en", "hi", "te", "ta"] = "en"
    source_language: Literal["en", "hi", "te", "ta"] = "en"
    requirements: list[Requirement]
    decisions: list[Decision]
    deliverables: list[Deliverable]
    interpretations: list[Interpretation]
    questions: list[Question]
    analysis_token: str | None = None
    relationships: list[RequirementRelationship] = Field(default_factory=list, max_length=24)
