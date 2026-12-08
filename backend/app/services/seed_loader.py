"""O'rnatilgan O'zbek imo-ishora tili (UzSL) boshlang'ich bazasini SQLite'ga yuklash."""
from __future__ import annotations

import gzip
import json
from pathlib import Path

from .. import db
from ..schemas import CATEGORIES
from .uzbek_text import normalize_key

SEED_FILE = Path(__file__).resolve().parents[1] / "seed_data" / "uzsl_seed.json.gz"


def ensure_seeded() -> dict:
    """Baza bo'sh bo'lsa yoki seed faylida yangi rasmiy ishoralar paydo bo'lsa, faqat yetishmayotganlarini qo'shadi."""
    if not SEED_FILE.exists():
        existing = db.list_signs()
        total_samples = sum(s.get("sample_count", 0) for s in existing)
        return {"seeded": False, "existing_signs": len(existing), "existing_samples": total_samples}

    existing = db.list_signs()
    existing_with_samples = {
        s["normalized"] for s in existing if (s.get("sample_count") or 0) > 0
    }
    total_samples = sum(s.get("sample_count", 0) for s in existing)

    if total_samples >= 50:
        # Mavjud bazada (masalan Railway /data Volume) faqat yangi seed ishoralari bormi-yo'qligini tekshiramiz
        with gzip.open(SEED_FILE, "rb") as gz:
            payload = json.loads(gz.read().decode("utf-8"))
        seed_norms = {
            normalize_key(item.get("word", ""))
            for item in payload.get("signs", [])
            if item.get("word")
        }
        missing = [n for n in seed_norms if n and n not in existing_with_samples]
        if not missing:
            return {"seeded": False, "existing_signs": len(existing), "existing_samples": total_samples}

    return load_seed_into_db()


def load_seed_into_db() -> dict:
    if not SEED_FILE.exists():
        return {"seeded": False, "added_signs": 0, "added_samples": 0}

    with gzip.open(SEED_FILE, "rb") as gz:
        payload = json.loads(gz.read().decode("utf-8"))

    existing_map = {s["normalized"]: s for s in db.list_signs()}
    added_signs = 0
    added_samples = 0
    now = db.now_iso()

    with db.get_conn() as conn:
        for item in payload.get("signs", []):
            word = item.get("word", "").strip()
            norm = normalize_key(word)
            if not norm:
                continue
            if norm in existing_map:
                sign_id = existing_map[norm]["id"]
                cur_count = existing_map[norm]["sample_count"]
                if cur_count > 0:
                    continue
            else:
                cat = item.get("category", "soz")
                if cat not in CATEGORIES:
                    cat = "soz"
                cur = conn.execute(
                    "INSERT INTO signs (word, normalized, category, description, verified, source, created_at) "
                    "VALUES (?, ?, ?, ?, ?, ?, ?)",
                    (
                        word,
                        norm,
                        cat,
                        item.get("description", ""),
                        int(bool(item.get("verified", True))),
                        item.get("source", ""),
                        now,
                    ),
                )
                sign_id = cur.lastrowid
                existing_map[norm] = {"id": sign_id, "sample_count": len(item.get("samples", []))}
                added_signs += 1

            for m in item.get("samples", []):
                frames = m.get("frames") or []
                if len(frames) >= 3:
                    conn.execute(
                        "INSERT INTO samples (sign_id, frames, fps, frame_count, signer, created_at) "
                        "VALUES (?, ?, ?, ?, ?, ?)",
                        (
                            sign_id,
                            json.dumps(frames, separators=(",", ":")),
                            float(m.get("fps", 28.0)),
                            len(frames),
                            "uzsl-seed",
                            now,
                        ),
                    )
                    added_samples += 1

    return {"seeded": True, "added_signs": added_signs, "added_samples": added_samples}
