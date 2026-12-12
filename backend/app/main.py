from app.api import send
from fastapi import FastAPI

from app.config import APP_NAME, APP_VERSION
from app.api.auth import router as auth_router
from app.api.folders import router as folders_router
from app.api.messages import router as messages_router
from app.api.message_actions import router as actions_router

app = FastAPI(
    title=APP_NAME,
    version=APP_VERSION,
)

app.include_router(auth_router)
app.include_router(folders_router)
app.include_router(actions_router)
app.include_router(messages_router)
app.include_router(send.router)

@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "service": APP_NAME,
        "version": APP_VERSION,
    }
