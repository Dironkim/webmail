
import os
import ssl
import smtplib
import mimetypes

from copy import deepcopy

from app.services.sent_service import save_sent_message

from contextlib import suppress
from email import policy
from email.message import EmailMessage
from email.utils import formatdate, make_msgid

from app.limits import MAX_OUTGOING_MESSAGE_SIZE


SMTP_HOST = os.getenv("SMTP_HOST", "mail.vgatu.ru")
SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
SMTP_TIMEOUT = int(os.getenv("SMTP_TIMEOUT", "30"))


class MessageTooLargeError(Exception):
    pass


def build_message(
    sender: str,
    to: list[str],
    cc: list[str],
    subject: str,
    body: str,
    html: str = "",
    attachments: list[dict] | None = None,
    in_reply_to: str = "",
    references: str = "",
):
    message = EmailMessage(policy=policy.SMTP)

    message["From"] = sender

    if to:
        message["To"] = ", ".join(to)

    if cc:
        message["Cc"] = ", ".join(cc)

    message["Subject"] = subject
    message["Date"] = formatdate(localtime=True)

    message["Message-ID"] = make_msgid(
        domain=sender.rsplit("@", 1)[-1]
    )

    if in_reply_to:
        message["In-Reply-To"] = in_reply_to
    if references:
        message["References"] = references

    message.set_content(
        body,
        charset="utf-8",
        cte="base64",
    )
    if html.strip():
        message.add_alternative(
            html,
            subtype="html",
            charset="utf-8",
            cte="base64",
        )

    
    for attachment in attachments or []:
        filename = attachment["filename"]

        content_type, _ = mimetypes.guess_type(
            filename
        )

        content_type = (
            content_type or "application/octet-stream"
        )

        maintype, subtype = content_type.split("/", 1)

        if maintype in ("message", "multipart"):
            maintype = "application"
            subtype = "octet-stream"

        message.add_attachment(
            attachment["data"],
            maintype=maintype,
            subtype=subtype,
            filename=filename,
            cte="base64",
        )


    return message


def send_email(
    sender: str,
    password: str,
    to: list[str],
    cc: list[str],
    bcc: list[str],
    subject: str,
    body: str,
    html: str = "",
    attachments: list[dict] | None = None,
    in_reply_to: str = "",
    references: str = "",
):
    recipients = list(dict.fromkeys(
        to + cc + bcc
    ))

    message = build_message(
        sender=sender,
        to=to,
        cc=cc,
        subject=subject,
        body=body,
        html=html,
        attachments=attachments,
        in_reply_to=in_reply_to,
        references=references,
    )

    raw_message = message.as_bytes()

    if len(raw_message) > MAX_OUTGOING_MESSAGE_SIZE:
        raise MessageTooLargeError()

    ssl_context = ssl.create_default_context()

    ssl_context.minimum_version = (
        ssl.TLSVersion.TLSv1_2
    )

    client = smtplib.SMTP(
        host=SMTP_HOST,
        port=SMTP_PORT,
        timeout=SMTP_TIMEOUT,
    )

    try:
        client.ehlo()

        client.starttls(
            context=ssl_context
        )

        client.ehlo()

        client.login(
            sender,
            password,
        )

        refused = client.sendmail(
            sender,
            recipients,
            raw_message,
        )


        sent_result = {
            "saved": False,
            "folder": None,
            "notice": None,
        }

        try:
            sent_copy = deepcopy(message)

            if bcc:
                sent_copy["Bcc"] = ", ".join(bcc)

            sent_result = save_sent_message(
                email=sender,
                password=password,
                raw_message=sent_copy.as_bytes(),
                message_id=str(message["Message-ID"]),
            )

        except Exception as exc:
            sent_result["notice"] = (
                "Письмо отправлено, но не удалось "
                "сохранить его копию"
            )


        
        return {
            "success": not bool(refused),

            "status": (
                "partial" if refused else "sent"
            ),

            "message_id": str(
                message["Message-ID"]
            ),

            "size": len(raw_message),

            "accepted": [
                address for address in recipients
                if address not in refused
            ],

            "refused": list(refused.keys()),

            "sent_saved": sent_result["saved"],

            "sent_folder": sent_result["folder"],

            "sent_notice": sent_result["notice"],
        }


    finally:
        with suppress(Exception):
            client.quit()

        with suppress(Exception):
            client.close()
