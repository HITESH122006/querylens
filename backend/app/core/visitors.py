"""Single-process anonymous sessions. No client-controlled identity headers."""

import secrets
from collections import deque
from dataclasses import dataclass, field
from math import ceil
from threading import Lock
from time import monotonic

from starlette.requests import Request

from .config import Settings
from .errors import Failure

COOKIE = "__Host-querylens"


@dataclass
class Quotas:
    windows: dict[str, deque[float]] = field(default_factory=dict)

    def take(self, name: str, limit: int, now: float, seconds: int = 60) -> None:
        events = self.windows.setdefault(name, deque())
        while events and events[0] <= now - seconds:
            events.popleft()
        if len(events) >= limit:
            delay = max(1, ceil(events[0] + seconds - now))
            raise Failure(
                429,
                "rate_limit",
                f"Request limit reached. Retry in {delay} seconds.",
                delay,
            )
        events.append(now)


class Visitors:
    def __init__(self, settings: Settings):
        self.settings = settings
        self.lock = Lock()
        self.total = Quotas()
        self.sessions: dict[str, tuple[float, Quotas]] = {}

    def admit(self, request: Request) -> None:
        s = self.settings
        path = request.scope["path"].rstrip("/")
        owner = request.cookies.get(COOKIE, "")
        with self.lock:
            now = monotonic()
            while self.sessions:
                key = next(iter(self.sessions))
                if self.sessions[key][0] > now:
                    break
                del self.sessions[key]
            if owner not in self.sessions:
                if request.method != "GET" or path != "/api/v1/capabilities":
                    raise Failure(
                        401,
                        "session_expired",
                        "Session expired. Reload to start a new session. Lost jobs cannot be resumed.",
                    )
                self.total.take("create", s.new_sessions, now)
                if len(self.sessions) >= s.sessions:
                    raise Failure(
                        429, "busy", "Visitor capacity reached. Retry later.", 60
                    )
                owner = secrets.token_urlsafe(32)
                self.sessions[owner] = (now + s.session_seconds, Quotas())
                request.state.new_session = True
            expires, visitor = self.sessions[owner]
            request.state.owner = owner
            if path.startswith("/api/v1/experiments/"):
                if path.endswith("/cancel"):
                    visitor.take("cancel", s.cancels_minute, now)
                    self.total.take("cancel", 180, now)
                else:
                    visitor.take("poll", s.polls_minute, now)
                    self.total.take("poll", 1800, now)
            elif path == "/api/v1/experiments":
                if not s.experiments:
                    raise Failure(
                        403,
                        "experiments_disabled",
                        "Live optimization experiments are temporarily unavailable.",
                    )
                if expires - now < 360:
                    raise Failure(
                        401,
                        "session_expiring",
                        "Session ends soon. Start a new session after expiry before submitting.",
                    )
                visitor.take("submit", s.experiments_hour, now, 3600)
                self.total.take("submit", s.global_experiments_hour, now, 3600)
            elif path in {
                "/api/v1/analyses",
                "/api/v1/queries/validate",
                "/api/v1/optimization/candidates",
            }:
                visitor.take("analysis", s.analysis_minute, now)
                self.total.take("analysis", s.global_analysis_minute, now)
            else:
                visitor.take("read", 90, now)
                self.total.take("read", 600, now)
