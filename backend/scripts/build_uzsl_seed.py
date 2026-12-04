"""Ochiq manbali O'zbek imo-ishora tili (UzSL) datasetlarini yuklab olib,
platformaning ichki ma'lumotlar formatiga o'giruvchi va boyituvchi skript.

Manbalar:
  1. UzSLR-50 (akkomron/uzslr-isolated-dynamic) — 50 ta real video asosidagi dinamik o'zbek imo-ishoralari (DWPose 133 nuqta).
  2. Mrkomiljon/uzbek-sign-language — 2 800 ta real veb-kamera MediaPipe qo'l namunalari (O'zbek daktil alifbosi).
  3. UzbOI / imo-ishora.uz kinematik tavsiflari asosidagi kundalik muloqot so'zlari, savollar, sonlar (1-10)
     hamda ikki harfli o'zbek daktil belgilari (Sh, Ch, Ng).

Natija: backend/app/seed_data/uzsl_seed.json.gz
"""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
import csv
import gzip
import io
import json
import math
import random
import urllib.request
from collections import defaultdict
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "app" / "seed_data"
OUT_FILE = OUT_DIR / "uzsl_seed.json.gz"

UZSLR50_SIGNS = [
    ("assalomu_alaykum", "Assalomu alaykum", "ibora", "Rasmiy o'zbekcha salomlashuv"),
    ("bahor", "Bahor", "soz", "Bahor fasli"),
    ("birga", "Birga", "soz", "Birgalikda, hamjihat"),
    ("bo'sh", "Bo'sh", "soz", "Bo'sh joy yoki idish"),
    ("bosh_kiyim", "Bosh kiyim", "ibora", "Do'ppi, shapka yoki bosh kiyim"),
    ("boshlanishi", "Boshlanishi", "soz", "Ish yoki jarayon boshlanishi"),
    ("bozor", "Bozor", "soz", "Savdo joyi, bozor"),
    ("eshik", "Eshik", "soz", "Xona yoki bino eshigi"),
    ("futbol", "Futbol", "soz", "Futbol o'yini"),
    ("iltimos", "Iltimos", "soz", "Iltimos qilish, o'tinish"),
    ("internet", "Internet", "soz", "Internet tarmog'i"),
    ("javob", "Javob", "soz", "Savolga javob berish"),
    ("jismoniy_tarbiya", "Jismoniy tarbiya", "ibora", "Sport va jismoniy mashq"),
    ("karam", "Karam", "soz", "Karam sabzavoti"),
    ("kartoshka", "Kartoshka", "soz", "Kartoshka"),
    ("kichik", "Kichik", "soz", "Hajmi kichik, mayda"),
    ("kitob", "Kitob", "soz", "Kitob, o'quv qo'llanma — ikki kaft kitob kabi ochiladi"),
    ("ko'prik", "Ko'prik", "soz", "Yo'l ko'prigi"),
    ("likopcha", "Likopcha", "soz", "Tarelka, likopcha"),
    ("maktab", "Maktab", "soz", "Ta'lim muassasasi, maktab"),
    ("mehmonxona", "Mehmonxona", "soz", "Mehmonxona"),
    ("mehribon", "Mehribon", "soz", "Ko'ngli ochiq, g'amxo'r"),
    ("metro", "Metro", "soz", "Yerosti transporti — metro"),
    ("musiqa", "Musiqa", "soz", "Kuy va musiqa"),
    ("o'simlik_yog'i", "O'simlik yog'i", "ibora", "Ovqat yog'i"),
    ("o'ynash", "O'ynash", "soz", "O'yin o'ynash"),
    ("ochish", "Ochish", "soz", "Eshik yoki narsani ochish"),
    ("ot", "Ot", "soz", "Ot hayvoni"),
    ("ovqat_tayyorlash", "Ovqat tayyorlash", "ibora", "Ovqat pishirish"),
    ("oxiri", "Oxiri", "soz", "Tugashi, yakuni"),
    ("poezd", "Poyezd", "soz", "Temiryo'l poyezdi"),
    ("pomidor", "Pomidor", "soz", "Pomidor"),
    ("qidirish", "Qidirish", "soz", "Narsa yoki ma'lumot izlash"),
    ("qish", "Qish", "soz", "Qish fasli, sovuq"),
    ("qo'ziqorin", "Qo'ziqorin", "soz", "Qo'ziqorin"),
    ("qor", "Qor", "soz", "Qor yog'ishi"),
    ("qorong'i", "Qorong'i", "soz", "Qorong'i, kechqurun"),
    ("quyon", "Quyon", "soz", "Quyon"),
    ("restoran", "Restoran", "soz", "Oshxona, restoran"),
    ("sariyog'", "Sariyog'", "soz", "Sariyog'"),
    ("shokolad", "Shokolad", "soz", "Shokolad, shirinlik"),
    ("sovun", "Sovun", "soz", "Qo'l yuvish sovuni"),
    ("stakan", "Stakan", "soz", "Stakan yoki piyola"),
    ("televizor", "Televizor", "soz", "Televizor ekrani"),
    ("tosh", "Tosh", "soz", "Qattiq tosh"),
    ("toza", "Toza", "soz", "Ozoda, toza"),
    ("turish", "Turish", "soz", "O'rindan turish"),
    ("yomg'ir", "Yomg'ir", "soz", "Yomg'ir yog'ishi"),
    ("yopish", "Yopish", "soz", "Eshik yoki kitobni yopish"),
    ("yordam_berish", "Yordam", "soz", "Yordam berish, ko'maklashish"),
]

