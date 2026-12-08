import asyncio
import json
from typing import Protocol, TypeVar

import httpx
from google import genai
from google.genai import errors, types
from pydantic import BaseModel, ValidationError

from .settings import setting

Result = TypeVar("Result", bound=BaseModel)


def generation_schema(schema: type[BaseModel]) -> dict:
    # Nested bounds can exceed Gemini's decoding state budget. Keep them as
    # guidance and enforce the original contract on every returned response.
    def simplify(node: dict) -> None:
        limits = []
        for key in ("minItems", "maxItems", "minLength", "maxLength", "minimum", "maximum"):
            if key in node:
                limits.append(f"{key}={node.pop(key)}")
        if limits:
            node["description"] = " ".join([node.get("description", ""), *limits]).strip()
        for group in ("properties", "$defs"):
            for child in node.get(group, {}).values():
                simplify(child)
        for child in node.get("anyOf", []):
            simplify(child)
        if "items" in node:
            simplify(node["items"])

    result = schema.model_json_schema()
    simplify(result)
    return result


class AnalysisError(Exception):
    def __init__(self, status: int, code: str, message: str):
        super().__init__(message)
        self.status = status
        self.code = code


def invalid_model_output() -> AnalysisError:
    return AnalysisError(502, "invalid_model_output", "Gemini returned an invalid analysis.")


class StructuredModel(Protocol):
    async def generate(self, instruction: str, payload: dict, schema: type[Result]) -> Result: ...


class GeminiModel:
    def __init__(self, api_key: str, model: str):
        self.api_key = api_key
        self.model = model

    async def generate(self, instruction: str, payload: dict, schema: type[Result]) -> Result:
        options = types.HttpOptions(
            timeout=18_000,
            retry_options=types.HttpRetryOptions(
                attempts=2,
                initial_delay=0.5,
                http_status_codes=[500, 502, 503, 504],
            ),
        )
        try:
            async with asyncio.timeout(26):
                with genai.Client(api_key=self.api_key, vertexai=False, http_options=options) as client:
                    async with client.aio as api:
                        response = await api.models.generate_content(
                            model=self.model,
                            contents=json.dumps(payload),
                            config=types.GenerateContentConfig(
                                system_instruction=instruction,
                                response_mime_type="application/json",
                                response_json_schema=generation_schema(schema),
                                max_output_tokens=8192,
                                thinking_config=(
                                    types.ThinkingConfig(thinking_level=types.ThinkingLevel.LOW)
                                    if self.model == "gemini-3.5-flash" else None
                                ),
                            ),
                        )
                # An actual schema-constrained generation verifies support for this model
                # and these schemas. Model metadata alone does not verify either.
                if not response.candidates or response.candidates[0].finish_reason != types.FinishReason.STOP:
                    raise invalid_model_output()
                return schema.model_validate_json(response.text or "")
        except (TimeoutError, httpx.TimeoutException):
            raise AnalysisError(504, "model_timeout", "Gemini did not respond in time.") from None
        except ValidationError:
            raise invalid_model_output() from None
        except errors.APIError as exc:
            if exc.code in (408, 504) or exc.status == "DEADLINE_EXCEEDED":
                raise AnalysisError(504, "model_timeout", "Gemini did not respond in time.") from None
            if exc.code == 429:
                raise AnalysisError(429, "model_quota", "Gemini rate limit or quota exceeded.") from None
            message = (exc.message or "").lower()
            if exc.code in (401, 403) or exc.status == "UNAUTHENTICATED" or "api key not valid" in message:
                raise AnalysisError(503, "model_credentials", "Gemini credentials were rejected.") from None
            if exc.status == "FAILED_PRECONDITION" and "location is not supported" in message:
                raise AnalysisError(
                    503, "model_region_unavailable",
                    "Gemini is unavailable from the backend hosting region.",
                ) from None
            if exc.code in (400, 404):
                raise AnalysisError(
                    502, "model_request_rejected",
                    "Gemini rejected the request. Check the configured model and structured output support.",
                ) from None
            raise AnalysisError(502, "model_unavailable", "Gemini is unavailable.") from None
        except httpx.TransportError:
            raise AnalysisError(502, "model_connection_failed", "The server could not connect to Gemini.") from None


def get_model() -> StructuredModel:
    key = setting("GEMINI_API_KEY")
    model = setting("GEMINI_MODEL")
    if not key or not model:
        raise AnalysisError(503, "model_not_configured", "Gemini API key and model must be configured.")
    return GeminiModel(api_key=key, model=model)
