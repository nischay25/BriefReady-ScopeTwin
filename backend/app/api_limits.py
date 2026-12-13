import asyncio
import math
import time
from collections import deque

from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

_MODEL_ROUTES = {"/api/analyze", "/api/scope-twin", "/api/translate"}
_WINDOW = 60
_MAX_CLIENTS = 2048
_BODY_TIMEOUT = 10


class ModelRequestLimits:
    def __init__(self, app: ASGIApp, *, max_bytes: int, requests_per_minute: int, concurrent: int):
        self.app = app
        self.max_bytes = max_bytes
        self.requests_per_minute = requests_per_minute
        self.concurrent = concurrent
        self.active = 0
        self.clients: dict[str, deque[float]] = {}

    def admit(self, peer: str) -> int | None:
        now = time.monotonic()
        cutoff = now - _WINDOW
        if peer not in self.clients and len(self.clients) >= _MAX_CLIENTS:
            self.clients = {key: times for key, times in self.clients.items() if times and times[-1] > cutoff}
            if len(self.clients) >= _MAX_CLIENTS:
                return _WINDOW
        times = self.clients.setdefault(peer, deque())
        while times and times[0] <= cutoff:
            times.popleft()
        if len(times) >= self.requests_per_minute:
            return max(1, math.ceil(_WINDOW - (now - times[0])))
        times.append(now)
        return None

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if (scope["type"] != "http" or scope["method"] != "POST"
                or scope["path"].rstrip("/") not in _MODEL_ROUTES):
            await self.app(scope, receive, send)
            return

        async def reject(status: int, code: str, message: str, retry_after: int | None = None):
            response = JSONResponse(
                {"detail": {"code": code, "message": message}}, status_code=status,
                headers={"Retry-After": str(retry_after)} if retry_after else None,
            )
            await response(scope, receive, send)

        for name, value in scope["headers"]:
            if name == b"content-length" and value.isdigit():
                # Compare significant digits first so arbitrarily large headers never require conversion.
                length = value.lstrip(b"0") or b"0"
                limit = str(self.max_bytes).encode("ascii")
                if len(length) > len(limit) or (len(length) == len(limit) and length > limit):
                    await reject(413, "request_too_large", "This request exceeds the server body limit.")
                    return

        client = scope.get("client")
        retry_after = self.admit(client[0] if client else "unknown")
        if retry_after is not None:
            await reject(429, "request_rate_limited", "Too many requests. Try again shortly.", retry_after)
            return
        if self.active >= self.concurrent:
            await reject(503, "request_busy", "Analysis capacity is busy. Try again shortly.", 2)
            return

        self.active += 1
        try:
            body = bytearray()
            try:
                async with asyncio.timeout(_BODY_TIMEOUT):
                    while True:
                        message = await receive()
                        if message["type"] == "http.disconnect":
                            return
                        chunk = message.get("body", b"")
                        if len(body) + len(chunk) > self.max_bytes:
                            await reject(413, "request_too_large", "This request exceeds the server body limit.")
                            return
                        body.extend(chunk)
                        if not message.get("more_body"):
                            break
            except TimeoutError:
                await reject(408, "request_upload_timeout", "Request upload timed out. Try again.")
                return

            delivered = False

            async def replay():
                nonlocal delivered
                if delivered:
                    return await receive()
                delivered = True
                return {"type": "http.request", "body": bytes(body), "more_body": False}

            await self.app(scope, replay, send)
        finally:
            self.active -= 1
