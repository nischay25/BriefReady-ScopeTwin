import hmac
from typing import Annotated

from fastapi import APIRouter
from pydantic import Field, field_validator

from .analysis import analyze
from .gemini import AnalysisError, get_model
from .handoff import sign_analysis
from .languages import NAMES, LanguagePreference, OutputLanguage, resolve_language
from .requirement_graph import MAX_RELATIONSHIPS
from .scope_schemas import ScopeTwinResult
from .scope_twin import simulate
from .schemas import Brief, Contract, Decision, Requirement

router = APIRouter()


class AnalyzeRequest(Contract):
    original_request: Annotated[str, Field(strict=True, min_length=1, max_length=12_000)]
    output_language: LanguagePreference = "en"

    @field_validator("original_request")
    @classmethod
    def validate_request(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("A nonblank client request is required.")
        value.encode("utf-8")
        return value


@router.post(
    "/api/analyze",
    responses={
        422: {"description": "Invalid request"},
        429: {"description": "Gemini quota or rate limit"},
        502: {"description": "Gemini request, response or availability failure"},
        503: {"description": "Gemini configuration or credential error"},
        504: {"description": "Gemini timeout"},
    },
)
async def analyze_request(body: AnalyzeRequest) -> Brief:
    # Resolve provider settings after input validation, so invalid requests always get 422.
    language = resolve_language(body.output_language, body.original_request)
    brief = await analyze(body.original_request, get_model(), language)
    brief.analysis_token = sign_analysis(brief.original_request, brief.requirements, brief.decisions, language)
    return brief


class TranslateRequest(Contract):
    text: Annotated[str, Field(strict=True, min_length=1, max_length=12_000)]
    target_language: OutputLanguage

    @field_validator("text")
    @classmethod
    def validate_text(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Text to translate is required.")
        value.encode("utf-8")
        return value


class TranslatedText(Contract):
    text: str


@router.post(
    "/api/translate",
    responses={
        422: {"description": "Invalid request"},
        429: {"description": "Gemini quota or rate limit"},
        502: {"description": "Gemini request, response or availability failure"},
        503: {"description": "Gemini configuration or credential error"},
        504: {"description": "Gemini timeout"},
    },
)
async def translate_request(body: TranslateRequest) -> TranslatedText:
    instructions = (
        f"Translate the supplied client request into {NAMES[body.target_language]}. "
        "Keep every fact, name, number, date, instruction and line break. Do not add, "
        "remove, explain, answer or summarise anything. Keep the tone. Return only the "
        "translated text in the text field. If the text is already in the target "
        "language, return it unchanged."
    )
    result = await get_model().generate(instructions, {"text": body.text}, TranslatedText)
    if not result.text.strip():
        raise AnalysisError(502, "invalid_model_output", "Gemini returned an empty translation.")
    return result


class ScopeTwinRequest(AnalyzeRequest):
    output_language: OutputLanguage = "en"
    requirements: list[Requirement] = Field(max_length=40)
    decisions: list[Decision] = Field(max_length=40 + MAX_RELATIONSHIPS)
    analysis_token: str | None = Field(default=None, max_length=64)
    excluded_decision_ids: list[str] = Field(default_factory=list, max_length=40 + MAX_RELATIONSHIPS)
    preferred_decision_id: str | None = Field(default=None, max_length=100)


@router.post("/api/scope-twin")
async def scope_twin_request(body: ScopeTwinRequest) -> ScopeTwinResult:
    token = body.analysis_token
    if (not token or not token.isascii() or not hmac.compare_digest(
        token, sign_analysis(body.original_request, body.requirements, body.decisions, body.output_language)
    )):
        raise AnalysisError(409, "analysis_unverified", "Run analysis again before comparing workflows.")
    known = {item.id for item in body.decisions}
    excluded = set(body.excluded_decision_ids)
    preferred = body.preferred_decision_id
    if excluded - known or (preferred is not None and (preferred not in known or preferred in excluded)):
        raise AnalysisError(422, "invalid_request", "Follow-up decisions must reference the signed analysis.")
    return await simulate(
        body.original_request, body.requirements, body.decisions, get_model,
        excluded_decision_ids=excluded, preferred_decision_id=preferred,
        output_language=body.output_language,
    )
