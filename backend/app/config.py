"""Ilova sozlamalari. Muhit o'zgaruvchilari orqali o'zgartirish mumkin."""
from __future__ import annotations

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = Path(os.getenv("IMO_DATA_DIR", BASE_DIR / "data"))
MODEL_DIR = Path(os.getenv("IMO_MODEL_DIR", BASE_DIR / "models"))
DB_PATH = Path(os.getenv("IMO_DB_PATH", DATA_DIR / "imo_ishora.db"))

DATA_DIR.mkdir(parents=True, exist_ok=True)
MODEL_DIR.mkdir(parents=True, exist_ok=True)

# Frontend manzillari (CORS)
CORS_ORIGINS = os.getenv(
    "IMO_CORS_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173",
).split(",")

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
