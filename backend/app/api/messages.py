
import logging

from email.header import decode_header, make_header

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
    Response,
)
from imapclient.exceptions import IMAPClientError, LoginError

from app.api.dependencies import require_session
from app.services.imap_service import imap_connection

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/api/messages",
    tags=["Messages"],
)


def decode_text(value):
    if value is None:
        return ""

    if isinstance(value, bytes):
        value = value.decode("utf-8", errors="replace")

    try:
        return str(make_header(decode_header(value)))
    except (UnicodeError, LookupError, ValueError):
        return str(value)


def parse_address(address):
    mailbox = decode_text(address.mailbox)
    host = decode_text(address.host)

    email = f"{mailbox}@{host}" if host else mailbox
    name = decode_text(address.name)

    return {
        "name": name,
        "email": email,
    }


def has_attachment(structure):
    if not isinstance(structure, (tuple, list)):
        return False

    for item in structure:
        if isinstance(item, bytes):
            if item.upper() in (
                b"ATTACHMENT",
                b"FILENAME",
                b"FILENAME*",
            ):
                return True

        elif isinstance(item, (tuple, list)):
            if has_attachment(item):
                return True

    return False


@router.get("")
def list_messages(
    response: Response,
    folder: str = Query(default="INBOX", max_length=1024),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=50, ge=1, le=100),
    session: dict = Depends(require_session),
):
    response.headers["Cache-Control"] = "no-store"

    try:
        with imap_connection(
            session["email"],
            session["password"],
        ) as client:

            info = client.select_folder(
                folder,
                readonly=True,
            )

            total = int(info.get(b"EXISTS", 0))
            uidvalidity = info.get(b"UIDVALIDITY")

            end = total - (page - 1) * limit
            start = max(1, end - limit + 1)

            messages = []

            if end >= 1:
                client.use_uid = False

                data = client.fetch(
                    list(range(start, end + 1)),
                    [
                        "UID",
                        "ENVELOPE",
                        "FLAGS",
                        "INTERNALDATE",
                        "RFC822.SIZE",
                        "BODYSTRUCTURE",
                    ],
                )

                for seq in sorted(data.keys(), reverse=True):
                    item = data[seq]

                    envelope = item.get(b"ENVELOPE")
                    uid = item.get(b"UID")

                    if envelope is None or uid is None:
                        continue

                    flags = [
                        decode_text(flag)
                        for flag in item.get(b"FLAGS", ())
                    ]

                    date = item.get(b"INTERNALDATE")

                    if date is None:
                        date = envelope.date

                    senders = [
                        parse_address(address)
                        for address in (envelope.from_ or ())
                    ]

                    messages.append({
                        "uid": uid,
                        "subject": (
                            decode_text(envelope.subject)
                            or "(Без темы)"
                        ),
                        "from": senders,
                        "date": date.isoformat() if date else None,
                        "seen": "\\Seen" in flags,
                        "flagged": "\\Flagged" in flags,
                        "answered": "\\Answered" in flags,
                        "size": item.get(b"RFC822.SIZE", 0),
                        "has_attachment": has_attachment(
                            item.get(b"BODYSTRUCTURE")
                        ),
                    })

            return {
                "folder": folder,
                "uidvalidity": uidvalidity,
                "total": total,
                "page": page,
                "limit": limit,
                "pages": (total + limit - 1) // limit,
                "messages": messages,
            }

    except LoginError:
        raise HTTPException(
            status_code=401,
            detail="Необходимо повторно войти в почту",
        )

    except (OSError, IMAPClientError) as exc:
        logger.warning(
            "Message list error: %s",
            type(exc).__name__,
        )

        raise HTTPException(
            status_code=503,
            detail="Не удалось загрузить письма",
        )
