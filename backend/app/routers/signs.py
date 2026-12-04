"""Lug'at (imo-ishoralar) va namunalar bilan ishlash API'si."""
from __future__ import annotations

import numpy as np
from fastapi import APIRouter, HTTPException, Query

from .. import config, db
from ..schemas import CATEGORIES, SampleCreate, SignCreate, SignUpdate
from ..services.features import sequence_vector
from ..services.recognizer import mark_dataset_changed
from ..services.uzbek_text import normalize_key

router = APIRouter(prefix="/api", tags=["Lug'at"])

# Yozib olish uchun tavsiya etilgan boshlang'ich so'zlar ro'yxati (faqat so'zlar, imo-ishora emas!).
# Imo-ishoralarning o'zi o'zbek imo-ishora tili mutaxassisi yoki kar foydalanuvchilar tomonidan yozib olinishi kerak.
STARTER_WORDS = [
    {"word": "Assalomu alaykum", "category": "ibora"},
    {"word": "Vaalaykum assalom", "category": "ibora"},
    {"word": "Rahmat", "category": "soz"},
    {"word": "Kechirasiz", "category": "soz"},
    {"word": "Xayr", "category": "soz"},
    {"word": "Ha", "category": "soz"},
    {"word": "Yo'q", "category": "soz"},
    {"word": "Men", "category": "soz"},
    {"word": "Sen", "category": "soz"},
    {"word": "Siz", "category": "soz"},
    {"word": "Yaxshi", "category": "soz"},
    {"word": "Yomon", "category": "soz"},
    {"word": "Yordam", "category": "soz"},
    {"word": "Ism", "category": "soz"},
    {"word": "Qanday", "category": "savol"},
    {"word": "Nima", "category": "savol"},
    {"word": "Qayerda", "category": "savol"},
    {"word": "Qachon", "category": "savol"},
    {"word": "Suv", "category": "soz"},
    {"word": "Ovqat", "category": "soz"},
    {"word": "Uy", "category": "soz"},
    {"word": "Shifokor", "category": "soz"},
    {"word": "Kasalxona", "category": "soz"},
    {"word": "Oila", "category": "soz"},
    {"word": "Do'st", "category": "soz"},
    {"word": "Bugun", "category": "soz"},
    {"word": "Ertaga", "category": "soz"},
    {"word": "Tushunmadim", "category": "soz"},
    {"word": "Sevaman", "category": "soz"},
    {"word": "Kar", "category": "soz"},
]


@router.get("/categories")
def categories():
    labels = {"soz": "So'z", "ibora": "Ibora", "harf": "Harf (daktil)", "raqam": "Raqam", "savol": "Savol so'zi", "boshqa": "Boshqa"}
    return [{"id": c, "label": labels[c]} for c in CATEGORIES]


@router.get("/starter-words")
def starter_words():
    existing = {s["normalized"]: s for s in db.list_signs()}
    out = []
    for w in STARTER_WORDS:
        s = existing.get(normalize_key(w["word"]))
        out.append({**w, "sign_id": s["id"] if s else None, "sample_count": s["sample_count"] if s else 0})
    return out


@router.get("/signs")
def list_signs(q: str | None = Query(None, max_length=100), category: str | None = None):
    return db.list_signs(q=normalize_key(q) if q else None, category=category)


@router.post("/signs", status_code=201)
def create_sign(body: SignCreate):
    if body.category not in CATEGORIES:
        raise HTTPException(400, "Noto'g'ri toifa")
    norm = normalize_key(body.word)
    if not norm:
        raise HTTPException(400, "So'z bo'sh bo'lmasligi kerak")
    if db.get_sign_by_normalized(norm):
        raise HTTPException(409, f"'{body.word}' lug'atda allaqachon mavjud")
    return db.create_sign(body.word.strip(), norm, body.category, body.description, body.verified, body.source)


def _require_sign(sign_id: int) -> dict:
    s = db.get_sign(sign_id)
    if not s:
        raise HTTPException(404, "Imo-ishora topilmadi")
    return s


@router.get("/signs/{sign_id}")
def get_sign(sign_id: int):
    s = _require_sign(sign_id)
    s["samples"] = db.list_samples(sign_id)
    return s


@router.patch("/signs/{sign_id}")
def update_sign(sign_id: int, body: SignUpdate):
    _require_sign(sign_id)
    fields = body.model_dump(exclude_none=True)
    if "category" in fields and fields["category"] not in CATEGORIES:
        raise HTTPException(400, "Noto'g'ri toifa")
    if "word" in fields:
        norm = normalize_key(fields["word"])
        other = db.get_sign_by_normalized(norm)
        if other and other["id"] != sign_id:
            raise HTTPException(409, "Bu so'z lug'atda allaqachon mavjud")
        fields["normalized"] = norm
    if "verified" in fields:
        fields["verified"] = int(fields["verified"])
    updated = db.update_sign(sign_id, fields)
    if "word" in fields:
        mark_dataset_changed()
    return updated


@router.delete("/signs/{sign_id}", status_code=204)
def delete_sign(sign_id: int):
    _require_sign(sign_id)
    db.delete_sign(sign_id)
    mark_dataset_changed()


@router.get("/signs/{sign_id}/samples")
def list_samples(sign_id: int):
    _require_sign(sign_id)
    return db.list_samples(sign_id)


@router.post("/signs/{sign_id}/samples", status_code=201)
def add_sample(sign_id: int, body: SampleCreate):
    _require_sign(sign_id)
    hands = sum(1 for f in body.frames if f.get("lh") is not None or f.get("rh") is not None)
    if hands < 3:
        raise HTTPException(400, "Namunada qo'l harakati aniqlanmadi. Qo'llaringiz kamerada ko'rinib tursin.")
    sample = db.add_sample(sign_id, body.frames, body.fps, body.signer)
    mark_dataset_changed()
    return sample


@router.get("/samples/{sample_id}")
def get_sample(sample_id: int):
    s = db.get_sample(sample_id)
    if not s:
        raise HTTPException(404, "Namuna topilmadi")
    return s


@router.delete("/samples/{sample_id}", status_code=204)
def delete_sample(sample_id: int):
    if not db.get_sample(sample_id):
        raise HTTPException(404, "Namuna topilmadi")
    db.delete_sample(sample_id)
    mark_dataset_changed()


@router.get("/signs/{sign_id}/animation")
def sign_animation(sign_id: int):
    """Avatar uchun imo-ishoraning eng xarakterli namunasi (mos yozuv yoki medoid)."""
    s = _require_sign(sign_id)
    samples = db.all_samples_with_frames(sign_id)
    if not samples:
        raise HTTPException(404, "Bu imo-ishora uchun hali namuna yozib olinmagan")
    chosen = None
    if s.get("reference_sample_id"):
        chosen = next((m for m in samples if m["id"] == s["reference_sample_id"]), None)
    if chosen is None:
        if len(samples) <= 2:
            chosen = samples[0]
        else:
            V = np.stack([sequence_vector(m["frames"], config.SEQ_LEN) for m in samples])
            dsum = np.sqrt(((V[:, None, :] - V[None, :, :]) ** 2).mean(-1)).sum(1)
            chosen = samples[int(np.argmin(dsum))]
    return {
        "sign_id": sign_id,
        "word": s["word"],
        "verified": bool(s["verified"]),
        "sample_id": chosen["id"],
        "fps": chosen["fps"],
        "frames": chosen["frames"],
    }
