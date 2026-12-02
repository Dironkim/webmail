import os

IMAP_HOST = os.getenv("IMAP_HOST", "mail.vgatu.ru")
IMAP_PORT = int(os.getenv("IMAP_PORT", "993"))

SMTP_HOST = os.getenv("SMTP_HOST", "mail.vgatu.ru")
SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))

CONNECTION_TIMEOUT = 10

APP_NAME = "Webmail"
APP_VERSION = "0.1.0"
