"""O'zbek imo-ishora tili tarjimoni - FastAPI backend.

Ishga tushirish:  uvicorn app.main:app --reload --port 8000   (backend/ papkasidan)
API hujjatlari:   http://localhost:8000/docs
"""
from __future__ import annotations

import inspect
import mimetypes
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse

# Minimal Linux konteynerlarida .wasm va .glb MIME turlari aniq ko'rsatilishi shart
mimetypes.add_type("application/wasm", ".wasm")
mimetypes.add_type("model/gltf-binary", ".glb")
mimetypes.add_type("application/javascript", ".mjs")

from . import config, db
from .routers import signs, translate
from .services.recognizer import get_recognizer
from .services.seed_loader import ensure_seeded


@asynccontextmanager
async def lifespan(_: FastAPI):
    db.init_db()
    seeded_new = False
    if config.AUTO_SEED:
        res = ensure_seeded()
        seeded_new = bool(res.get("added_signs") or res.get("added_samples"))
    rec = get_recognizer()  # modelni yuklash yoki o'qitish
    if seeded_new:
        rec.train()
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


if config.STATIC_DIR and (config.STATIC_DIR / "index.html").is_file():
    _STATIC_ROOT = config.STATIC_DIR
    _INDEX_HTML = _STATIC_ROOT / "index.html"
    _ASSET_EXTS = {
        ".js", ".mjs", ".css", ".wasm", ".glb", ".gltf", ".task",
        ".svg", ".png", ".jpg", ".jpeg", ".webp", ".ico", ".json", ".map", ".woff2",
    }

    @app.api_route("/{full_path:path}", methods=["GET", "HEAD"], include_in_schema=False)
    def serve_spa(full_path: str):
        clean = full_path.lstrip("/")
        if clean == "api" or clean.startswith("api/"):
            raise HTTPException(status_code=404, detail="Topilmadi")

        if clean:
            candidate = (_STATIC_ROOT / clean).resolve()
            if (
                candidate != _STATIC_ROOT
                and _STATIC_ROOT in candidate.parents
                and candidate.is_file()
            ):
                headers = {}
                if clean.startswith("assets/"):
                    headers["Cache-Control"] = "public, max-age=31536000, immutable"
                elif clean.startswith(("models/", "mediapipe/")):
                    headers["Cache-Control"] = "public, max-age=86400"
                return FileResponse(candidate, headers=headers)

            # Mavjud bo'lmagan statik fayl (masalan, lokal MediaPipe .task) uchun HTML emas 404 qaytarish
            if "." in clean.rsplit("/", 1)[-1]:
                ext = "." + clean.rsplit(".", 1)[-1].lower()
                if ext in _ASSET_EXTS:
                    raise HTTPException(status_code=404, detail="Fayl topilmadi")

        return FileResponse(_INDEX_HTML, headers={"Cache-Control": "no-cache"})
