from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.database import init_db
from app.routers.admin import router as admin_router
from app.routers.alerts import router as alerts_router
from app.routers.auth import router as auth_router
from app.routers.monitoring import router as monitoring_router
from app.routers.predictions import router as predictions_router
from app.routers.rescue_authority import router as rescue_router
from app.routers.services import router as services_router


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="DisasterShield-AI Backend",
    description="Free, local FastAPI + SQLite backend for DisasterShield-AI",
    version="0.3.0",
    lifespan=lifespan,
)

# Allow the Next.js frontend to call this API
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_origin_regex=r"^http://(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+):3000$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(services_router)
app.include_router(admin_router)
app.include_router(rescue_router)
app.include_router(monitoring_router)
app.include_router(predictions_router)
app.include_router(alerts_router)


@app.get("/")
def read_root():
    return {
        "project": "DisasterShield-AI",
        "status": "running",
        "message": "FastAPI + SQLite backend is running!",
    }


@app.get("/health")
def health_check():
    return {"status": "ok", "database": "sqlite"}
