from typing import Literal

from fastapi import FastAPI, Request
from fastapi.exception_handlers import request_validation_exception_handler
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from .analyze_api import router
from .api_limits import ModelRequestLimits
from .gemini import AnalysisError
from .settings import positive_setting

app = FastAPI(title="BriefReady + ScopeTwin")
app.add_middleware(
    ModelRequestLimits,
    max_bytes=positive_setting("BRIEFREADY_MAX_BODY_BYTES", 524288),
    requests_per_minute=positive_setting("BRIEFREADY_REQUESTS_PER_MINUTE", 60),
    concurrent=positive_setting("BRIEFREADY_MAX_CONCURRENT", 4),
)
app.include_router(router)


@app.exception_handler(AnalysisError)
async def analysis_error(_request: Request, exc: AnalysisError) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status,
        content={"detail": {"code": exc.code, "message": str(exc)}},
    )


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError) -> JSONResponse:
    if request.url.path.rstrip("/") not in ("/api/analyze", "/api/scope-twin", "/api/translate"):
        return await request_validation_exception_handler(request, exc)
    return JSONResponse(
        status_code=422,
        content={"detail": {
            "code": "invalid_request",
            "message": (
                "Send a nonblank original_request string of at most 12,000 characters and valid analysis data."
                if request.url.path.rstrip("/") == "/api/scope-twin"
                else "Send nonblank text of at most 12,000 characters and a valid target_language."
                if request.url.path.rstrip("/") == "/api/translate"
                else "Send a nonblank original_request string of at most 12,000 characters."
            ),
        }},
    )


class HealthResponse(BaseModel):
    status: Literal["ok"] = "ok"


@app.get("/api/health")
def health() -> HealthResponse:
    return HealthResponse()
