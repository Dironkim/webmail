
import logging

from fastapi import APIRouter, HTTPException, Response, Request
from imapclient.exceptions import LoginError, IMAPClientError
from pydantic import BaseModel, Field, SecretStr
from redis.exceptions import RedisError

from app.config import SESSION_COOKIE_NAME, SESSION_TTL
from app.services.imap_service import authenticate
from app.services.session_service import (
    create_session,
    get_session,
    delete_session,
)

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/api/auth",
    tags=["Authentication"],
)


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: SecretStr = Field(
        min_length=1,
        max_length=1024,
    )


@router.post("/login")
def login(
    data: LoginRequest,
    request: Request,
    response: Response,
):
    response.headers["Cache-Control"] = "no-store"

    email = data.email.strip()
    password = data.password.get_secret_value()

    try:
        result = authenticate(email, password)

        old_token = request.cookies.get(
            SESSION_COOKIE_NAME
        )

        if old_token:
            delete_session(old_token)

        token = create_session(email, password)

        response.set_cookie(
            key=SESSION_COOKIE_NAME,
            value=token,
            max_age=SESSION_TTL,
            httponly=True,
            secure=True,
            samesite="strict",
            path="/",
        )

        return {
            "success": True,
            "user": {
                "email": email,
            },
            "folders": result["folders"],
        }

    except LoginError:
        raise HTTPException(
            status_code=401,
            detail="Неверный логин или пароль",
        )

    except (OSError, IMAPClientError, RedisError) as exc:
        logger.warning(
            "Login service error: %s",
            type(exc).__name__,
        )

        raise HTTPException(
            status_code=503,
            detail="Сервис временно недоступен",
        )


@router.get("/me")
def me(request: Request, response: Response):
    response.headers["Cache-Control"] = "no-store"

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

    return {
        "authenticated": True,
        "user": {
            "email": session["email"],
        },
    }


@router.post("/logout")
def logout(request: Request, response: Response):
    response.headers["Cache-Control"] = "no-store"

    token = request.cookies.get(SESSION_COOKIE_NAME)

    try:
        delete_session(token)

    except RedisError:
        raise HTTPException(
            status_code=503,
            detail="Сервис сессий недоступен",
        )

    response.delete_cookie(
        key=SESSION_COOKIE_NAME,
        httponly=True,
        secure=True,
        samesite="strict",
        path="/",
    )

    return {
        "success": True,
    }
