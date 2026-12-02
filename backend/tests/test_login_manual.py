
import json
import getpass
import urllib.request
import urllib.error

email = input("Email: ")
password = getpass.getpass("Password: ")

data = json.dumps({
    "email": email,
    "password": password
}).encode("utf-8")

request = urllib.request.Request(
    "http://127.0.0.1:8000/api/auth/login",
    data=data,
    headers={"Content-Type": "application/json"},
    method="POST",
)

try:
    with urllib.request.urlopen(request, timeout=30) as response:
        result = json.load(response)
        print(json.dumps(
            result,
            ensure_ascii=False,
            indent=2
        ))

except urllib.error.HTTPError as error:
    print("HTTP error:", error.code)
    print(error.read().decode("utf-8"))

except urllib.error.URLError as error:
    print("Connection error:", error.reason)

