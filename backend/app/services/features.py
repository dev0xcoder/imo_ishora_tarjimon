"""Landmark kadrlaridan kameraga va masofaga chidamli xususiyat (feature) vektorlarini hisoblash.

2D me'yorlashtirilgan qo'l geometriyasi (MediaPipe jonli kamera, UzSLR-50 DWPose va Mrkomiljon
daktil dataseti o'rtasida 100% mos bo'lishi uchun chuqurlik z shovqini olib tashlangan,
o'rniga barmoq yozilish nisbatlari va uchlari orasidagi invariant masofalar qo'shilgan).
"""
from __future__ import annotations

import numpy as np

POSE_POINTS = 9          # 0 burun, 1 chap yelka, 2 o'ng yelka, 3 chap tirsak, 4 o'ng tirsak, 5 chap bilak, 6 o'ng bilak, 7 chap son, 8 o'ng son
POSE_USED = 7            # 0..6 (burun, yelkalar, tirsaklar, bilaklar)
HAND_POINTS = 21
FACE_DIM = 14
HEAD_DIM = 3

# 1 + 2 (bilak joylashuvi) + 40 (20 nuqta x,y) + 10 (5 barmoq uzunligi + 5 barmoq uchi masofasi) = 53
HAND_SHAPE_DIM = (HAND_POINTS - 1) * 2 + 10     # 50
HAND_FEAT = 1 + 2 + HAND_SHAPE_DIM              # 53
POSE_FEAT = POSE_USED * 2                       # 14
FACE_FEAT = FACE_DIM + HEAD_DIM                 # 17
FRAME_DIM = POSE_FEAT + 2 * HAND_FEAT + FACE_FEAT  # 137

# Og'irliklar: qo'l shakli va bilak traektoriyasi asosiy ahamiyatga ega, poza kamera kadriga bog'liq bo'lmasligi uchun yumshoqroq
W_POSE = 0.65
W_FLAG = 1.4
W_WRIST = 2.0
W_SHAPE = 1.35
W_FACE = 0.45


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

FINGER_TIPS = (4, 8, 12, 16, 20)
PINCH_PAIRS = ((4, 8), (4, 12), (8, 12), (12, 16), (16, 20))


def _arr(v, n: int) -> np.ndarray | None:
    if v is None:
        return None
    a = np.asarray(v, dtype=np.float32)
    if a.shape != (n, 3) or not np.all(np.isfinite(a)):
        return None
    return a


def sequence_reference(frames: list[dict]) -> tuple[np.ndarray, float]:
    """Ketma-ketlik uchun barqaror tana markazi (yelkalar o'rtasi) va masshtab (yelka kengligi)."""
    centers, widths = [], []
    for f in frames:
        p = _arr(f.get("pose"), POSE_POINTS)
        if p is None:
            continue
        ls, rs = p[1, :2], p[2, :2]
        w = float(np.linalg.norm(ls - rs))
        if 0.05 < w < 1.5:
            centers.append((ls + rs) / 2)
            widths.append(w)
    if centers:
        return np.median(np.stack(centers), axis=0), float(np.median(widths))
    pts = []
    for f in frames:
        for key in ("lh", "rh"):
            h = _arr(f.get(key), HAND_POINTS)
            if h is not None:
                pts.append(h[0, :2])
    if pts:
        c = np.median(np.stack(pts), axis=0)
        return c + np.array([0.0, 0.05], dtype=np.float32), 0.32
    return np.array([0.66, 0.48], dtype=np.float32), 0.32


def extract_pure_handshape(h2d: np.ndarray, canonical_right: bool = False, is_left: bool = False) -> np.ndarray:
    """21x2 qo'l nuqtalaridan 50 o'lchamli sof shakl xususiyatini ajratadi."""
    wrist = h2d[0]
    rel = h2d - wrist
    if canonical_right and is_left:
        rel[:, 0] = -rel[:, 0]
    palm = float(np.linalg.norm(rel[9]))
    if palm < 1e-3:
        palm = max(float(np.max(np.linalg.norm(rel, axis=1))), 1e-3)
    norm_rel = rel / palm  # (21, 2)

    coords = norm_rel[1:].reshape(-1)  # 40
    tip_dists = np.array([np.linalg.norm(norm_rel[t]) for t in FINGER_TIPS], dtype=np.float32)  # 5
    pair_dists = np.array([np.linalg.norm(norm_rel[a] - norm_rel[b]) for a, b in PINCH_PAIRS], dtype=np.float32)  # 5
    return np.concatenate([coords, tip_dists, pair_dists]).astype(np.float32)


def _hand_features(h: np.ndarray | None, center: np.ndarray, scale: float) -> np.ndarray:
    out = np.zeros(HAND_FEAT, dtype=np.float32)
    if h is None:
        return out
    h2d = h[:, :2]
    out[0] = 1.0
    out[1:3] = np.clip((h2d[0] - center) / scale, -3.0, 3.0)
    out[3:] = extract_pure_handshape(h2d)
    return out


def frame_features(frame: dict, center: np.ndarray, scale: float) -> tuple[np.ndarray, dict]:
    vec = np.zeros(FRAME_DIM, dtype=np.float32)
    present = {"pose": False, "lh": False, "rh": False}
    p = _arr(frame.get("pose"), POSE_POINTS)
    if p is not None:
        vec[:POSE_FEAT] = np.clip(((p[:POSE_USED, :2] - center) / scale).reshape(-1), -3.0, 3.0)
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
    """So'z va iboralar ketma-ketligi uchun og'irliklangan vektor."""
    mat = resample(sequence_matrix(trim_inactive(frames)), length)
    mat = mat * np.sqrt(FRAME_WEIGHTS)[None, :]
    return mat.reshape(-1)


def handshape_vector(frames: list[dict]) -> np.ndarray:
    """Daktil (harflab ko'rsatish) uchun sof qo'l shakli + lokal siljish vektori (52 o'lcham).

    Kamera oldidagi joylashuvga va o'ng/chap qo'lga bog'liq emas!
    """
    trimmed = trim_inactive(frames)
    shapes = []
    wrists = []
    palms = []
    for f in trimmed:
        rh = _arr(f.get("rh"), HAND_POINTS)
        lh = _arr(f.get("lh"), HAND_POINTS)
        if rh is not None:
            h2d = rh[:, :2]
            shapes.append(extract_pure_handshape(h2d, canonical_right=True, is_left=False))
            wrists.append(h2d[0])
            palms.append(max(float(np.linalg.norm(h2d[9] - h2d[0])), 1e-3))
        elif lh is not None:
            h2d = lh[:, :2]
            shapes.append(extract_pure_handshape(h2d, canonical_right=True, is_left=True))
            wrists.append(np.array([-h2d[0, 0], h2d[0, 1]], dtype=np.float32))
            palms.append(max(float(np.linalg.norm(h2d[9] - h2d[0])), 1e-3))
    if not shapes:
        return np.zeros(HAND_SHAPE_DIM + 2, dtype=np.float32)

    # Harakatning o'rtasidagi barqaror kadrlardan median shakl olamiz
    mid_slice = shapes[len(shapes) // 4: max(1, (3 * len(shapes)) // 4)] or shapes
    med_shape = np.median(np.stack(mid_slice), axis=0)
    w_arr = np.stack(wrists)
    p_med = float(np.median(palms))
    # O' va G' kabi silkitiladigan harflar uchun gorizontal/vertikal amplituda
    amp = np.clip((w_arr.max(axis=0) - w_arr.min(axis=0)) / p_med, 0.0, 2.0) * 0.35
    return np.concatenate([med_shape, amp]).astype(np.float32)
