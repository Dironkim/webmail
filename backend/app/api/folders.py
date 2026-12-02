
import logging

from fastapi import APIRouter, Depends, HTTPException, Response
from imapclient.exceptions import IMAPClientError, LoginError

from app.api.dependencies import require_session
from app.services.imap_service import imap_connection

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/api/folders",
    tags=["Folders"],
)


def decode_value(value):
    if isinstance(value, bytes):
        return value.decode("utf-8", errors="replace")

    return value


@router.get("")
def get_folders(
    response: Response,
    session: dict = Depends(require_session),
):
    response.headers["Cache-Control"] = "no-store"

    try:
        with imap_connection(
            session["email"],
            session["password"],
        ) as client:

            folders = []

            for flags, delimiter, name in client.list_folders():
                decoded_flags = [
                    decode_value(flag) for flag in flags
                ]

                selectable = not any(
                    flag.lower() == "\\noselect"
                    for flag in decoded_flags
                )

                total = None
                unread = None

                if selectable:
                    try:
                        status = client.folder_status(
                            name,
                            ["MESSAGES", "UNSEEN"],
                        )

                        total = status.get(b"MESSAGES", 0)
                        unread = status.get(b"UNSEEN", 0)

                    except IMAPClientError:
                        pass

                folders.append({
                    "name": name,
                    "delimiter": decode_value(delimiter),
                    "flags": decoded_flags,
                    "selectable": selectable,
                    "total": total,
                    "unread": unread,
                })

            return {"folders": folders}

    except LoginError:
        raise HTTPException(
            status_code=401,
            detail="Необходимо повторно войти в почту",
        )

    except (OSError, IMAPClientError) as exc:
        logger.warning(
            "Folder service error: %s",
            type(exc).__name__,
        )

        raise HTTPException(
            status_code=503,
            detail="Не удалось получить список папок",
        )
