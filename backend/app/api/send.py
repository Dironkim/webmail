
import logging
import re
import smtplib
from email import policy
from email.parser import BytesParser
from imapclient.exceptions import IMAPClientError
from app.services.imap_service import imap_connection
from app.services.bodystructure_service import (
    structure, attachment_info, read_part, fetch_section, PartTooLarge, SectionError,
)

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


class SourceMessage(BaseModel):
    folder: str = Field(max_length=1024)
    uid: int = Field(ge=1)
    uidvalidity: int = Field(ge=1)
    mode: str = Field(pattern=r"^(reply|reply-all|forward)$")
    attachment_ids: list[int] = Field(default_factory=list, max_length=50)


class SendMessageRequest(BaseModel):
    source: SourceMessage | None = None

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
        attachments = list(attachments or [])
        in_reply_to = ""
        references = ""
        if request.source:
            in_reply_to, references = load_source(request.source, session, attachments)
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
            in_reply_to=in_reply_to,
            references=references,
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


# Conservative Message-ID syntax; reject controls and invalid identifiers.
MESSAGE_ID = re.compile(r"<[^<>\s\x00-\x1f\x7f]+@[^<>\s\x00-\x1f\x7f]+>")


def load_source(source, session, attachments):
    ids = list(dict.fromkeys(source.attachment_ids))
    if ids and source.mode != "forward":
        raise HTTPException(400, "Вложения оригинала доступны только при пересылке")
    if len(attachments) + len(ids) > MAX_OUTGOING_ATTACHMENTS_COUNT:
        raise HTTPException(413, "Слишком много вложений")
    remaining = MAX_OUTGOING_ATTACHMENTS_SIZE - sum(len(a["data"]) for a in attachments)
    try:
        with imap_connection(session["email"], session["password"]) as client:
            client.use_uid = True
            info = client.select_folder(source.folder, readonly=True)
            if info.get(b"UIDVALIDITY") != source.uidvalidity:
                raise HTTPException(409, "Папка изменилась. Откройте письмо заново")
            item = client.fetch([source.uid], ["BODYSTRUCTURE"]).get(source.uid)
            if not item:
                raise HTTPException(404, "Исходное письмо не найдено")
            if source.mode != "forward":
                raw = fetch_section(client, source.uid, "HEADER", 0, 256 * 1024)
                if len(raw) >= 256 * 1024:
                    raise HTTPException(422, "Заголовки исходного письма слишком большие")
                header = BytesParser(policy=policy.default).parsebytes(raw, headersonly=True)
                mids = MESSAGE_ID.findall(str(header.get("Message-ID", "")))
                refs = MESSAGE_ID.findall(str(header.get("References", "")))
                if not refs:
                    refs = MESSAGE_ID.findall(str(header.get("In-Reply-To", "")))
                mid = mids[0] if mids else ""
                refs = list(dict.fromkeys(refs + ([mid] if mid else [])))
                return mid, " ".join(refs[-40:]) if mid else ""
            if ids:
                parts, _ = structure(item.get(b"BODYSTRUCTURE"))
                by_id = {p["id"]: p for p in parts if p["attachment"]}
                for part_id in ids:
                    part = by_id.get(part_id)
                    if part is None:
                        raise HTTPException(404, "Исходное вложение не найдено")
                    meta = attachment_info(part)
                    if meta["blocked"] or remaining < 0:
                        raise HTTPException(413, "Исходное вложение превышает лимит")
                    data, _ = read_part(client, source.uid, part, remaining)
                    remaining -= len(data)
                    filename = meta["filename"].replace("\\", "/").split("/")[-1]
                    filename = "".join(c for c in filename if ord(c) >= 32 and ord(c) != 127)[:255]
                    attachments.append({"filename": filename or "attachment", "data": data})
            return "", ""
    except PartTooLarge:
        raise HTTPException(413, "Превышен суммарный размер вложений")
    except SectionError:
        raise HTTPException(422, "Не удалось прочитать исходное письмо")
    except (OSError, IMAPClientError):
        raise HTTPException(503, "Не удалось получить исходное письмо; отправка не выполнена")