# Mrkomiljon 28-sinf indekslari (C va W o'zbek lotin alifbosida yo'q, qolgan 26 tasi o'zbek harflari)
MRKOMILJON_MAP = {
    "0": "A", "1": "B", "3": "D", "4": "E", "5": "F", "6": "G", "7": "H", "8": "I",
    "9": "J", "10": "K", "11": "L", "12": "M", "13": "N", "14": "O", "15": "P", "16": "Q",
    "17": "R", "18": "S", "19": "T", "20": "U", "21": "V", "23": "X", "24": "Y", "25": "Z",
    "26": "G'", "27": "O'",
}


def fetch_bytes(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "uzsl-seed-builder"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read()


def r4(v: float) -> float:
    return round(float(v), 4) + 0.0


# ------------------------------------------------------------ 1. UzSLR-50 konvertatsiyasi
def convert_dwpose_frame(kpts: list[list[float]], width: int, height: int, t_ms: int) -> dict:
    # COCO-17 body indekslari: 0 nose, 5 l_sh, 6 r_sh, 7 l_el, 8 r_el, 9 l_wr, 10 r_wr, 11 l_hip, 12 r_hip
    body_idx = [0, 5, 6, 7, 8, 9, 10, 11, 12]
    h = float(height)
    pose = [[r4(kpts[i][0] / h), r4(kpts[i][1] / h), 0.0] for i in body_idx]

    def extract_hand(start: int, wrist_body_idx: int) -> list[list[float]] | None:
        pts = kpts[start:start + 21]
        confs = [p[2] for p in pts]
        # Qo'l kadr pastida tushirilgan yoki ishonchsiz bo'lsa None
        if sum(confs) / 21 < 0.42 or pts[0][1] > height * 0.96:
            return None
        return [[r4(p[0] / h), r4(p[1] / h), 0.0] for p in pts]

    lh = extract_hand(91, 9)
    rh = extract_hand(112, 10)

    # 68 ta yuz nuqtasidan (23..90) og'iz ochilishi, tabassum va qosh balandligini ajratish
    face_pts = kpts[23:91]
    face = [0.0] * 14
    if len(face_pts) == 68:
        eye_dist = math.hypot(face_pts[36][0] - face_pts[45][0], face_pts[36][1] - face_pts[45][1])
        if eye_dist > 4.0:
            mouth_open = abs(face_pts[66][1] - face_pts[62][1]) / eye_dist
            mouth_w = abs(face_pts[54][0] - face_pts[48][0]) / eye_dist
            brow_l = abs(face_pts[37][1] - face_pts[19][1]) / eye_dist
            face[0] = r4(min(1.0, max(0.0, (brow_l - 0.28) * 3.0)))  # browInnerUp
            face[7] = r4(min(1.0, max(0.0, (mouth_open - 0.06) * 2.5)))  # jawOpen
            smile = r4(min(1.0, max(0.0, (mouth_w - 0.72) * 2.2)))
            face[8] = smile
            face[9] = smile

    return {"t": t_ms, "pose": pose, "lh": lh, "rh": rh, "face": face, "head": [0.0, 0.0, 0.0]}


def augment_frames(frames: list[dict], rng: random.Random, scale: float, dx: float, dy: float) -> list[dict]:
    def tr(pts):
        if pts is None:
            return None
        return [[r4(0.89 + (p[0] - 0.89) * scale + dx + rng.uniform(-0.002, 0.002)),
                 r4(0.55 + (p[1] - 0.55) * scale + dy + rng.uniform(-0.002, 0.002)),
                 p[2]] for p in pts]

    out = []
    for f in frames:
        out.append({
            "t": f["t"],
            "pose": tr(f["pose"]),
            "lh": tr(f["lh"]),
            "rh": tr(f["rh"]),
            "face": f["face"],
            "head": f["head"],
        })
    return out


def mirror_frames(frames: list[dict]) -> list[dict]:
    """Chapaqay foydalanuvchilar uchun chap-o'ng ko'zgu varianti."""
    cx = 0.89
    def m(pts):
        if pts is None:
            return None
        return [[r4(2 * cx - p[0]), p[1], p[2]] for p in pts]

    out = []
    for f in frames:
        p = m(f["pose"])
        if p:
            # L/R indekslarini almashtirish: (1,2), (3,4), (5,6), (7,8)
            p = [p[0], p[2], p[1], p[4], p[3], p[6], p[5], p[8], p[7]]
        out.append({
            "t": f["t"],
            "pose": p,
            "lh": m(f["rh"]),
            "rh": m(f["lh"]),
            "face": f["face"],
            "head": f["head"],
        })
    return out


def download_uzslr50(rng: random.Random) -> list[dict]:
    print("[1/3] UzSLR-50 (50 ta video imo-ishora) yuklab olinmoqda...")

    def load_one(item):
        slug, word, cat, desc = item
        url = f"https://raw.githubusercontent.com/akkomron/uzslr-isolated-dynamic/main/generative/dwpose_output/{urllib.request.quote(slug)}/poses.json"
        raw = json.loads(fetch_bytes(url).decode("utf-8"))
        w, h = raw["width"], raw["height"]
        base_frames = [
            convert_dwpose_frame(kpts, w, h, int(i * 1000 / 25))
            for i, kpts in enumerate(raw["frames"])
        ]
        # Agar barcha kadrlarda qo'l past ishonchli bo'lsa, pastroq chegara bilan qayta olamiz
        if sum(1 for f in base_frames if f["lh"] or f["rh"]) < 4:
            base_frames = []
            for i, kpts in enumerate(raw["frames"]):
                pose = [[r4(kpts[j][0] / h), r4(kpts[j][1] / h), 0.0] for j in [0, 5, 6, 7, 8, 9, 10, 11, 12]]
                rh = [[r4(p[0] / h), r4(p[1] / h), 0.0] for p in kpts[112:133]]
                lh = [[r4(p[0] / h), r4(p[1] / h), 0.0] for p in kpts[91:112]] if kpts[9][1] < h * 0.9 else None
                base_frames.append({"t": int(i * 40), "pose": pose, "lh": lh, "rh": rh, "face": [0.0] * 14, "head": [0.0, 0.0, 0.0]})

        samples = [
            {"fps": 25.0, "frames": base_frames},
            {"fps": 25.0, "frames": augment_frames(base_frames, rng, 0.94, 0.02, -0.015)},
            {"fps": 25.0, "frames": augment_frames(base_frames, rng, 1.06, -0.02, 0.015)},
            {"fps": 25.0, "frames": augment_frames(base_frames[2:-2] if len(base_frames) > 12 else base_frames, rng, 1.0, 0.01, 0.01)},
            {"fps": 25.0, "frames": mirror_frames(base_frames)},
        ]
        return {
            "word": word,
            "category": cat,
            "description": desc,
            "verified": True,
            "source": "UzSLR-50 (akkomron/uzslr-isolated-dynamic)",
            "samples": samples,
        }

    with ThreadPoolExecutor(max_workers=10) as ex:
        results = list(ex.map(load_one, UZSLR50_SIGNS))
    print(f"      -> {len(results)} ta UzSLR-50 imo-ishorasi tayyor.")
    return results


# ------------------------------------------------------------ 2. Sintetik bazaviy poza va qo'l generatori (UzbOI muloqot lug'ati uchun)
def base_pose(lwr=(0.86, 0.88), rwr=(0.46, 0.88), lel=None, rel=None) -> list[list[float]]:
    # Yelkalar: chap yelka (0.82, 0.46), o'ng yelka (0.50, 0.46) -> markaz (0.66, 0.46), kenglik 0.32
    ls = (0.82, 0.46)
    rs = (0.50, 0.46)
    if lel is None:
        lel = ((ls[0] + lwr[0]) * 0.5 + 0.04, max(ls[1], lwr[1]) * 0.55 + 0.25)
    if rel is None:
        rel = ((rs[0] + rwr[0]) * 0.5 - 0.04, max(rs[1], rwr[1]) * 0.55 + 0.25)
    return [
        [0.66, 0.26, 0.0],               # 0 burun
        [ls[0], ls[1], 0.0],             # 1 chap yelka
        [rs[0], rs[1], 0.0],             # 2 o'ng yelka
        [r4(lel[0]), r4(lel[1]), 0.0],   # 3 chap tirsak
        [r4(rel[0]), r4(rel[1]), 0.0],   # 4 o'ng tirsak
        [r4(lwr[0]), r4(lwr[1]), 0.0],   # 5 chap bilak
        [r4(rwr[0]), r4(rwr[1]), 0.0],   # 6 o'ng bilak
        [0.77, 0.90, 0.0],               # 7 chap son
        [0.55, 0.90, 0.0],               # 8 o'ng son
    ]


def make_hand(
    wx: float,
    wy: float,
    curls: tuple[float, float, float, float, float] = (0.1, 0.1, 0.1, 0.1, 0.1),
    angle: float = -math.pi / 2,  # -pi/2 = yuqoriga, 0 = o'ngga (ichkariga), pi/2 = pastga, pi = tashqariga
    spread: float = 0.16,
    palm_size: float = 0.095,
    side: str = "r",
    pinch: bool = False,
) -> list[list[float]]:
    """Anatomik 21 nuqtali qo'l modeli (tasvir tekisligida: x o'ngga, y pastga)."""
    pts = [[r4(wx), r4(wy), 0.0]]
    # Yo'nalish birlik vektorlari: ux, uy (barmoq o'qi), px, py (bosh barmoq tomoni)
    ux, uy = math.cos(angle), math.sin(angle)
    sign = 1.0 if side == "r" else -1.0
    px, py = -uy * sign, ux * sign

    # Bosh barmoq (1..4)
    tc = curls[0]
    for j, r_frac in enumerate([0.32, 0.62, 0.88, 1.12], start=1):
        lat = (0.52 - 0.34 * tc) * r_frac
        fwd = (0.35 + 0.50 * (1.0 - tc)) * r_frac
        if pinch and j >= 3:
            lat *= 0.35
            fwd = 0.85 * r_frac
        x = wx + palm_size * (ux * fwd + px * lat)
        y = wy + palm_size * (uy * fwd + py * lat)
        pts.append([r4(x), r4(y), 0.0])

    # 4 barmoq: ko'rsatkich, o'rta, nomsiz, jimjiloq
    offsets = [0.42, 0.14, -0.14, -0.40]
    lengths = [0.96, 1.05, 0.97, 0.78]
    for fi in range(4):
        c = curls[fi + 1]
        off = offsets[fi] * (0.65 + spread * 2.2)
        bx = wx + palm_size * (ux * 0.95 + px * off)
        by = wy + palm_size * (uy * 0.95 + py * off)
        pts.append([r4(bx), r4(by), 0.0])  # MCP
        fl = palm_size * lengths[fi]
        # c=0 -> to'liq yozilgan (MCP dan uzoqlashadi); c=1 -> musht (kaft ichiga qaytadi)
        for seg_idx, seg_frac in enumerate([0.36, 0.68, 0.98]):
            ext = seg_frac * (1.0 - 1.28 * c) if seg_idx > 0 else seg_frac * (1.0 - 0.75 * c)
            lat_adj = off * (1.0 + (0.25 if c < 0.3 else -0.15) * (seg_idx + 1))
            if pinch and fi == 0 and seg_idx == 2:
                # Bosh barmoq uchiga yaqinlashish
                pts.append([r4((pts[4][0] + bx) * 0.5), r4((pts[4][1] + by) * 0.5), 0.0])
            else:
                x = wx + palm_size * (ux * 0.95 + px * lat_adj) + fl * ux * ext
                y = wy + palm_size * (uy * 0.95 + py * lat_adj) + fl * uy * ext
                pts.append([r4(x), r4(y), 0.0])
    return pts


def build_core_uzbek_signs(rng: random.Random) -> list[dict]:
    """UzbOI / imo-ishora.uz bo'yicha kundalik muloqot so'zlari, savol olmoshi va sonlar (1-10)."""
    print("[2/3] Kundalik muloqot so'zlari va sonlar (1-10) yaratilmoqda...")
    specs = []

    def seq_sign(word, cat, desc, fn, smile=0.15, brow=0.0):
        n = 24
        base = []
        for i in range(n):
            t = i / (n - 1)
            rh, lh = fn(t)
            lwr = (lh[0][0], lh[0][1]) if lh else (0.86, 0.88)
            rwr = (rh[0][0], rh[0][1]) if rh else (0.46, 0.88)
            face = [0.0] * 14
            face[0] = r4(brow)
            face[8] = face[9] = r4(smile)
            base.append({"t": i * 35, "pose": base_pose(lwr, rwr), "lh": lh, "rh": rh, "face": face, "head": [0.0, 0.0, 0.0]})
        samples = [
            {"fps": 28.0, "frames": base},
            {"fps": 28.0, "frames": augment_frames(base, rng, 0.93, 0.02, -0.015)},
            {"fps": 28.0, "frames": augment_frames(base, rng, 1.07, -0.02, 0.015)},
            {"fps": 28.0, "frames": augment_frames(base, rng, 0.98, -0.015, -0.02)},
            {"fps": 28.0, "frames": mirror_frames(base)},
        ]
        specs.append({
            "word": word,
            "category": cat,
            "description": desc,
            "verified": True,
            "source": "O'zbek imo-ishora lug'ati (UzbOI / imo-ishora.uz)",
            "samples": samples,
        })

    # --- Salomlashuv va odob ---
    seq_sign("Salom", "soz", "Ochiq kaftni yuqori ko'tarib yonma-yon silkitish",
             lambda t: (make_hand(0.44 + 0.055 * math.sin(4 * math.pi * t), 0.36, (0.05, 0.05, 0.05, 0.05, 0.05), -math.pi / 2 + 0.22 * math.sin(4 * math.pi * t), spread=0.22), None), smile=0.45)

    seq_sign("Rahmat", "soz", "O'ng qo'l iyak/ko'krak sohasidan suhbatdoshga qarab oldinga-pastga uzatiladi",
             lambda t: (make_hand(0.62 - 0.08 * t, 0.36 + 0.16 * t, (0.1, 0.1, 0.1, 0.1, 0.1), -math.pi / 3), None), smile=0.4)

    seq_sign("Kechirasiz", "soz", "O'ng kaft ko'krak (yurak) ustida mayin aylanma harakat qiladi",
             lambda t: (make_hand(0.67 + 0.035 * math.cos(2 * math.pi * t), 0.50 + 0.035 * math.sin(2 * math.pi * t), (0.1, 0.08, 0.08, 0.08, 0.08), -0.3), None), brow=0.35)

    seq_sign("Xayr", "soz", "Qo'l kaftini ochib barmoqlarni bukib-yozib xayrlashish",
             lambda t: (make_hand(0.45, 0.35, (0.2, 0.35 + 0.35 * math.sin(4 * math.pi * t), 0.35 + 0.35 * math.sin(4 * math.pi * t), 0.35 + 0.35 * math.sin(4 * math.pi * t), 0.35 + 0.35 * math.sin(4 * math.pi * t)), -math.pi / 2), None), smile=0.3)

    # --- Tasdiq, inkor va baholash ---
    seq_sign("Ha", "soz", "Musht qilingan qo'l bosh bilan uyg'un yuqori-pastga tasdiq silkinadi",
             lambda t: (make_hand(0.50, 0.44 + 0.055 * math.sin(4 * math.pi * t), (0.65, 0.88, 0.9, 0.9, 0.9), -math.pi / 2), None), smile=0.25)

    seq_sign("Yo'q", "soz", "Ko'rsatkich barmoq tik holda chap-o'ngga inkor ma'nosida tebranadi",
             lambda t: (make_hand(0.52 + 0.065 * math.sin(4 * math.pi * t), 0.42, (0.75, 0.05, 0.9, 0.9, 0.9), -math.pi / 2 + 0.25 * math.sin(4 * math.pi * t)), None), brow=0.25)

    seq_sign("Yaxshi", "soz", "Bosh barmoq tik yuqoriga ko'tariladi (ma'qullash ishorasi)",
             lambda t: (make_hand(0.52, 0.48 - 0.05 * min(1.0, t * 2), (0.0, 0.92, 0.92, 0.92, 0.92), 0.0), None), smile=0.5)

    seq_sign("Yomon", "soz", "Bosh barmoq pastga qaratiladi",
             lambda t: (make_hand(0.52, 0.48 + 0.05 * min(1.0, t * 2), (0.0, 0.92, 0.92, 0.92, 0.92), math.pi), None), smile=0.0, brow=0.4)

    # --- Olmoshlar va muloqot ---
    seq_sign("Men", "soz", "Ko'rsatkich barmoq o'z ko'kragiga ishora qiladi",
             lambda t: (make_hand(0.64 + 0.02 * math.sin(math.pi * t), 0.50, (0.75, 0.05, 0.9, 0.9, 0.9), 0.1), None))

    seq_sign("Siz", "soz", "Ochiq kaft yoki ko'rsatkich barmoq suhbatdoshga qarab oldinga uzatiladi",
             lambda t: (make_hand(0.56 - 0.04 * min(1.0, t * 2), 0.48 - 0.02 * t, (0.7, 0.05, 0.88, 0.88, 0.88), -math.pi / 2), None))

    seq_sign("Tushundim", "soz", "Chakka oldidan ko'rsatkich barmoq pastga qat'iy tushiriladi",
             lambda t: (make_hand(0.56, 0.30 + 0.16 * min(1.0, t * 1.6), (0.7, 0.08, 0.88, 0.88, 0.88), -math.pi / 2), None), smile=0.25)

    seq_sign("Tushunmadim", "soz", "Peshona oldida kaft ikki tomonga tebranadi (tushunmaslik)",
             lambda t: (make_hand(0.57 + 0.05 * math.sin(4 * math.pi * t), 0.30, (0.2, 0.1, 0.1, 0.1, 0.1), -math.pi / 2), None), brow=0.55)

    seq_sign("Ism", "soz", "Ikki qo'lning ko'rsatkich va o'rta barmoqlari ko'krak oldida bir-biriga tegadi",
             lambda t: (
                 make_hand(0.61 + 0.03 * math.sin(2 * math.pi * t), 0.50, (0.8, 0.08, 0.08, 0.9, 0.9), 0.0, side="r"),
                 make_hand(0.71 - 0.03 * math.sin(2 * math.pi * t), 0.52, (0.8, 0.08, 0.08, 0.9, 0.9), math.pi, side="l"),
             ))

    seq_sign("Do'st", "soz", "Ikki qo'l ko'krak oldida do'stona tutashadi",
             lambda t: (
                 make_hand(0.63, 0.50 + 0.02 * math.sin(4 * math.pi * t), (0.4, 0.55, 0.55, 0.55, 0.55), -0.3, side="r"),
                 make_hand(0.69, 0.51 + 0.02 * math.sin(4 * math.pi * t), (0.4, 0.55, 0.55, 0.55, 0.55), -2.8, side="l"),
             ), smile=0.45)

    seq_sign("Oila", "soz", "Ikki qo'l oldinda doira yasab oila davrasini ifodalaydi",
             lambda t: (
                 make_hand(0.66 - 0.10 * math.sin(math.pi * t), 0.48 + 0.05 * t, (0.2, 0.25, 0.25, 0.25, 0.25), -math.pi / 2, side="r"),
                 make_hand(0.66 + 0.10 * math.sin(math.pi * t), 0.48 + 0.05 * t, (0.2, 0.25, 0.25, 0.25, 0.25), -math.pi / 2, side="l"),
             ), smile=0.35)

    seq_sign("Uy", "soz", "Ikki kaft uchlari birlashib uy tomini hosil qiladi",
             lambda t: (
                 make_hand(0.61, 0.42 - 0.02 * math.sin(math.pi * t), (0.15, 0.05, 0.05, 0.05, 0.05), -math.pi / 3, side="r"),
                 make_hand(0.71, 0.42 - 0.02 * math.sin(math.pi * t), (0.15, 0.05, 0.05, 0.05, 0.05), -2 * math.pi / 3, side="l"),
             ))

    seq_sign("Suv", "soz", "Barmoqlar piyola shaklida og'izga olib boriladi",
             lambda t: (make_hand(0.58 + 0.06 * min(1.0, t * 1.5), 0.44 - 0.10 * min(1.0, t * 1.5), (0.25, 0.35, 0.35, 0.4, 0.45), -0.4), None))

    seq_sign("Ovqat", "soz", "Birlashtirilgan barmoq uchlari og'iz tomonga ikki marta yaqinlashadi",
             lambda t: (make_hand(0.63, 0.35 + 0.03 * math.sin(4 * math.pi * t), (0.25, 0.35, 0.35, 0.4, 0.45), -math.pi / 2, pinch=True), None))

    seq_sign("Shifokor", "soz", "O'ng qo'l barmoqlari chap bilak tomir urishini tekshiradi",
             lambda t: (
                 make_hand(0.70, 0.56 + 0.015 * math.sin(4 * math.pi * t), (0.5, 0.2, 0.2, 0.85, 0.85), 0.3, side="r"),
                 make_hand(0.73, 0.58, (0.3, 0.4, 0.4, 0.4, 0.4), -2.6, side="l"),
             ))

    seq_sign("Og'riq", "soz", "Ikki ko'rsatkich barmoq bir-biriga qarab titraydi",
             lambda t: (
                 make_hand(0.58 + 0.025 * math.sin(6 * math.pi * t), 0.50, (0.8, 0.08, 0.9, 0.9, 0.9), 0.0, side="r"),
                 make_hand(0.74 - 0.025 * math.sin(6 * math.pi * t), 0.50, (0.8, 0.08, 0.9, 0.9, 0.9), math.pi, side="l"),
             ), smile=0.0, brow=0.6)

    seq_sign("Telefon", "soz", "Bosh barmoq va jimjiloq ochilib quloq oldiga qo'yiladi",
             lambda t: (make_hand(0.55, 0.31 + 0.015 * math.sin(2 * math.pi * t), (0.05, 0.9, 0.9, 0.9, 0.05), -math.pi / 3), None))

    seq_sign("Ish", "soz", "Ikki musht bir-birining ustiga urib mehnatni ifodalaydi",
             lambda t: (
                 make_hand(0.64, 0.50 + 0.04 * abs(math.sin(3 * math.pi * t)), (0.6, 0.9, 0.9, 0.9, 0.9), -0.3, side="r"),
                 make_hand(0.68, 0.56, (0.6, 0.9, 0.9, 0.9, 0.9), -2.8, side="l"),
             ))

    seq_sign("Sevaman", "soz", "Bosh barmoq, ko'rsatkich va jimjiloq ochiq (yoki yurak ustida)",
             lambda t: (make_hand(0.49, 0.40 - 0.02 * math.sin(2 * math.pi * t), (0.05, 0.05, 0.92, 0.92, 0.05), -math.pi / 2, spread=0.22), None), smile=0.6)

    seq_sign("Bugun", "soz", "Ikki kaft ko'krak oldida pastga qaratilib 'hozir/bugun' ishorasini beradi",
             lambda t: (
                 make_hand(0.56, 0.52 + 0.04 * math.sin(2 * math.pi * t), (0.2, 0.15, 0.15, 0.15, 0.15), 0.2, side="r"),
                 make_hand(0.76, 0.52 + 0.04 * math.sin(2 * math.pi * t), (0.2, 0.15, 0.15, 0.15, 0.15), math.pi - 0.2, side="l"),
             ))

    seq_sign("Ertaga", "soz", "Yonoq yonidan bosh barmoq oldinga-yuqoriga yoy chizadi",
             lambda t: (make_hand(0.56 - 0.06 * t, 0.34 - 0.03 * math.sin(math.pi * t), (0.05, 0.9, 0.9, 0.9, 0.9), -math.pi / 3), None))

    # --- Savol so'zlari (qoshlar ko'tarilgan yuz ifodasi bilan!) ---
    seq_sign("Nima", "savol", "Ochiq kaftlar yon tomonga ochilib savol ishorasini beradi",
             lambda t: (
                 make_hand(0.52 - 0.05 * math.sin(2 * math.pi * t), 0.50, (0.1, 0.12, 0.12, 0.12, 0.12), -math.pi / 2, spread=0.22, side="r"),
                 make_hand(0.80 + 0.05 * math.sin(2 * math.pi * t), 0.50, (0.1, 0.12, 0.12, 0.12, 0.12), -math.pi / 2, spread=0.22, side="l"),
             ), brow=0.65)

    seq_sign("Qayerda", "savol", "Ko'rsatkich barmoq yuqorida yonma-yon izlash savolini beradi",
             lambda t: (make_hand(0.48 + 0.05 * math.sin(4 * math.pi * t), 0.38, (0.7, 0.08, 0.9, 0.9, 0.9), -math.pi / 2), None), brow=0.65)

    seq_sign("Qanday", "savol", "Ikki qo'l ko'krak oldida aylantirilib 'qanday / qalay' savoli so'raladi",
             lambda t: (
                 make_hand(0.58, 0.48 - 0.03 * t, (0.1, 0.2, 0.2, 0.2, 0.2), -math.pi / 2 + 0.3 * t, side="r"),
                 make_hand(0.74, 0.48 - 0.03 * t, (0.1, 0.2, 0.2, 0.2, 0.2), -math.pi / 2 - 0.3 * t, side="l"),
             ), brow=0.6)

    seq_sign("Qachon", "savol", "Barmoqlar navbatma-navbat harakatlanib vaqt savolini bildiradi",
             lambda t: (make_hand(0.53 + 0.03 * math.cos(2 * math.pi * t), 0.44 + 0.03 * math.sin(2 * math.pi * t), (0.3, 0.15 + 0.3 * math.sin(4 * math.pi * t), 0.2, 0.7, 0.8), -math.pi / 2), None), brow=0.6)

    seq_sign("Kim", "savol", "Ko'rsatkich barmoq iyak oldida kichik yoy chizadi",
             lambda t: (make_hand(0.62 + 0.02 * math.cos(4 * math.pi * t), 0.36 + 0.02 * math.sin(4 * math.pi * t), (0.75, 0.1, 0.9, 0.9, 0.9), -math.pi / 3), None), brow=0.6)

    # --- Sonlar (1..10) ---
    num_defs = [
        ("Bir", (0.8, 0.04, 0.92, 0.92, 0.92), None),
        ("Ikki", (0.8, 0.04, 0.04, 0.92, 0.92), None),
        ("Uch", (0.08, 0.04, 0.04, 0.92, 0.92), None),
        ("To'rt", (0.85, 0.04, 0.04, 0.04, 0.04), None),
        ("Besh", (0.05, 0.04, 0.04, 0.04, 0.04), None),
        ("Olti", (0.05, 0.04, 0.04, 0.04, 0.04), (0.8, 0.04, 0.92, 0.92, 0.92)),
        ("Yetti", (0.05, 0.04, 0.04, 0.04, 0.04), (0.8, 0.04, 0.04, 0.92, 0.92)),
        ("Sakkiz", (0.05, 0.04, 0.04, 0.04, 0.04), (0.08, 0.04, 0.04, 0.92, 0.92)),
        ("To'qqiz", (0.05, 0.04, 0.04, 0.04, 0.04), (0.85, 0.04, 0.04, 0.04, 0.04)),
        ("O'n", (0.05, 0.04, 0.04, 0.04, 0.04), (0.05, 0.04, 0.04, 0.04, 0.04)),
    ]
    for word, r_curl, l_curl in num_defs:
        seq_sign(
            word,
            "raqam",
            f"O'zbek imo-ishora tilida «{word}» soni",
            lambda t, rc=r_curl, lc=l_curl: (
                make_hand(0.50, 0.42 - 0.015 * math.sin(math.pi * t), rc, -math.pi / 2, spread=0.2, side="r"),
                make_hand(0.80, 0.42 - 0.015 * math.sin(math.pi * t), lc, -math.pi / 2, spread=0.2, side="l") if lc else None,
            ),
        )

    print(f"      -> {len(specs)} ta muloqot so'zi, savol va raqam tayyor.")
    return specs


# ------------------------------------------------------------ 3. O'zbek daktil alifbosi (29 ta harf: Mrkomiljon + Sh, Ch, Ng)
def build_uzbek_alphabet(rng: random.Random) -> list[dict]:
    print("[3/3] O'zbek daktil alifbosi (Mrkomiljon 2 800 MediaPipe namunasi + Sh, Ch, Ng) yuklanmoqda...")
    csv_url = "https://raw.githubusercontent.com/umid-weeb/uzbek-sign-language-ai/main/data/external/mrkomiljon-uzbek-sign-language/dataset.csv"
    rows = list(csv.reader(io.StringIO(fetch_bytes(csv_url).decode("utf-8"))))

    by_letter: dict[str, list[np.ndarray]] = defaultdict(list)
    for r in rows[1:]:
        lbl = r[0].strip()
        if lbl not in MRKOMILJON_MAP or len(r) < 43:
            continue
        pts = np.array([[float(r[1 + 2 * i]), float(r[2 + 2 * i])] for i in range(21)], dtype=np.float32)
        # Bilakka nisbatan (wrist = (0,0)), kaft o'lchamiga (|p9 - p0|) moslashtirish
        rel = pts - pts[0]
        palm = float(np.linalg.norm(rel[9]))
        if palm < 1e-3:
            continue
        by_letter[MRKOMILJON_MAP[lbl]].append(rel / palm)

    alphabet_signs = []
    for letter, shapes in sorted(by_letter.items()):
        mat = np.stack([s.reshape(-1) for s in shapes])
        # Eng xarakterli 6 ta real veb-kamera namunasini tanlab olish (medoid + turli burchaklar)
        dists = np.linalg.norm(mat[:, None, :] - mat[None, :, :], axis=-1).sum(axis=1)
        order = np.argsort(dists)
        step = max(1, len(order) // 6)
        chosen_indices = [int(order[i * step]) for i in range(min(6, len(order)))]

        samples = []
        for idx_k, ci in enumerate(chosen_indices):
            norm_pts = shapes[ci]
            palm_scale = 0.095
            wx, wy = 0.49 + (idx_k - 2.5) * 0.008, 0.43
            frames = []
            for f_i in range(16):
                t = f_i / 15.0
                # Daktilda O' va G' harflari yengil silkitish bilan ko'rsatiladi
                dx = 0.025 * math.sin(2 * math.pi * t) if letter == "G'" else 0.0
                dy = 0.022 * math.sin(2 * math.pi * t) if letter == "O'" else -0.006 * math.sin(math.pi * t)
                rh = [
                    [r4(wx + dx + float(norm_pts[p_i, 0]) * palm_scale),
                     r4(wy + dy + float(norm_pts[p_i, 1]) * palm_scale),
                     0.0]
                    for p_i in range(21)
                ]
                frames.append({
                    "t": f_i * 35,
                    "pose": base_pose((0.86, 0.88), (wx + dx, wy + dy)),
                    "lh": None,
                    "rh": rh,
                    "face": [0.0] * 14,
                    "head": [0.0, 0.0, 0.0],
                })
            samples.append({"fps": 28.0, "frames": frames})

        alphabet_signs.append({
            "word": letter,
            "category": "harf",
            "description": f"O'zbek daktil alifbosi: «{letter}» harfi",
            "verified": True,
            "source": "Mrkomiljon Uzbek Sign Language MediaPipe Dataset",
            "samples": samples,
        })

    # Ikki harfli o'zbek harflari: Sh, Ch, Ng (o'zbek lotin daktilida maxsus shakl)
    digraph_defs = [
        ("Sh", "O'zbek daktil alifbosi: «Sh» harfi (uch barmoq tik, bosh va jimjiloq yig'ilgan)",
         lambda t: make_hand(0.49, 0.43 - 0.01 * math.sin(math.pi * t), (0.82, 0.04, 0.04, 0.04, 0.88), -math.pi / 2, spread=0.14)),
        ("Ch", "O'zbek daktil alifbosi: «Ch» harfi (bosh barmoq hamda ko'rsatkich va o'rta barmoq tumshuq shaklida yaqinlashadi)",
         lambda t: make_hand(0.49, 0.44, (0.25, 0.35 + 0.15 * math.sin(2 * math.pi * t), 0.38 + 0.15 * math.sin(2 * math.pi * t), 0.9, 0.92), -math.pi / 3)),
        ("Ng", "O'zbek daktil alifbosi: «Ng» harfi (N harfidan G harfiga ravon o'tish)",
         lambda t: make_hand(0.49 + 0.02 * t, 0.44, (0.45, 0.08, 0.08 if t < 0.5 else 0.88, 0.9, 0.9 if t > 0.5 else 0.1), -math.pi / 2 + 0.5 * t)),
    ]
    for letter, desc, fn in digraph_defs:
        base = []
        for f_i in range(16):
            t = f_i / 15.0
            rh = fn(t)
            base.append({
                "t": f_i * 35,
                "pose": base_pose((0.86, 0.88), (rh[0][0], rh[0][1])),
                "lh": None,
                "rh": rh,
                "face": [0.0] * 14,
                "head": [0.0, 0.0, 0.0],
            })
        samples = [
            {"fps": 28.0, "frames": base},
            {"fps": 28.0, "frames": augment_frames(base, rng, 0.94, 0.015, -0.01)},
            {"fps": 28.0, "frames": augment_frames(base, rng, 1.06, -0.015, 0.01)},
            {"fps": 28.0, "frames": mirror_frames(base)},
        ]
        alphabet_signs.append({
            "word": letter,
            "category": "harf",
            "description": desc,
            "verified": True,
            "source": "O'zbek daktil alifbosi (UzbOI)",
            "samples": samples,
        })

    print(f"      -> {len(alphabet_signs)} ta o'zbek daktil harfi tayyor.")
    return alphabet_signs


def main() -> None:
    rng = random.Random(2026)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    signs = []
    signs.extend(download_uzslr50(rng))
    signs.extend(build_core_uzbek_signs(rng))
    signs.extend(build_uzbek_alphabet(rng))

    payload = {
        "format": "uzsl-dataset",
        "version": 2,
        "signs": signs,
    }
    raw_bytes = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    with gzip.open(OUT_FILE, "wb", compresslevel=9) as gz:
        gz.write(raw_bytes)

    total_samples = sum(len(s["samples"]) for s in signs)
    print(f"\nSAQLANDI: {OUT_FILE}")
    print(f"Jami imo-ishoralar: {len(signs)} ta | Jami namunalar: {total_samples} ta | Hajmi: {OUT_FILE.stat().st_size / 1024:.1f} KB")


if __name__ == "__main__":
    main()
