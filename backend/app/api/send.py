
import logging
import re
import smtplib

from fastapi import File, Form, UploadFile
from pydantic import ValidationError

from app.limits import (
    MAX_OUTGOING_ATTACHMENTS_SIZE,
    MAX_OUTGOING_ATTACHMENTS_COUNT,
)

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Response,
)

from pydantic import BaseModel, Field

from app.api.dependencies import require_session

from app.services.smtp_service import (
    send_email,
    MessageTooLargeError,
)


logger = logging.getLogger(__name__)


router = APIRouter(
    prefix="/api/send",
    tags=["Send"],
)


EMAIL_PATTERN = re.compile(
    r"[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+"
    r"@[A-Za-z0-9-]+"
    r"(?:\.[A-Za-z0-9-]+)+"
)


class SendMessageRequest(BaseModel):
    to: list[str] = Field(
        default_factory=list,
        max_length=100,
    )

    cc: list[str] = Field(
        default_factory=list,
        max_length=100,
    )

    bcc: list[str] = Field(
        default_factory=list,
        max_length=100,
    )

    subject: str = Field(
        default="",
        max_length=998,
    )

    body: str = Field(
        default="",
        max_length=200000,
    )

    html: str = Field(
        default="",
        max_length=400000,
    )


def validate_addresses(
    addresses: list[str],
) -> list[str]:
    result = []

    for address in addresses:
        address = address.strip()

        if (
            len(address) > 254
            or not EMAIL_PATTERN.fullmatch(address)
        ):
            raise HTTPException(
                status_code=400,
                detail="Некорректный адрес получателя",
            )

        result.append(address)

    return list(dict.fromkeys(result))


@router.post("")
def send_message(
    request: SendMessageRequest,
    response: Response,
    session: dict = Depends(require_session),
):
    return process_send(request, response, session)


def process_send(
    request: SendMessageRequest,
    response: Response,
    session: dict,
    attachments: list[dict] | None = None,
):
    response.headers["Cache-Control"] = "no-store"

    to = validate_addresses(request.to)
    cc = validate_addresses(request.cc)
    bcc = validate_addresses(request.bcc)

    recipients = set(to + cc + bcc)

    if not recipients:
        raise HTTPException(
            status_code=400,
            detail="Укажите получателя письма",
        )

    if len(recipients) > 100:
        raise HTTPException(
            status_code=400,
            detail="Слишком много получателей",
        )

    if (
        "\r" in request.subject
        or "\n" in request.subject
    ):
        raise HTTPException(
            status_code=400,
            detail="Некорректная тема письма",
        )

    try:
        return send_email(
            sender=session["email"],
            password=session["password"],
            to=to,
            cc=cc,
            bcc=bcc,
            subject=request.subject,
            body=request.body,
            html=request.html,
            attachments=attachments,
        )

    except MessageTooLargeError:
        raise HTTPException(
            status_code=413,
            detail=(
                "Размер исходящего письма "
                "превышает допустимый лимит"
            ),
        )

    except smtplib.SMTPAuthenticationError:
        raise HTTPException(
            status_code=401,
            detail="Ошибка авторизации SMTP",
        )

    except smtplib.SMTPRecipientsRefused:
        raise HTTPException(
            status_code=400,
            detail="SMTP-сервер отклонил получателей",
        )

    except smtplib.SMTPResponseException as exc:
        logger.warning(
            "SMTP response error: %s, code=%s",
            type(exc).__name__,
            exc.smtp_code,
        )

        raise HTTPException(
            status_code=502,
            detail=(
                "Почтовый сервер отклонил отправку. "
                f"Код SMTP: {exc.smtp_code}"
            ),
        )

    except (OSError, smtplib.SMTPException) as exc:
        logger.warning(
            "SMTP send error: %s",
            type(exc).__name__,
        )

        raise HTTPException(
            status_code=503,
            detail=(
                "Не удалось подтвердить отправку. "
                "Проверьте результат перед повторной отправкой."
            ),
        )
    

@router.post("/with-attachments")
def send_with_attachments(
    response: Response,
    metadata: str = Form(...),
    files: list[UploadFile] = File(default=[]),
    session: dict = Depends(require_session),
):
    response.headers["Cache-Control"] = "no-store"

    try:
        try:
            request = SendMessageRequest.model_validate_json(
                metadata
            )

        except ValidationError:
            raise HTTPException(
                status_code=400,
                detail="Некорректные данные письма",
            )

        if len(files) > MAX_OUTGOING_ATTACHMENTS_COUNT:
            raise HTTPException(
                status_code=400,
                detail="Слишком много вложений",
            )

        attachments = []
        total_size = 0

        for upload in files:
            filename = (
                upload.filename or "attachment"
            )

            filename = (
                filename.replace("\\", "/").split("/")[-1]
            )

            filename = "".join(
                char for char in filename
                if ord(char) >= 32 and ord(char) != 127
            )

            filename = filename[:255] or "attachment"

            remaining = (
                MAX_OUTGOING_ATTACHMENTS_SIZE - total_size
            )

            payload = upload.file.read(remaining + 1)

            if len(payload) > remaining:
                raise HTTPException(
                    status_code=413,
                    detail=(
                        "Превышен допустимый "
                        "суммарный размер вложений"
                    ),
                )

            total_size += len(payload)

            attachments.append({
                "filename": filename,
                "data": payload,
            })

        return process_send(
            request=request,
            response=response,
            session=session,
            attachments=attachments,
        )

    finally:
        for upload in files:
            upload.file.close()
