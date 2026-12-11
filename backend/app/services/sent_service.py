
import logging

from app.services.imap_service import imap_connection


logger = logging.getLogger(__name__)


SENT_FOLDER_NAMES = (
    "sent items",
    "sent",
    "sent messages",
    "sent mail",
    "отправленные",
    "отправленные письма",
)


def find_sent_folder(client):
    folders = []

    for flags, delimiter, name in client.list_folders():
        normalized_flags = {
            flag.decode("ascii", errors="replace").lower()
            if isinstance(flag, bytes)
            else str(flag).lower()
            for flag in flags
        }

        if "\\noselect" in normalized_flags:
            continue

        if "\\sent" in normalized_flags:
            return name

        folders.append(name)

    for candidate in SENT_FOLDER_NAMES:
        for name in folders:
            if name.casefold() == candidate.casefold():
                return name

    return None



def save_sent_message(
    email: str,
    password: str,
    raw_message: bytes,
    message_id: str,
) -> dict:

    try:
        with imap_connection(email, password) as client:

            folder = find_sent_folder(client)

            if folder is None:
                return {
                    "saved": False,
                    "folder": None,
                    "notice": (
                        "Письмо отправлено, но папка "
                        "«Отправленные» не найдена"
                    ),
                }

            logger.info(
                "Saving sent message to folder: %r",
                folder,
            )

            client.append(
                folder,
                raw_message,
                flags=[b"\\Seen"],
            )

            logger.info(
                "Sent message successfully saved to: %r",
                folder,
            )

            return {
                "saved": True,
                "folder": folder,
                "already_exists": False,
                "notice": None,
            }

    except Exception:
        logger.exception(
            "Unable to save sent message"
        )

        return {
            "saved": False,
            "folder": None,
            "notice": (
                "Письмо отправлено, но не удалось "
                "сохранить копию в папке «Отправленные»"
            ),
        }
