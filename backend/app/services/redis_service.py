
import redis

from app.config import (
    REDIS_HOST,
    REDIS_PORT,
    REDIS_USERNAME,
    REDIS_PASSWORD,
    REDIS_CA_CERT,
)

redis_client = redis.Redis(
    host=REDIS_HOST,
    port=REDIS_PORT,
    username=REDIS_USERNAME,
    password=REDIS_PASSWORD,
    ssl=True,
    ssl_ca_certs=REDIS_CA_CERT,
    ssl_cert_reqs="required",
    ssl_check_hostname=True,
    decode_responses=True,
    socket_connect_timeout=5,
    socket_timeout=5,
    max_connections=30,
)

