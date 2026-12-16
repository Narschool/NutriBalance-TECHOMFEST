from __future__ import annotations

import logging
import threading
import time
from collections import defaultdict, deque

from app.core.config import get_settings
from app.core.exceptions import RateLimitError

logger = logging.getLogger("nutribalance.rate_limit")


class SlidingWindowRateLimiter:
    """Sliding-window rate limiter using Redis when reachable, with in-memory fallback."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._buckets: dict[str, deque[float]] = defaultdict(deque)
        self._redis_client = None
        self._redis_checked = False

    def _get_redis(self):
        if self._redis_checked:
            return self._redis_client
        self._redis_checked = True
        settings = get_settings()
        if settings.APP_ENV == "test" or settings.CELERY_TASK_ALWAYS_EAGER:
            return None
        try:
            import redis

            client = redis.Redis.from_url(
                settings.REDIS_URL,
                socket_connect_timeout=0.5,
                socket_timeout=0.5,
                decode_responses=True,
            )
            client.ping()
            self._redis_client = client
        except Exception:
            self._redis_client = None
        return self._redis_client

    def check(self, key: str, limit: int, window_seconds: int = 60) -> None:
        if limit <= 0:
            return
        client = self._get_redis()
        if client is not None:
            try:
                now_ms = int(time.time() * 1000)
                window_start = now_ms - (window_seconds * 1000)
                pipe = client.pipeline()
                pipe.zremrangebyscore(key, 0, window_start)
                pipe.zadd(key, {f"{now_ms}:{id(pipe)}": now_ms})
                pipe.zcard(key)
                pipe.expire(key, window_seconds + 5)
                _, _, count, _ = pipe.execute()
                if int(count) > limit:
                    raise RateLimitError(retry_after=window_seconds)
                return
            except RateLimitError:
                raise
            except Exception:
                logger.debug("Redis rate-limit fallback triggered.")

        now = time.monotonic()
        cutoff = now - window_seconds
        with self._lock:
            bucket = self._buckets[key]
            while bucket and bucket[0] < cutoff:
                bucket.popleft()
            if len(bucket) >= limit:
                raise RateLimitError(retry_after=window_seconds)
            bucket.append(now)

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()


rate_limiter = SlidingWindowRateLimiter()
