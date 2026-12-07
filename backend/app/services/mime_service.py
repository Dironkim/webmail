
from email import policy
from email.parser import BytesParser

from bs4 import BeautifulSoup


def html_to_text(html: str) -> str:
    soup = BeautifulSoup(html, "html.parser")

    for tag in soup([
        "script", "style", "iframe",
        "object", "head", "noscript",
    ]):
        tag.decompose()

    return soup.get_text(separator="\n", strip=True)


def get_content(part) -> str:
    if part is None:
        return ""

    try:
        content = part.get_content(errors="replace")

        if isinstance(content, str):
            return content

        return ""

    except (UnicodeError, LookupError, ValueError):
        payload = part.get_payload(decode=True) or b""
        return payload.decode("utf-8", errors="replace")


def parse_message(raw: bytes) -> dict:
    message = BytesParser(
        policy=policy.default
    ).parsebytes(raw)

    html_part = message.get_body(
        preferencelist=("html",)
    )

    text_part = message.get_body(
        preferencelist=("plain",)
    )

    html = get_content(html_part)
    text = get_content(text_part)

    if not text and html:
        text = html_to_text(html)

    attachments = []

    for index, part in enumerate(message.walk()):
        if part.is_multipart():
            continue

        filename = part.get_filename()

        if (
            part.get_content_disposition() == "attachment"
            or filename
        ):
            payload = part.get_payload(decode=True)

            attachments.append({
                "id": index,
                "filename": filename or "attachment",
                "content_type": part.get_content_type(),
                "size": len(payload or b""),
            })

    return {
        "subject": str(
            message.get("Subject") or "(Без темы)"
        ),
        "from": str(message.get("From", "")),
        "to": str(message.get("To", "")),
        "cc": str(message.get("Cc", "")),
        "date": str(message.get("Date", "")),
        "body": text,
        "html": html,
        "attachments": attachments,
    }
