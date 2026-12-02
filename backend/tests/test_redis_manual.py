
import os
import redis

from dotenv import load_dotenv

load_dotenv("/etc/webmail/backend.env")

client = redis.Redis(
    host=os.environ["REDIS_HOST"],
    port=int(os.environ["REDIS_PORT"]),
    username=os.environ["REDIS_USERNAME"],
    password=os.environ["REDIS_PASSWORD"],
    ssl=True,
    ssl_ca_certs=os.environ["REDIS_CA_CERT"],
    ssl_cert_reqs="required",
    ssl_check_hostname=True,
    decode_responses=True,
    socket_connect_timeout=5,
    socket_timeout=5,
)

print("PING:", client.ping())

key = "webmail:test"

client.set(key, "Redis works", ex=60)

print("GET:", client.get(key))
print("TTL:", client.ttl(key))
print("DELETE:", client.delete(key))

client.close()
