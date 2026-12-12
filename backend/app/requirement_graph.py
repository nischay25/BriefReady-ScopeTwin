from typing import Literal

from pydantic import Field

from .schemas import Contract, Evidence, Requirement, RequirementRelationship, RequirementStatus, ReviewReason

MAX_RELATIONSHIPS = 24


class RelationshipCandidate(Contract):
    type: Literal["requires", "contradicts", "potential_conflict", "missing_prerequisite"]
    source_index: int = Field(strict=True, ge=0, lt=40)
    target_index: int = Field(strict=True, ge=0, lt=40)
    source_quote: str = Field(min_length=1, max_length=12_000)
    target_quote: str | None = Field(default=None, min_length=1, max_length=12_000)


def validate_relationships(
    candidates: list[RelationshipCandidate], requirements: dict[int, Requirement],
) -> list[RequirementRelationship]:
    """Keep semantically reviewed links only when their endpoints own the cited evidence."""
    links: dict[tuple[str, str, str], RequirementRelationship] = {}
    for item in candidates:
        source = requirements.get(item.source_index)
        target = requirements.get(item.target_index)
        if source is None or target is None or source.id == target.id:
            continue
        left = Evidence(quote=item.source_quote)
        if left not in source.evidence:
            continue
        right = Evidence(quote=item.target_quote) if item.target_quote else None
        if item.type == "missing_prerequisite":
            if right is not None or target.status != RequirementStatus.MISSING or target.evidence or (
                target.review_reason != ReviewReason.MISSING or target.review_candidate is not None
            ):
                continue
        elif right is None or right not in target.evidence:
            continue

        if item.type in ("contradicts", "potential_conflict"):
            if right is None or right == left:
                continue
            if source.id > target.id:
                source, target = target, source
                left, right = right, left
            kind = "contradicts"
        else:
            kind = item.type
        certainty = "potential" if item.type == "potential_conflict" else "supported"
        key = (kind, source.id, target.id)
        candidate = RequirementRelationship(
            type=kind, certainty=certainty, source_requirement_id=source.id,
            target_requirement_id=target.id, source_evidence=left, target_evidence=right,
        )
        previous = links.get(key)
        # Stronger evidence wins. The lexical tie break also makes ordering of candidates irrelevant.
        if previous is None or evidence_order(candidate) < evidence_order(previous):
            links[key] = candidate
    return [links[key] for key in sorted(links)]


def evidence_order(link: RequirementRelationship) -> tuple[bool, str, str]:
    return (
        link.certainty == "potential", link.source_evidence.quote,
        link.target_evidence.quote if link.target_evidence else "",
    )
