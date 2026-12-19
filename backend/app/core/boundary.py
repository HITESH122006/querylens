"""Local HTTP guard. Buffer only bounded JSON requests, never query results."""

import asyncio
import json
import logging
from contextlib import suppress
from threading import BoundedSemaphore
from time import monotonic

from starlette.datastructures import Headers
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from ..db.session import Cancellation
from .config import REQUEST_BYTES, RESPONSE_BYTES, Settings
from .errors import error

log = logging.getLogger("querylens")


class Boundary:
    def __init__(self, app: ASGIApp, settings: Settings):
        self.app = app
        self.origins = settings.origins
        self.slots = BoundedSemaphore(settings.concurrency)

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        headers = Headers(scope=scope)
        if headers.getlist("host") not in (
            [h] for h in ("localhost", "127.0.0.1", "localhost:8000", "127.0.0.1:8000")
        ):
            await error(400, "invalid_host", "Local hosts only.")(scope, receive, send)
            return
        origins = headers.getlist("origin")
        if origins and (len(origins) != 1 or origins[0] not in self.origins):
            await error(403, "invalid_origin", "Local origins only.")(
                scope, receive, send
            )
            return
        if scope["method"] == "OPTIONS":
            await self.app(scope, receive, send)
            return
        bounded = scope["path"] not in {
            "/api/v1/health",
            "/api/v1/capabilities",
            "/openapi.json",
        }
        if bounded and not self.slots.acquire(blocking=False):
            await error(429, "busy", "Analysis capacity reached. Try again.")(
                scope, receive, send
            )
            return
        start = monotonic()
        status = 500
        started = False

        async def respond(message: Message) -> None:
            nonlocal status, started
            if message["type"] == "http.response.start":
                status = message["status"]
                if (
                    int(Headers(scope=message).get("content-length", "0"))
                    > RESPONSE_BYTES
                ):
                    raise OverflowError
                message["headers"].append((b"cache-control", b"no-store"))
                started = True
            await send(message)

        try:
            await self.dispatch(scope, headers, receive, respond)
        except TimeoutError:
            if not started:
                await error(408, "request_timeout", "Request timed out.")(
                    scope, receive, respond
                )
        except OverflowError:
            if not started:
                await error(
                    413, "too_large", "Request or response exceeds the size limit."
                )(scope, receive, respond)
        except Exception as exc:  # noqa: BLE001 - redact unexpected failures at HTTP boundary
            log.error(json.dumps({"event": "failure", "kind": type(exc).__name__}))
            if not started:
                await error(500, "internal_error", "Analysis service error.")(
                    scope, receive, respond
                )
        finally:
            if bounded:
                self.slots.release()
            log.info(
                json.dumps(
                    {
                        "event": "request",
                        "route": getattr(scope.get("route"), "path", "unknown"),
                        "status": status,
                        "duration_ms": round((monotonic() - start) * 1000, 2),
                    }
                )
            )

    async def dispatch(
        self, scope: Scope, headers: Headers, receive: Receive, send: Send
    ) -> None:
        if (
            scope["method"] == "POST"
            and headers.get("content-type", "").split(";")[0].strip().lower()
            != "application/json"
        ):
            await error(415, "content_type", "Send application/json.")(
                scope, receive, send
            )
            return
        body = bytearray()
        async with asyncio.timeout(5):
            while True:
                part = await receive()
                if part["type"] == "http.disconnect":
                    return
                if len(body) + len(part["body"]) > REQUEST_BYTES:
                    raise OverflowError
                body.extend(part["body"])
                if not part.get("more_body"):
                    break
        token = Cancellation()
        scope.setdefault("state", {})["cancellation"] = token
        consumed = False

        async def replay() -> Message:
            nonlocal consumed
            if not consumed:
                consumed = True
                return {"type": "http.request", "body": bytes(body)}
            return await receive()

        async def watch() -> None:
            if (await receive())["type"] == "http.disconnect":
                await asyncio.to_thread(token.cancel)

        watcher = asyncio.create_task(watch())
        try:
            await self.app(scope, replay, send)
        finally:
            watcher.cancel()
            with suppress(asyncio.CancelledError):
                await watcher
