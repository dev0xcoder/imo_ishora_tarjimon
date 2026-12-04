"""Tarjima, tanib olish, model, tarix, TTS va dataset eksport/import API'lari."""
from __future__ import annotations

import io

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import Response, StreamingResponse

from .. import db
from ..schemas import CATEGORIES, ComposeRequest, HistoryCreate, RecognizeRequest, TextTranslateRequest
from ..services import recognizer as rec_service
from ..services.seed_loader import load_seed_into_db
from ..services.text_to_sign import translate_text
from ..services.tts_service import TTSUnavailable, synthesize
from ..services.uzbek_text import compose_sentence, normalize_key

router = APIRouter(prefix="/api", tags=["Tarjima"])


# ------------------------------------------------------------ imo-ishora -> matn
@router.post("/recognize")
def recognize(body: RecognizeRequest):
    return rec_service.get_recognizer().predict(body.frames, mode=body.mode)


@router.post("/compose")
def compose(body: ComposeRequest):
    return {"text": compose_sentence(body.words)}


# ------------------------------------------------------------ matn -> imo-ishora
@router.post("/translate/text")
def translate(body: TextTranslateRequest):
    result = translate_text(body.text)
    if body.save_history and result["items"]:
        out = " ".join(
            it.get("word", it["text"]) if it["type"] == "sign" else (f"[{it['text']}]" if it["type"] == "fingerspell" else f"?{it['text']}")
            for it in result["items"]
        )
        db.add_history("text_to_sign", body.text, out, {"coverage": result["coverage"]})
    return result


# ------------------------------------------------------------ model
@router.get("/model/status")
def model_status():
    r = rec_service.get_recognizer()
    return {**r.status(), "stale": rec_service.is_stale()}


@router.post("/model/train")
def model_train():
    r = rec_service.get_recognizer()
    try:
        report = r.train()
    except RuntimeError as e:
        raise HTTPException(400, str(e)) from e
    return report.to_dict()


# ------------------------------------------------------------ tarix
@router.get("/history")
def history(limit: int = Query(50, ge=1, le=500), direction: str | None = None):
    return db.list_history(limit, direction)


@router.post("/history", status_code=201)
def add_history(body: HistoryCreate):
    return db.add_history(body.direction, body.input, body.output, body.meta)


@router.delete("/history/{history_id}", status_code=204)
def delete_history(history_id: int):
    db.delete_history(history_id)


@router.delete("/history", status_code=204)
def clear_history():
    db.delete_history(None)


# ------------------------------------------------------------ TTS
@router.get("/tts")
async def tts(text: str = Query(..., min_length=1, max_length=1000), voice: str | None = None, rate: str = "+0%"):
    try:
        audio = await synthesize(text, voice, rate)
    except TTSUnavailable as e:
        raise HTTPException(503, str(e)) from e
    return StreamingResponse(io.BytesIO(audio), media_type="audio/mpeg")


# ------------------------------------------------------------ dataset
@router.get("/dataset/export")
def export_dataset():
    import json

    signs = db.list_signs()
    data = {"format": "uzsl-dataset", "version": 1, "signs": []}
    for s in signs:
        samples = db.all_samples_with_frames(s["id"])
        data["signs"].append({
            "word": s["word"], "category": s["category"], "description": s["description"],
            "verified": bool(s["verified"]), "source": s["source"],
            "samples": [{"fps": m["fps"], "frames": m["frames"]} for m in samples],
        })
    body = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    return Response(body, media_type="application/json",
                    headers={"Content-Disposition": "attachment; filename=uzsl_dataset.json"})


@router.post("/dataset/import")
def import_dataset(payload: dict):
    if payload.get("format") != "uzsl-dataset":
        raise HTTPException(400, "Noto'g'ri fayl formati (uzsl-dataset kutilgan)")
    added_signs, added_samples = 0, 0
    for s in payload.get("signs", []):
        norm = normalize_key(s.get("word", ""))
        if not norm:
            continue
        existing = db.get_sign_by_normalized(norm)
        if not existing:
            cat = s.get("category", "soz")
            existing = db.create_sign(s["word"], norm, cat if cat in CATEGORIES else "soz",
                                      s.get("description", ""), bool(s.get("verified")), s.get("source", ""))
            added_signs += 1
        for m in s.get("samples", []):
            frames = m.get("frames") or []
            if len(frames) >= 3:
                db.add_sample(existing["id"], frames, float(m.get("fps", 30)), "")
                added_samples += 1
    rec_service.mark_dataset_changed()
    return {"added_signs": added_signs, "added_samples": added_samples}


@router.post("/dataset/restore-defaults")
def restore_defaults():
    res = load_seed_into_db()
    rec_service.mark_dataset_changed()
    return res
