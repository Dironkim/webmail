
from fastapi import FastAPI

from app.config import APP_NAME, APP_VERSION
from app.api.auth import router as auth_router


app = FastAPI(
    title=APP_NAME,
    version=APP_VERSION,
)

app.include_router(auth_router)


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "service": APP_NAME,
        "version": APP_VERSION,
    }

