
import logging

from fastapi import APIRouter, HTTPException, Response
from imapclient.exceptions import LoginError, IMAPClientError
from pydantic import BaseModel, Field, SecretStr

from app.services.imap_service import authenticate

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/api/auth",
    tags=["Authentication"],
)


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: SecretStr = Field(min_length=1, max_length=1024)


@router.post("/login")
def login(data: LoginRequest, response: Response):
    response.headers["Cache-Control"] = "no-store"

    try:
        result = authenticate(
            data.email.strip(),
            data.password.get_secret_value(),
        )

        return {
            "success": True,
            "user": {
                "email": result["email"],
            },
            "folders": result["folders"],
        }

    except LoginError:
        raise HTTPException(
            status_code=401,
            detail="Неверный логин или пароль",
        )

    except (OSError, IMAPClientError) as exc:
        logger.warning(
            "IMAP connection failed: %s",
            type(exc).__name__,
        )

        raise HTTPException(
            status_code=503,
            detail="Почтовый сервер временно недоступен",
        )

