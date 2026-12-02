
import hashlib
import json
import secrets
import time

from cryptography.fernet import Fernet, InvalidToken

from app.config import (
    SESSION_ENCRYPTION_KEY,
    SESSION_TTL,
)
from app.services.redis_service import redis_client

cipher = Fernet(SESSION_ENCRYPTION_KEY.encode())


def session_key(token: str) -> str:
    digest = hashlib.sha256(token.encode()).hexdigest()
    return f"webmail:session:{digest}"


def create_session(email: str, password: str) -> str:
    token = secrets.token_urlsafe(32)

    data = {
        "email": email,
        "password": password,
        "created_at": int(time.time()),
    }

    encrypted_data = cipher.encrypt(
        json.dumps(data).encode()
    ).decode()

    redis_client.set(
        session_key(token),
        encrypted_data,
        ex=SESSION_TTL,
    )

    return token


def get_session(token: str):
    if not token or len(token) != 43:
        return None

    encrypted_data = redis_client.get(
        session_key(token)
    )

    if encrypted_data is None:
        return None

    try:
        decrypted = cipher.decrypt(
            encrypted_data.encode(),
            ttl=SESSION_TTL,
        )

        return json.loads(decrypted)

    except (InvalidToken, ValueError):
        return None


def delete_session(token: str):
    if token and len(token) == 43:
        redis_client.delete(session_key(token))
