
from fastapi import Request, HTTPException
from redis.exceptions import RedisError

from app.config import SESSION_COOKIE_NAME
from app.services.session_service import get_session


def require_session(request: Request):
    token = request.cookies.get(SESSION_COOKIE_NAME)

    try:
        session = get_session(token)

    except RedisError:
        raise HTTPException(
            status_code=503,
            detail="Сервис сессий недоступен",
        )

    if not session:
        raise HTTPException(
            status_code=401,
            detail="Требуется авторизация",
        )

    return session
