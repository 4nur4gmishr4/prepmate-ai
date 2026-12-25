from contextlib import contextmanager
from datetime import datetime, timezone
import secrets
import time
from fastapi import HTTPException
from sqlalchemy import text
from app.core.config import settings
from app.core.security import request_limiter


def reserve_ai(db, user_id):
    """Atomically reserve a request across concurrent instances and DB dialects."""
    request_limiter.check("ai:" + user_id, 12, 60)
    day = datetime.now(timezone.utc).date().isoformat()
    result = db.execute(text(
        "INSERT INTO ai_usage (user_id, day, count) VALUES (:uid,:day,1) "
        "ON CONFLICT(user_id, day) DO UPDATE SET count=ai_usage.count+1 "
        "WHERE ai_usage.count < :cap"
    ), {"uid": user_id, "day": day, "cap": settings.AI_DAILY_LIMIT})
    if result.rowcount != 1:
        db.rollback()
        raise HTTPException(429, "Daily AI request limit reached.")
    global_result = db.execute(text(
        "INSERT INTO global_ai_usage (day,count) VALUES (:day,1) "
        "ON CONFLICT(day) DO UPDATE SET count=global_ai_usage.count+1 "
        "WHERE global_ai_usage.count < :cap"
    ), {"day": day, "cap": settings.AI_GLOBAL_DAILY_LIMIT})
    if global_result.rowcount != 1:
        db.rollback()
        raise HTTPException(429, "Daily service AI request limit reached.")
    db.commit()


@contextmanager
def claim_operation(db, user_id, operation_id):
    """Cross-process bounded claim for single-result AI operations.

    A competing request receives 409 and can retry after the current result.
    Expiration is longer than the entire provider budget, allowing crash recovery.
    """
    now = int(time.time())
    token = secrets.token_urlsafe(24)
    # Reclaim crashed operations and cap stale state.
    db.execute(text("DELETE FROM operation_claims WHERE expires_at < :now"), {"now": now})
    result = db.execute(text(
        "INSERT INTO operation_claims (id,user_id,token,expires_at) VALUES (:id,:uid,:token,:expires) "
        "ON CONFLICT(id) DO NOTHING"
    ), {"id": operation_id, "uid": user_id, "token": token, "expires": now + 90})
    if result.rowcount != 1:
        db.rollback()
        raise HTTPException(409, "This operation is already processing. Retry shortly.")
    db.commit()
    try:
        yield
    finally:
        db.rollback()
        db.execute(text("DELETE FROM operation_claims WHERE id=:id AND token=:token"),
                   {"id": operation_id, "token": token})
        db.commit()
