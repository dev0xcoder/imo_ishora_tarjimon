"""Backend testlari. Sintetik (sun'iy) landmark ma'lumotlari faqat test uchun ishlatiladi."""
from __future__ import annotations

import math
import os
import random
import tempfile

_tmp = tempfile.mkdtemp()
os.environ["IMO_DATA_DIR"] = _tmp
os.environ["IMO_MODEL_DIR"] = _tmp
os.environ["IMO_DB_PATH"] = os.path.join(_tmp, "test.db")
os.environ["IMO_TTS_ENABLED"] = "0"
os.environ["IMO_AUTO_SEED"] = "0"

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402
from app.services.uzbek_text import (  # noqa: E402
    compose_sentence, cyrillic_to_latin, normalize_key, split_letters, stem_candidates, tokenize,
)


def _pose(t: float):
    return [[0.66, 0.30, 0], [0.80, 0.45, 0], [0.52, 0.45, 0], [0.85, 0.6, 0], [0.47, 0.6, 0],
            [0.83, 0.75, 0], [0.49, 0.75, 0], [0.76, 0.85, 0], [0.56, 0.85, 0]]


def _hand(cx: float, cy: float, spread: float):
    pts = [[cx, cy, 0.0]]
    for f in range(5):
        ang = -math.pi / 2 + (f - 2) * spread
        for j in range(1, 5):
            r = 0.02 * j
            pts.append([cx + r * math.cos(ang), cy + r * math.sin(ang), 0.0])
    return pts


def synth_sign(kind: str, n: int = 30, noise: float = 0.004):
    """kind: 'circle' (o'ng qo'l aylana), 'updown' (yuqoriga-pastga), 'wave' (ikki qo'l chapga-o'ngga)."""
    frames = []
    for i in range(n):
        t = i / (n - 1)
        rnd = lambda: random.uniform(-noise, noise)  # noqa: E731
        if kind == "circle":
            rh = _hand(0.55 + 0.08 * math.cos(2 * math.pi * t) + rnd(), 0.5 + 0.08 * math.sin(2 * math.pi * t) + rnd(), 0.25)
            lh = None
        elif kind == "updown":
            rh = _hand(0.6 + rnd(), 0.65 - 0.3 * t + rnd(), 0.05)
            lh = None
        else:
            rh = _hand(0.55 + 0.1 * math.sin(4 * math.pi * t) + rnd(), 0.4 + rnd(), 0.3)
            lh = _hand(0.78 - 0.1 * math.sin(4 * math.pi * t) + rnd(), 0.4 + rnd(), 0.3)
        frames.append({"t": i * 33, "pose": _pose(t), "lh": lh, "rh": rh, "face": [0.0] * 14, "head": [0, 0, 0]})
    return frames


client_ctx = TestClient(app)


def test_text_processing():
    assert normalize_key("Assalomu  alaykum, YAXSHIMISIZ?") == "assalomu alaykum yaxshimisiz"
    assert normalize_key("Oʻzbekiston") == "o'zbekiston"
    assert cyrillic_to_latin("Ўзбекистон") == "O'zbekiston"
    assert cyrillic_to_latin("ёшлар") == "yoshlar"
    assert split_letters("o'g'il") == ["o'", "g'", "i", "l"]
    assert split_letters("choshgoh") == ["ch", "o", "sh", "g", "o", "h"]
    assert "yaxshi" in stem_candidates("yaxshimisiz")
    assert "kitob" in stem_candidates("kitoblarimizni")
    assert tokenize("Salom! Qalaysiz?") == ["salom", "qalaysiz"]
    assert compose_sentence(["salom", "do'st"]) == "Salom do'st."


