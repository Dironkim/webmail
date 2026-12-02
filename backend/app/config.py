
import os

from dotenv import load_dotenv

load_dotenv("/etc/webmail/backend.env")

APP_NAME = "Webmail"
APP_VERSION = "0.2.0"

IMAP_HOST = os.getenv("IMAP_HOST", "mail.vgatu.ru")
IMAP_PORT = int(os.getenv("IMAP_PORT", "993"))

SMTP_HOST = os.getenv("SMTP_HOST", "mail.vgatu.ru")
SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))

CONNECTION_TIMEOUT = 10

REDIS_HOST = os.environ["REDIS_HOST"]
REDIS_PORT = int(os.getenv("REDIS_PORT", "6379"))
REDIS_USERNAME = os.environ["REDIS_USERNAME"]
REDIS_PASSWORD = os.environ["REDIS_PASSWORD"]
REDIS_CA_CERT = os.environ["REDIS_CA_CERT"]

SESSION_ENCRYPTION_KEY = os.environ["SESSION_ENCRYPTION_KEY"]
SESSION_TTL = int(os.getenv("SESSION_TTL", "28800"))
SESSION_COOKIE_NAME = os.getenv(
    "SESSION_COOKIE_NAME", "webmail_session"
)
