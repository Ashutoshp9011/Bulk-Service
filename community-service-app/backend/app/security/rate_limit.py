from collections import defaultdict, deque
import math
import threading
import time
from typing import Deque, Dict, Optional, Tuple

from fastapi import Request, status
from fastapi.responses import JSONResponse


class SlidingWindowRateLimiter:
    """Thread-safe in-memory sliding-window rate limiter keyed by client IP and route tier."""

    def __init__(self, max_tracked_keys: int = 10_000) -> None:
        self._buckets: Dict[Tuple[str, str], Deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()
        self._max_tracked_keys = max_tracked_keys

    def clear(self) -> None:
        with self._lock:
            self._buckets.clear()

    def _prune_stale_buckets(self, now: float, cutoff: float) -> None:
        stale_keys = [
            key
            for key, timestamps in self._buckets.items()
            if not timestamps or timestamps[-1] <= cutoff
        ]
        for key in stale_keys:
            del self._buckets[key]

    def check(
        self,
        key: Tuple[str, str],
        limit: int,
        window_seconds: int,
    ) -> Tuple[bool, int, int]:
        """Record an attempt if permitted and return (allowed, remaining, retry_after_seconds)."""
        now = time.monotonic()
        cutoff = now - window_seconds

        with self._lock:
            if len(self._buckets) >= self._max_tracked_keys:
                self._prune_stale_buckets(now, cutoff)

            bucket = self._buckets[key]
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()

            if len(bucket) >= limit:
                retry_after = max(1, math.ceil(window_seconds - (now - bucket[0])))
                return False, 0, retry_after

            bucket.append(now)
            remaining = max(0, limit - len(bucket))
            return True, remaining, 0


def get_client_ip(request: Request, trust_proxy_headers: bool = False) -> str:
    """Extract client IP without trusting spoofable headers unless configured."""
    if trust_proxy_headers:
        forwarded_for = request.headers.get("x-forwarded-for", "")
        if forwarded_for:
            first_hop = forwarded_for.split(",")[0].strip()
            if first_hop:
                return first_hop
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


def classify_rate_limit(
    method: str,
    path: str,
    auth_limit: int,
    write_limit: int,
    read_limit: int,
) -> Optional[Tuple[str, int]]:
    """Map an HTTP request to (tier_name, max_requests_per_window), or None if exempt."""
    if not path.startswith("/api/"):
        return None

    upper_method = method.upper()
    if upper_method == "OPTIONS":
        return None

    if upper_method == "POST" and path in (
        "/api/v1/auth/google",
        "/api/v1/auth/refresh",
        "/api/v1/auth/logout",
        "/api/v1/auth/logout-all",
    ):
        return ("auth", auth_limit)

    if upper_method in ("POST", "PUT", "PATCH", "DELETE"):
        return ("write", write_limit)

    return ("read", read_limit)


def rate_limit_exceeded_response(limit: int, retry_after: int) -> JSONResponse:
    return JSONResponse(
        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
        content={"detail": "Too many requests. Please try again later."},
        headers={
            "Retry-After": str(retry_after),
            "X-RateLimit-Limit": str(limit),
            "X-RateLimit-Remaining": "0",
        },
    )


rate_limiter = SlidingWindowRateLimiter()