def test_full_flow():
    with client_ctx as c:
        assert c.get("/api/health").json()["status"] == "ok"
        assert c.post("/api/recognize", json={"frames": synth_sign("circle")}).json()["status"] == "no_model"

        ids = {}
        for word, kind in [("Assalomu alaykum", "wave"), ("Yaxshi", "circle"), ("Rahmat", "updown")]:
            r = c.post("/api/signs", json={"word": word, "category": "ibora" if " " in word else "soz"})
            assert r.status_code == 201, r.text
            ids[kind] = r.json()["id"]
            for _ in range(5):
                r = c.post(f"/api/signs/{ids[kind]}/samples", json={"frames": synth_sign(kind), "fps": 30})
                assert r.status_code == 201, r.text

        # Takroriy so'z
        assert c.post("/api/signs", json={"word": "yaxshi"}).status_code == 409

        st = c.get("/api/model/status").json()
        assert st["trained"] and st["num_signs"] == 3 and st["loo_accuracy"] == 1.0

        # Tanib olish
        for kind in ("wave", "circle", "updown"):
            res = c.post("/api/recognize", json={"frames": synth_sign(kind)}).json()
            assert res["status"] == "recognized", res
            assert res["sign_id"] == ids[kind]

        # Noma'lum harakat (qo'l butunlay boshqa joyda va boshqa shaklda)
        weird = []
        for i in range(30):
            weird.append({"pose": _pose(0), "lh": _hand(0.95, 0.15 + 0.01 * i, 1.2), "rh": _hand(0.3, 0.9, 1.2)})
        res = c.post("/api/recognize", json={"frames": weird}).json()
        assert res["status"] == "unknown", res

        # Qo'lsiz kadrlar
        res = c.post("/api/recognize", json={"frames": [{"pose": _pose(0)}] * 10}).json()
        assert res["status"] == "no_hands"

        # Matndan imo-ishoraga
        tr = c.post("/api/translate/text", json={"text": "Assalomu alaykum, yaxshimisiz? Toshkent"}).json()
        types = [(it["type"], it["text"]) for it in tr["items"]]
        assert types[0] == ("sign", "assalomu alaykum")
        assert tr["items"][1]["type"] == "sign" and tr["items"][1]["match"] == "stem"
        assert tr["items"][2]["type"] == "unknown"

        anim = c.get(f"/api/signs/{ids['circle']}/animation").json()
        assert len(anim["frames"]) == 30

        # Tarix
        hist = c.get("/api/history").json()
        assert hist and hist[0]["direction"] == "text_to_sign"

        # Eksport / import
        exp = c.get("/api/dataset/export").json()
        assert exp["format"] == "uzsl-dataset" and len(exp["signs"]) == 3

        # O'chirish
        assert c.delete(f"/api/signs/{ids['updown']}").status_code == 204
        assert c.get("/api/model/status").json()["num_signs"] == 2

        # Tozalab, o'rnatilgan 119 ta o'zbek imo-ishora bazasini tekshirish
        for s in c.get("/api/signs").json():
            c.delete(f"/api/signs/{s['id']}")

        res_seed = c.post("/api/dataset/restore-defaults").json()
        assert res_seed["seeded"] and res_seed["added_signs"] >= 115
        st2 = c.get("/api/model/status").json()
        assert st2["trained"] and st2["num_word_signs"] >= 85 and st2["num_dactyl_signs"] == 29
        assert st2["loo_accuracy"] >= 0.90, st2

        # So'z va iboralarni tanib olish (UzSLR-50 + UzbOI)
        signs_by_word = {s["word"]: s["id"] for s in c.get("/api/signs").json()}
        for target_word in ("Assalomu alaykum", "Salom", "Yaxshi", "Rahmat", "Kitob", "Yordam"):
            anim_frames = c.get(f"/api/signs/{signs_by_word[target_word]}/animation").json()["frames"]
            pred = c.post("/api/recognize", json={"frames": anim_frames, "mode": "words"}).json()
            assert pred["status"] == "recognized" and pred["word"] == target_word, (target_word, pred)

        # Daktil harflarini tanib olish (kamerada joylashuv siljiganda ham!)
        for letter in ("A", "B", "O'", "G'", "Sh"):
            anim_frames = c.get(f"/api/signs/{signs_by_word[letter]}/animation").json()["frames"]
            shifted = [
                {
                    **f,
                    "rh": [[p[0] + 0.22, p[1] - 0.14, 0.0] for p in f["rh"]] if f["rh"] else None,
                }
                for f in anim_frames
            ]
            pred_d = c.post("/api/recognize", json={"frames": shifted, "mode": "dactyl"}).json()
            assert pred_d["status"] == "recognized" and pred_d["word"] == letter, (letter, pred_d)

        # Matndan 3D imo-ishoraga 100% qamrov (ibora + o'zak + sinonim + daktil)
        tr_full = c.post(
            "/api/translate/text",
            json={"text": "Assalomu alaykum, qalaysiz? Mening ismim Sardor, Toshkentdanman!"},
        ).json()
        assert tr_full["coverage"] == 1.0, tr_full
        assert tr_full["items"][0]["word"] == "Assalomu alaykum"
        assert any(it["type"] == "fingerspell" for it in tr_full["items"])

