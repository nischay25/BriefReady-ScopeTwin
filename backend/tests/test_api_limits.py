import asyncio

import httpx
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient

from app.api_limits import ModelRequestLimits


def app_with_limits(**overrides):
    app = FastAPI()
    limits = {"max_bytes": 80, "requests_per_minute": 60, "concurrent": 4, **overrides}
    app.add_middleware(ModelRequestLimits, **limits)

    @app.post("/api/analyze")
    @app.post("/api/scope-twin")
    async def analyze(request: Request):
        return {"length": len(await request.body())}

    @app.get("/api/health")
    async def health():
        return {"status": "ok"}

    return app


def test_oversized_requests_rejected_before_route_with_and_without_content_length():
    with TestClient(app_with_limits()) as client:
        for content in (b"private" * 20, iter([b"private" * 8, b"private" * 8])):
            response = client.post("/api/analyze", content=content)
            assert response.status_code == 413
            assert response.json()["detail"]["code"] == "request_too_large"
            assert "private" not in response.text
        assert client.post("/api/analyze", content=b"small").json() == {"length": 5}


def test_rate_limit_shares_budget_between_routes_and_leaves_health_available():
    with TestClient(app_with_limits(requests_per_minute=1)) as client:
        assert client.post("/api/analyze", content=b"{}").status_code == 200
        limited = client.post("/api/scope-twin", content=b"{}")
        assert limited.status_code == 429
        assert limited.json()["detail"]["code"] == "request_rate_limited"
        assert int(limited.headers["Retry-After"]) > 0
        assert client.get("/api/health").status_code == 200


def test_concurrency_rejection_and_capacity_release():
    async def exercise():
        app = app_with_limits(concurrent=1)
        started, release = asyncio.Event(), asyncio.Event()

        async def slow_upload():
            started.set()
            await release.wait()
            yield b"{}"

        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
            first = asyncio.create_task(client.post("/api/analyze", content=slow_upload()))
            try:
                await asyncio.wait_for(started.wait(), 2)
                blocked = await client.post("/api/scope-twin", content=b"{}")
                assert blocked.status_code == 503
                assert blocked.json()["detail"]["code"] == "request_busy"
                assert int(blocked.headers["Retry-After"]) > 0
                assert (await client.get("/api/health")).status_code == 200
            finally:
                release.set()
                assert (await asyncio.wait_for(first, 2)).status_code == 200
            assert (await client.post("/api/scope-twin", content=b"{}")).status_code == 200

    asyncio.run(exercise())
