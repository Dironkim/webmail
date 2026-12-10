import os

MIB = 1024 * 1024

def limit(name, default):
    value = int(os.getenv(name, str(default)))
    if value <= 0:
        raise ValueError(f'{name} must be positive')
    return value * MIB

MAX_INCOMING_MESSAGE_SIZE = limit('MAX_INCOMING_MESSAGE_MB', 100)
MAX_OUTGOING_MESSAGE_SIZE = limit('MAX_OUTGOING_MESSAGE_MB', 25)
MAX_ATTACHMENT_SIZE = limit('MAX_ATTACHMENT_MB', 25)
MAX_HTML_BODY_SIZE = limit('MAX_HTML_BODY_MB', 5)
MAX_TEXT_BODY_SIZE = limit('MAX_TEXT_BODY_MB', 5)
MAX_INLINE_IMAGE_SIZE = limit('MAX_INLINE_IMAGE_MB', 5)
MAX_INLINE_IMAGES_TOTAL_SIZE = limit('MAX_INLINE_IMAGES_TOTAL_MB', 10)
IMAP_FETCH_CHUNK_SIZE = 256 * 1024

# Outgoing attachment limits

MAX_OUTGOING_ATTACHMENTS_SIZE = int(
    os.getenv("MAX_OUTGOING_ATTACHMENTS_MB", "18")
) * MIB

MAX_OUTGOING_ATTACHMENTS_COUNT = int(
    os.getenv("MAX_OUTGOING_ATTACHMENTS_COUNT", "50")
)