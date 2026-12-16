from __future__ import annotations

import logging
from typing import Any

from app.core.config import get_settings

logger = logging.getLogger("nutribalance.tasks")

try:
    from celery import Celery

    _settings = get_settings()
    celery_app = Celery(
        "nutribalance",
        broker=_settings.CELERY_BROKER_URL,
        backend=_settings.CELERY_RESULT_BACKEND,
    )
    celery_app.conf.update(
        task_serializer="json",
        accept_content=["json"],
        result_serializer="json",
        timezone="UTC",
        enable_utc=True,
        task_always_eager=_settings.CELERY_TASK_ALWAYS_EAGER,
        task_acks_late=True,
        task_reject_on_worker_lost=True,
        task_time_limit=60,
        task_soft_time_limit=45,
        broker_connection_retry_on_startup=True,
    )
    HAS_CELERY = True
except ImportError:
    celery_app = None
    HAS_CELERY = False
    logger.warning("celery not installed; using in-process task execution fallback.")


def dispatch_task(task_fn: Any, *args: Any, **kwargs: Any) -> None:
    """Dispatch via Celery when available and non-eager, otherwise execute synchronously."""
    settings = get_settings()
    if HAS_CELERY and not settings.CELERY_TASK_ALWAYS_EAGER and hasattr(task_fn, "delay"):
        try:
            task_fn.delay(*args, **kwargs)
            return
        except Exception as exc:
            logger.warning("Celery broker unavailable (%s); running task inline.", type(exc).__name__)
    task_fn(*args, **kwargs)
