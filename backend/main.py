from fastapi import FastAPI

app = FastAPI(
    title="Corporate Webmail",
    version="0.0.1"
)


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "service": "webmail",
        "version": "0.0.1"
    }
