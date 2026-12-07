
import logging

from email.header import decode_header, make_header
from app.services.mime_service import parse_message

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


@router.get("/{uid}")
def get_message(
    uid: int,
    response: Response,
    folder: str = Query(max_length=1024),
    uidvalidity: int = Query(ge=1),
    session: dict = Depends(require_session),
):
    response.headers["Cache-Control"] = "no-store"

    if uid < 1:
        raise HTTPException(
            status_code=400,
            detail="Invalid message UID",
        )

    try:
        with imap_connection(
            session["email"],
            session["password"],
        ) as client:

            client.use_uid = True

            info = client.select_folder(
                folder,
                readonly=True,
            )

            if info.get(b"UIDVALIDITY") != uidvalidity:
                raise HTTPException(
                    status_code=409,
                    detail="Mailbox changed. Refresh the list.",
                )

            metadata = client.fetch(
                [uid],
                ["RFC822.SIZE"],
            ).get(uid)

            if not metadata:
                raise HTTPException(
                    status_code=404,
                    detail="Message not found",
                )

            if metadata.get(b"RFC822.SIZE", 0) > 25 * 1024 * 1024:
                raise HTTPException(
                    status_code=413,
                    detail="Message is too large",
                )

            data = client.fetch(
                [uid],
                ["BODY.PEEK[]", "FLAGS"],
            )

            item = data.get(uid)

            if not item or b"BODY[]" not in item:
                raise HTTPException(
                    status_code=404,
                    detail="Message not found",
                )

            result = parse_message(item[b"BODY[]"])

            result["uid"] = uid
            result["folder"] = folder
            result["uidvalidity"] = uidvalidity
            result["seen"] = (
                b"\\Seen" in item.get(b"FLAGS", ())
            )

            return result

    except LoginError:
        raise HTTPException(
            status_code=401,
            detail="Authentication required",
        )

    except (OSError, IMAPClientError) as exc:
        logger.warning(
            "Message read error: %s",
            type(exc).__name__,
        )

        raise HTTPException(
            status_code=503,
            detail="Unable to load message",
        )


@router.post("/{uid}/seen")
def mark_message_seen(
    uid: int,
    response: Response,
    folder: str = Query(max_length=1024),
    uidvalidity: int = Query(ge=1),
    session: dict = Depends(require_session),
):
    response.headers["Cache-Control"] = "no-store"

    if uid < 1:
        raise HTTPException(
            status_code=400,
            detail="Invalid message UID",
        )

    try:
        with imap_connection(
            session["email"],
            session["password"],
        ) as client:

            client.use_uid = True

            info = client.select_folder(folder)

            if info.get(b"UIDVALIDITY") != uidvalidity:
                raise HTTPException(
                    status_code=409,
                    detail="Mailbox changed",
                )

            flags = client.add_flags(
                [uid],
                [b"\\Seen"],
            )

            if uid not in flags:
                raise HTTPException(
                    status_code=404,
                    detail="Message not found",
                )

            return {
                "success": True,
                "uid": uid,
                "seen": b"\\Seen" in flags[uid],
            }

    except LoginError:
        raise HTTPException(
            status_code=401,
            detail="Authentication required",
        )

    except (OSError, IMAPClientError) as exc:
        logger.warning(
            "Message flag error: %s",
            type(exc).__name__,
        )

        raise HTTPException(
            status_code=503,
            detail="Unable to update message",
        )
