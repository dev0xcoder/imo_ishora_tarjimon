"""Ilova sozlamalari. Muhit o'zgaruvchilari orqali o'zgartirish mumkin."""
from __future__ import annotations

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
_vol = os.getenv("RAILWAY_VOLUME_MOUNT_PATH", "").strip()
_default_data = Path(_vol) / "data" if _vol else BASE_DIR / "data"
_default_model = Path(_vol) / "models" if _vol else BASE_DIR / "models"

DATA_DIR = Path(os.getenv("IMO_DATA_DIR", _default_data))
MODEL_DIR = Path(os.getenv("IMO_MODEL_DIR", _default_model))
DB_PATH = Path(os.getenv("IMO_DB_PATH", DATA_DIR / "imo_ishora.db"))

# Yig'ilgan frontend (All-in-One production deploy uchun, masalan Railway Docker)
_static_env = os.getenv("IMO_STATIC_DIR", "").strip()
STATIC_DIR = Path(_static_env).resolve() if _static_env else None

DATA_DIR.mkdir(parents=True, exist_ok=True)
MODEL_DIR.mkdir(parents=True, exist_ok=True)

# Frontend manzillari (CORS)
_cors_list = [
    origin.strip()
    for origin in os.getenv(
        "IMO_CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173",
    ).split(",")
    if origin.strip()
]
_railway_domain = os.getenv("RAILWAY_PUBLIC_DOMAIN", "").strip()
if _railway_domain:
    _cors_list.append(f"https://{_railway_domain}")
CORS_ORIGINS = _cors_list

# Tanib olish modeli: "knn" (standart, kam ma'lumot bilan ishlaydi) yoki "torch" (ml/ papkasida o'qitilgan GRU)
RECOGNIZER = os.getenv("IMO_RECOGNIZER", "knn")

# Har bir namuna qo'shilganda modelni avtomatik qayta o'qitish
AUTO_TRAIN = os.getenv("IMO_AUTO_TRAIN", "1") == "1"

# Baza bo'sh bo'lganda o'rnatilgan o'zbek imo-ishora datasetini avtomatik yuklash
AUTO_SEED = os.getenv("IMO_AUTO_SEED", "1") == "1"

# Ketma-ketlik uzunligi (har bir imo-ishora shu songa qayta namunalanadi)
SEQ_LEN = int(os.getenv("IMO_SEQ_LEN", "20"))

# Bitta imo-ishora uchun tavsiya etilgan minimal namunalar soni
MIN_SAMPLES_RECOMMENDED = 5

# O'zbekcha TTS ovozi (edge-tts orqali Microsoft neyron ovozlari)
TTS_VOICE = os.getenv("IMO_TTS_VOICE", "uz-UZ-MadinaNeural")
TTS_ENABLED = os.getenv("IMO_TTS_ENABLED", "1") == "1"
