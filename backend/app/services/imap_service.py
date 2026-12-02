
import ssl
from contextlib import contextmanager, suppress

from imapclient import IMAPClient

from app.config import (
    IMAP_HOST,
    IMAP_PORT,
    CONNECTION_TIMEOUT,
)


@contextmanager
def imap_connection(email: str, password: str):
    ssl_context = ssl.create_default_context()
    ssl_context.minimum_version = ssl.TLSVersion.TLSv1_2

    client = IMAPClient(
        host=IMAP_HOST,
        port=IMAP_PORT,
        ssl=True,
        ssl_context=ssl_context,
        timeout=CONNECTION_TIMEOUT,
    )

    try:
        client.login(email, password)
        yield client
    finally:
        with suppress(Exception):
            client.logout()

        with suppress(Exception):
            client.shutdown()


def authenticate(email: str, password: str):
    with imap_connection(email, password) as client:
        folders = []

        for flags, delimiter, name in client.list_folders():
            folders.append({
                "name": name,
                "delimiter": delimiter,
                "flags": [
                    flag.decode("ascii", errors="replace")
                    if isinstance(flag, bytes)
                    else str(flag)
                    for flag in flags
                ],
            })

        return {
            "email": email,
            "folders": folders,
        }

