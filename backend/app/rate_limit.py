import time
from collections import defaultdict, deque
from threading import Lock
from fastapi import HTTPException, Request, status


class SlidingWindowRateLimiter:
    """In-memory per-IP sliding-window rate limiter for auth and AI endpoints."""

    def __init__(self, max_requests: int = 60, window_seconds: int = 60):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._buckets: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def check(self, key: str) -> None:
        now = time.monotonic()
        cutoff = now - self.window_seconds
        with self._lock:
            q = self._buckets[key]
            while q and q[0] < cutoff:
                q.popleft()
            if len(q) >= self.max_requests:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Too many requests. Please wait a moment and try again.",
                )
            q.append(now)


auth_rate_limiter = SlidingWindowRateLimiter(max_requests=25, window_seconds=60)
inference_rate_limiter = SlidingWindowRateLimiter(max_requests=30, window_seconds=60)


def limit_auth(request: Request) -> None:
    ip = request.client.host if request.client else "unknown"
    auth_rate_limiter.check(f"auth:{ip}")


def limit_inference(request: Request) -> None:
    ip = request.client.host if request.client else "unknown"
    inference_rate_limiter.check(f"ai:{ip}")
