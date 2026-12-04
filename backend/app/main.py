"""O'zbek imo-ishora tili tarjimoni - FastAPI backend.

Ishga tushirish:  uvicorn app.main:app --reload --port 8000   (backend/ papkasidan)
API hujjatlari:   http://localhost:8000/docs
"""
from __future__ import annotations

import inspect
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware

from . import config, db
from .routers import signs, translate
from .services.recognizer import get_recognizer
from .services.seed_loader import ensure_seeded


@asynccontextmanager
async def lifespan(_: FastAPI):
    db.init_db()
    if config.AUTO_SEED:
        ensure_seeded()
    get_recognizer()  # modelni yuklash yoki o'qitish
    yield


_fastapi_kwargs = (
    {"telemetry": {"tracing": False, "metrics": False, "logs": False}}
    if "telemetry" in inspect.signature(FastAPI.__init__).parameters
    else {}
)

app = FastAPI(
    title="O'zbek imo-ishora tili tarjimoni API",
    description="Imo-ishora <-> o'zbek tili ikki tomonlama tarjima, lug'at va model boshqaruvi.",
    version="1.0.0",
    lifespan=lifespan,
    **_fastapi_kwargs,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CORS_ORIGINS,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(GZipMiddleware, minimum_size=1000)

app.include_router(signs.router)
app.include_router(translate.router)


@app.get("/api/health", tags=["Tizim"])
def health():
    return {"status": "ok", "recognizer": config.RECOGNIZER}
