
import json
import getpass
import urllib.request
import urllib.error
from http.cookies import SimpleCookie

BASE_URL = "http://127.0.0.1:8000"

email = input("Email: ")
password = getpass.getpass("Password: ")

cookie = None


def request(path, method="GET", data=None):
    global cookie

    headers = {
        "Content-Type": "application/json",
    }

    if cookie:
        headers["Cookie"] = cookie

    body = (
        json.dumps(data).encode()
        if data is not None
        else None
    )

    req = urllib.request.Request(
        BASE_URL + path,
        data=body,
        headers=headers,
        method=method,
    )

    try:
        with urllib.request.urlopen(
            req, timeout=30
        ) as response:

            raw_cookie = response.headers.get("Set-Cookie")

            if raw_cookie and path == "/api/auth/login":
                parsed = SimpleCookie()
                parsed.load(raw_cookie)

                cookie = "; ".join(
                    f"{key}={item.value}"
                    for key, item in parsed.items()
                )

            return response.status, json.load(response)

    except urllib.error.HTTPError as error:
        return error.code, error.read().decode()


status, result = request(
    "/api/auth/login",
    "POST",
    {"email": email, "password": password},
)

print("LOGIN:", status)

if status != 200:
    print(result)
    raise SystemExit(1)

if not cookie:
    raise SystemExit("Session cookie not received")

status, result = request("/api/auth/me")
print("ME:", status, result)

status, result = request("/api/auth/logout", "POST")
print("LOGOUT:", status, result)

status, result = request("/api/auth/me")
print("ME AFTER LOGOUT:", status, result)
