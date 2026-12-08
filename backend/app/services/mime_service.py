import base64

from urllib.parse import unquote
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



def embed_cid_images(html: str, message) -> str:
    if not html:
        return html

    allowed_types = {
        "image/png",
        "image/jpeg",
        "image/gif",
        "image/webp",
    }

    images = {}
    total_size = 0

    for part in message.walk():
        if part.is_multipart():
            continue

        cid = part.get("Content-ID")
        content_type = part.get_content_type()

        if not cid or content_type not in allowed_types:
            continue

        payload = part.get_payload(decode=True)

        if not payload:
            continue

        if len(payload) > 5 * 1024 * 1024:
            continue

        if total_size + len(payload) > 10 * 1024 * 1024:
            continue

        cid = str(cid).strip().strip("<>")

        encoded = base64.b64encode(
            payload
        ).decode("ascii")

        images[cid] = (
            f"data:{content_type};base64,{encoded}"
        )

        total_size += len(payload)

    if not images:
        return html

    soup = BeautifulSoup(html, "html.parser")

    for img in soup.find_all("img"):
        src = img.get("src", "")

        if not isinstance(src, str):
            continue

        if src.lower().startswith("cid:"):
            cid = unquote(src[4:]).strip("<>")

            if cid in images:
                img["src"] = images[cid]

    return str(soup)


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
    html = embed_cid_images(html, message)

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


def extract_attachment(raw: bytes, attachment_id: int):
    message = BytesParser(
        policy=policy.default
    ).parsebytes(raw)

    for index, part in enumerate(message.walk()):
        if index != attachment_id:
            continue

        if part.is_multipart():
            return None

        filename = part.get_filename()

        if (
            part.get_content_disposition() != "attachment"
            and not filename
        ):
            return None

        payload = part.get_payload(decode=True)

        if payload is None:
            return None

        return {
            "filename": filename or "attachment",
            "content_type": part.get_content_type(),
            "data": payload,
        }

    return None

