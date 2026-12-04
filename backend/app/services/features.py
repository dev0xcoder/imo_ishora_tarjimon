"""Landmark kadrlaridan ML uchun xususiyat (feature) vektorlarini hisoblash.

Kadr formati (frontend MediaPipe'dan yuboradi):
    {
      "t":    vaqt (ms, ixtiyoriy),
      "pose": [[x, y, z] * 9] yoki null   # POSE_IDX bo'yicha: burun, yelkalar, tirsaklar, bilaklar, sonlar
      "lh":   [[x, y, z] * 21] yoki null  # imo-ishora qiluvchining CHAP qo'li
      "rh":   [[x, y, z] * 21] yoki null  # imo-ishora qiluvchining O'NG qo'li
      "face": [14 ta blendshape qiymati] yoki null  # FACE_KEYS tartibida (yuz ifodasi)
      "head": [pitch, yaw, roll] yoki null          # bosh burilishi (radian)
    }
x koordinatasi tasvir nisbatiga (kenglik/balandlik) ko'paytirilgan, y - normallashgan (0..1).

Xususiyatlar tana o'lchami va kameradagi joylashuvga bog'liq bo'lmasligi uchun
yelkalar markazi va yelka kengligi bo'yicha normallashtiriladi.
"""
from __future__ import annotations

import numpy as np

POSE_POINTS = 9          # 0 burun, 1 chap yelka, 2 o'ng yelka, 3 chap tirsak, 4 o'ng tirsak, 5 chap bilak, 6 o'ng bilak, 7 chap son, 8 o'ng son
POSE_USED = 7            # sonlar (7, 8) o'tirgan holatda ko'rinmasligi mumkin, shuning uchun ishlatilmaydi
HAND_POINTS = 21
FACE_DIM = 14
HEAD_DIM = 3

POSE_FEAT = POSE_USED * 2                       # 14
HAND_FEAT = 1 + 2 + (HAND_POINTS - 1) * 3       # mavjudlik + bilak joylashuvi + qo'l shakli = 63
FACE_FEAT = FACE_DIM + HEAD_DIM                 # 17
FRAME_DIM = POSE_FEAT + 2 * HAND_FEAT + FACE_FEAT  # 157

# Har bir guruhning masofadagi og'irligi
W_POSE = 2.0
W_FLAG = 1.5
W_WRIST = 3.0
W_SHAPE = 1.0
W_FACE = 0.6


def _weights() -> np.ndarray:
    w = np.empty(FRAME_DIM, dtype=np.float32)
    i = 0
    w[i:i + POSE_FEAT] = W_POSE
    i += POSE_FEAT
    for _ in range(2):
        w[i] = W_FLAG
        w[i + 1:i + 3] = W_WRIST
        w[i + 3:i + HAND_FEAT] = W_SHAPE
        i += HAND_FEAT
    w[i:] = W_FACE
    return w


FRAME_WEIGHTS = _weights()


def _arr(v, n: int) -> np.ndarray | None:
    if v is None:
        return None
    a = np.asarray(v, dtype=np.float32)
    if a.shape != (n, 3) or not np.all(np.isfinite(a)):
        return None
    return a


def sequence_reference(frames: list[dict]) -> tuple[np.ndarray, float]:
    """Butun ketma-ketlik uchun barqaror markaz (yelkalar o'rtasi) va masshtab (yelka kengligi)."""
    centers, widths = [], []
    for f in frames:
        p = _arr(f.get("pose"), POSE_POINTS)
        if p is None:
            continue
        ls, rs = p[1, :2], p[2, :2]
        w = float(np.linalg.norm(ls - rs))
        if w > 1e-3:
            centers.append((ls + rs) / 2)
            widths.append(w)
    if centers:
        return np.median(np.stack(centers), axis=0), float(np.median(widths))
    # Poza aniqlanmagan bo'lsa - qo'llar asosida taxminiy markaz
    pts = []
    for f in frames:
        for key in ("lh", "rh"):
            h = _arr(f.get(key), HAND_POINTS)
            if h is not None:
                pts.append(h[0, :2])
    if pts:
        c = np.median(np.stack(pts), axis=0)
        return c + np.array([0.0, -0.15], dtype=np.float32), 0.3
    return np.array([0.66, 0.5], dtype=np.float32), 0.3


def _hand_features(h: np.ndarray | None, center: np.ndarray, scale: float) -> np.ndarray:
    out = np.zeros(HAND_FEAT, dtype=np.float32)
    if h is None:
        return out
    wrist = h[0]
    palm = float(np.linalg.norm(h[9, :2] - wrist[:2]))  # bilak -> o'rta barmoq asosi
    palm = max(palm, 1e-3)
    out[0] = 1.0
    out[1:3] = (wrist[:2] - center) / scale
    out[3:] = ((h[1:] - wrist) / palm).reshape(-1)
    return out


def frame_features(frame: dict, center: np.ndarray, scale: float) -> tuple[np.ndarray, dict]:
    vec = np.zeros(FRAME_DIM, dtype=np.float32)
    present = {"pose": False, "lh": False, "rh": False}
    p = _arr(frame.get("pose"), POSE_POINTS)
    if p is not None:
        vec[:POSE_FEAT] = ((p[:POSE_USED, :2] - center) / scale).reshape(-1)
        present["pose"] = True
    i = POSE_FEAT
    for key in ("lh", "rh"):
        h = _arr(frame.get(key), HAND_POINTS)
        vec[i:i + HAND_FEAT] = _hand_features(h, center, scale)
        present[key] = h is not None
        i += HAND_FEAT
    face = frame.get("face")
    if face is not None and len(face) == FACE_DIM:
        vec[i:i + FACE_DIM] = np.clip(np.asarray(face, dtype=np.float32), 0, 1)
    head = frame.get("head")
    if head is not None and len(head) == HEAD_DIM:
        vec[i + FACE_DIM:] = np.clip(np.asarray(head, dtype=np.float32), -1.5, 1.5)
    return vec, present


def _fill_gaps(mat: np.ndarray, mask: np.ndarray, sl: slice, max_gap: int = 6) -> None:
    """Qisqa uzilishlarni (masalan qo'l bir necha kadrda yo'qolsa) chiziqli interpolyatsiya bilan to'ldirish."""
    idx = np.where(mask)[0]
    if len(idx) < 2:
        return
    for a, b in zip(idx[:-1], idx[1:]):
        gap = b - a - 1
        if 0 < gap <= max_gap:
            for k in range(1, gap + 1):
                t = k / (gap + 1)
                mat[a + k, sl] = (1 - t) * mat[a, sl] + t * mat[b, sl]


def sequence_matrix(frames: list[dict]) -> np.ndarray:
    """Kadrlar ro'yxatini (N, FRAME_DIM) matritsaga aylantiradi."""
    if not frames:
        return np.zeros((0, FRAME_DIM), dtype=np.float32)
    center, scale = sequence_reference(frames)
    rows, masks = [], {"pose": [], "lh": [], "rh": []}
    for f in frames:
        v, pres = frame_features(f, center, scale)
        rows.append(v)
        for k in masks:
            masks[k].append(pres[k])
    mat = np.stack(rows)
    _fill_gaps(mat, np.array(masks["pose"]), slice(0, POSE_FEAT))
    _fill_gaps(mat, np.array(masks["lh"]), slice(POSE_FEAT, POSE_FEAT + HAND_FEAT))
    _fill_gaps(mat, np.array(masks["rh"]), slice(POSE_FEAT + HAND_FEAT, POSE_FEAT + 2 * HAND_FEAT))
    return mat


def resample(mat: np.ndarray, length: int) -> np.ndarray:
    n = mat.shape[0]
    if n == 0:
        return np.zeros((length, mat.shape[1]), dtype=np.float32)
    if n == 1:
        return np.repeat(mat, length, axis=0)
    src = np.linspace(0, n - 1, length)
    lo = np.floor(src).astype(int)
    hi = np.minimum(lo + 1, n - 1)
    t = (src - lo)[:, None]
    return ((1 - t) * mat[lo] + t * mat[hi]).astype(np.float32)


def trim_inactive(frames: list[dict]) -> list[dict]:
    """Boshidagi va oxiridagi qo'l ko'rinmagan kadrlarni olib tashlaydi."""
    def has_hand(f: dict) -> bool:
        return f.get("lh") is not None or f.get("rh") is not None

    idx = [i for i, f in enumerate(frames) if has_hand(f)]
    if not idx:
        return frames
    return frames[idx[0]: idx[-1] + 1]


def hand_frame_ratio(frames: list[dict]) -> float:
    if not frames:
        return 0.0
    return sum(1 for f in frames if f.get("lh") is not None or f.get("rh") is not None) / len(frames)


def sequence_vector(frames: list[dict], length: int) -> np.ndarray:
    """Ketma-ketlikni og'irliklangan, qat'iy uzunlikdagi bitta vektorga aylantiradi (kNN uchun)."""
    mat = resample(sequence_matrix(trim_inactive(frames)), length)
    mat = mat * np.sqrt(FRAME_WEIGHTS)[None, :]
    return mat.reshape(-1)
