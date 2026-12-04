"""O'zbek imo-ishora tili (UzSL) fonologik-kinematik tahlilchisi.

Imo-ishora tilshunosligida (Stokoe / UzbOI mezonlari) har bir imo-ishora 4 parametr bilan belgilanadi:
  1. Qo'l shakli (barmoqlarning yozilganlik va bukilganlik holati)
  2. Kaflar/barmoqlar yo'nalishi (yuqoriga, pastga, ichkariga, oldinga)
  3. Joylashuv (peshona/quloq, og'iz/iyak, ko'krak, neytral makon, ikki qo'lli)
  4. Harakat (turg'un, vertikal tasdiq, gorizontal tebranish, oldinga uzatish, aylanma)

Ushbu modul kNN ketma-ketlik modelini to'ldiradi: foydalanuvchi noutbuk yoki telefon kamerasiga
juda yaqin/uzoq o'tirganda ham asosiy kundalik o'zbek imo-ishoralarini yuqori aniqlikda taniydi.
"""
from __future__ import annotations

import math
import numpy as np

from .features import HAND_POINTS, POSE_POINTS, _arr, trim_inactive


def _finger_states(h2d: np.ndarray) -> dict:
    """21x2 qo'l nuqtalaridan har bir barmoqning ochiq/yopiqligini va yo'nalishini aniqlaydi."""
    w = h2d[0]
    palm = max(float(np.linalg.norm(h2d[9] - w)), 1e-3)

    def ext(pip_i: int, tip_i: int) -> tuple[bool, float]:
        d_tip = float(np.linalg.norm(h2d[tip_i] - w)) / palm
        d_pip = float(np.linalg.norm(h2d[pip_i] - w)) / palm
        is_open = d_tip > d_pip * 1.08 and d_tip > 1.22
        curl = float(np.clip((1.75 - d_tip) / 0.85, 0.0, 1.0))
        return is_open, curl

    d_thumb_w = float(np.linalg.norm(h2d[4] - w)) / palm
    d_thumb_mcp = float(np.linalg.norm(h2d[4] - h2d[5])) / palm
    thumb_open = d_thumb_w > 1.02 and d_thumb_mcp > 0.42

    idx_open, idx_c = ext(6, 8)
    mid_open, mid_c = ext(10, 12)
    rng_open, rng_c = ext(14, 16)
    pnk_open, pnk_c = ext(18, 20)

    pinch_ti = float(np.linalg.norm(h2d[4] - h2d[8])) / palm
    spread_im = float(np.linalg.norm(h2d[8] - h2d[12])) / palm

    # Bosh barmoq yuqoriga / pastga yo'nalgani (y pastga o'sadi!)
    thumb_dy = (h2d[4, 1] - h2d[2, 1]) / palm  # < -0.25 => yuqoriga, > +0.25 => pastga
    index_dy = (h2d[8, 1] - h2d[5, 1]) / palm
    index_dx = (h2d[8, 0] - h2d[5, 0]) / palm

    return {
        "palm": palm,
        "thumb": thumb_open,
        "index": idx_open,
        "middle": mid_open,
        "ring": rng_open,
        "pinky": pnk_open,
        "open_count": int(idx_open) + int(mid_open) + int(rng_open) + int(pnk_open),
        "curls": (0.15 if thumb_open else 0.85, idx_c, mid_c, rng_c, pnk_c),
        "pinch": pinch_ti,
        "spread": spread_im,
        "thumb_dy": thumb_dy,
        "index_dy": index_dy,
        "index_dx": index_dx,
    }


def _reversals(vals: list[float], eps: float) -> int:
    rev = 0
    prev_sign = 0
    for a, b in zip(vals[:-1], vals[1:]):
        d = b - a
        if abs(d) > eps:
            s = 1 if d > 0 else -1
            if prev_sign != 0 and s != prev_sign:
                rev += 1
            prev_sign = s
    return rev


def analyze_kinematics(frames: list[dict]) -> list[tuple[str, float]]:
    """Kadrlar ketma-ketligidan fonologik qoidalar asosida ehtimoliy o'zbek so'zlarini qaytaradi: [(normalized_word, score)]."""
    seq = trim_inactive(frames)
    if len(seq) < 4:
        return []

    dom_hands = []
    two_handed_count = 0
    nose_pts = []
    sh_centers = []
    sh_widths = []

    for f in seq:
        rh = _arr(f.get("rh"), HAND_POINTS)
        lh = _arr(f.get("lh"), HAND_POINTS)
        p = _arr(f.get("pose"), POSE_POINTS)
        if p is not None:
            nose_pts.append(p[0, :2])
            ls, rs = p[1, :2], p[2, :2]
            w = float(np.linalg.norm(ls - rs))
            if 0.05 < w < 1.5:
                sh_centers.append((ls + rs) / 2)
                sh_widths.append(w)
        if rh is not None and lh is not None:
            two_handed_count += 1
        dom = rh if rh is not None else lh
        if dom is not None:
            dom_hands.append((dom[:, :2], "r" if rh is not None else "l"))

    if len(dom_hands) < 3:
        return []

    two_ratio = two_handed_count / len(seq)
    mid_idx = len(dom_hands) // 2
    sample_indices = sorted({len(dom_hands) // 4, mid_idx, (3 * len(dom_hands)) // 4})
    f_states = [_finger_states(dom_hands[i][0]) for i in sample_indices]

    # O'rtacha barmoq holati
    open_4 = round(sum(s["open_count"] for s in f_states) / len(f_states))
    thumb_on = sum(1 for s in f_states if s["thumb"]) > len(f_states) / 2
    idx_on = sum(1 for s in f_states if s["index"]) > len(f_states) / 2
    mid_on = sum(1 for s in f_states if s["middle"]) > len(f_states) / 2
    rng_on = sum(1 for s in f_states if s["ring"]) > len(f_states) / 2
    pnk_on = sum(1 for s in f_states if s["pinky"]) > len(f_states) / 2

    palm = float(np.median([s["palm"] for s in f_states]))
    thumb_dy = float(np.median([s["thumb_dy"] for s in f_states]))
    pinch = float(np.median([s["pinch"] for s in f_states]))

    wrists = [h[0] for h, _ in dom_hands]
    xs = [float(w[0]) for w in wrists]
    ys = [float(w[1]) for w in wrists]
    net_dx = (xs[-1] - xs[0]) / palm
    net_dy = (ys[-1] - ys[0]) / palm
    span_x = (max(xs) - min(xs)) / palm
    span_y = (max(ys) - min(ys)) / palm
    path_len = sum(math.hypot(xs[i + 1] - xs[i], ys[i + 1] - ys[i]) for i in range(len(xs) - 1)) / palm
    x_rev = _reversals(xs, palm * 0.08)
    y_rev = _reversals(ys, palm * 0.08)

    # Tana/yuzga nisbatan joylashuv
    near_chest = False
    near_mouth = False
    near_ear_temple = False
    if sh_centers and nose_pts:
        sc = np.median(np.stack(sh_centers), axis=0)
        sw = float(np.median(sh_widths))
        nose = np.median(np.stack(nose_pts), axis=0)
        w_med = np.median(np.stack(wrists), axis=0)
        tip_med = np.median(np.stack([h[8] for h, _ in dom_hands]), axis=0)

        # Ko'krak markazi: yelkalar o'rtasi atrofida
        if abs(w_med[0] - sc[0]) < sw * 0.42 and -0.15 * sw < (w_med[1] - sc[1]) < 0.65 * sw:
            near_chest = True
        # Og'iz/iyak: burundan biroz pastda
        mouth_pt = np.array([nose[0], nose[1] + 0.22 * sw])
        if float(np.linalg.norm(tip_med - mouth_pt)) < sw * 0.42 or float(np.linalg.norm(w_med - mouth_pt)) < sw * 0.48:
            near_mouth = True
        # Quloq/chakka: burun balandligida, biroz yonda
        if abs(w_med[1] - nose[1]) < sw * 0.45 and 0.18 * sw < abs(w_med[0] - nose[0]) < 0.85 * sw:
            near_ear_temple = True

    matches: list[tuple[str, float]] = []

    def add(word: str, score: float) -> None:
        matches.append((word, round(score, 4)))

    # ---------------- 1-qo'lli aniq imo-ishoralar ----------------
    if two_ratio < 0.45:
        # YAXSHI (Thumbs up: faqat bosh barmoq ochiq va yuqoriga)
        if thumb_on and open_4 == 0 and thumb_dy < -0.22:
            add("yaxshi", 0.92)

        # YOMON (Thumbs down: faqat bosh barmoq ochiq va pastga)
        if thumb_on and open_4 == 0 and thumb_dy > 0.20:
            add("yomon", 0.90)

        # SEVAMAN (ILY: bosh barmoq + ko'rsatkich + jimjiloq ochiq, o'rta va nomsiz yopiq)
        if thumb_on and idx_on and pnk_on and not mid_on and not rng_on:
            add("sevaman", 0.91)

        # TELEFON (Shaka quloq oldida: bosh barmoq + jimjiloq ochiq, qolgan 3 tasi yopiq)
        if thumb_on and pnk_on and not idx_on and not mid_on and not rng_on:
            if near_ear_temple or span_y < 0.6:
                add("telefon", 0.88)

        # YO'Q (Ko'rsatkich yoki 2 barmoq gorizontal chap-o'ngga tebranishi)
        if idx_on and not rng_on and not pnk_on and (x_rev >= 2 or span_x > 0.55) and span_x > span_y * 1.15:
            add("yo'q", 0.90)

        # HA (Musht yuqori-pastga silkinishi)
        if open_4 == 0 and not (thumb_on and abs(thumb_dy) > 0.25) and (y_rev >= 2 or span_y > 0.45) and span_y > span_x:
            add("ha", 0.88)

        # SALOM / XAYR (Ochiq kaft 4-5 barmoq bilan silkitish)
        if open_4 >= 4 and (x_rev >= 1 or span_x > 0.45) and not near_chest:
            add("salom", 0.90)

        # ASSALOMU ALAYKUM (Ochiq tekis kaft ko'krak/yurak ustiga qo'yiladi)
        if open_4 >= 4 and near_chest and span_x < 0.55:
            add("assalomu alaykum", 0.91)

        # KECHIRASIZ (Ko'krak ustida aylanma silash harakati)
        if open_4 >= 3 and near_chest and path_len > 0.7 and span_x >= 0.25 and span_y >= 0.25:
            add("kechirasiz", 0.86)

        # RAHMAT (Iyak/og'iz yoki ko'krakdan oldinga-pastga uzatish)
        if open_4 >= 3 and net_dy > 0.35 and (near_mouth or near_chest) and x_rev <= 1:
            add("rahmat", 0.88)

        # OVQAT / SUV (Og'iz oldida chimchilangan barmoqlar yoki C-piyola)
        if near_mouth and open_4 <= 3 and pinch < 0.55:
            add("ovqat", 0.85)
        elif near_mouth and 1 <= open_4 <= 4 and net_dy < -0.25:
            add("suv", 0.84)

        # MEN (Ko'rsatkich barmoq ko'krakka ishora qiladi, tebranmasdan)
        if idx_on and open_4 == 1 and near_chest and span_x < 0.45:
            add("men", 0.87)

        # SIZ (Ko'rsatkich barmoq oldinga/tashqariga barqaror ishora, ko'krakda emas)
        if idx_on and open_4 == 1 and not near_chest and not near_mouth and span_x < 0.32 and span_y < 0.32:
            if abs(f_states[-1]["index_dy"]) < 0.55:
                add("siz", 0.78)

        # Statik raqamlar (1..5): barmoqlar tik yuqoriga, harakatsiz ushlab turilganda
        if span_x < 0.35 and span_y < 0.35 and not near_chest and not near_mouth:
            if open_4 == 1 and idx_on and not thumb_on and f_states[-1]["index_dy"] < -0.55:
                add("bir", 0.82)
            elif open_4 == 2 and idx_on and mid_on and not thumb_on:
                add("ikki", 0.83)
            elif open_4 == 2 and idx_on and mid_on and thumb_on:
                add("uch", 0.84)
            elif open_4 == 4 and not thumb_on:
                add("to'rt", 0.84)
            elif open_4 == 4 and thumb_on and x_rev == 0:
                add("besh", 0.80)

    # ---------------- 2-qo'lli aniq imo-ishoralar ----------------
    else:
        # KITOB (Ikki yassi kaft yonma-yon ochiladi)
        if open_4 >= 3:
            # Ikkala bilak orasidagi masofa o'zgarishi
            both = [( _arr(f.get("lh"), HAND_POINTS)[:, :2], _arr(f.get("rh"), HAND_POINTS)[:, :2] )
                    for f in seq if f.get("lh") is not None and f.get("rh") is not None]
            if len(both) >= 3:
                d_start = float(np.linalg.norm(both[0][0][0] - both[0][1][0])) / palm
                d_end = float(np.linalg.norm(both[-1][0][0] - both[-1][1][0])) / palm
                d_tips = float(np.linalg.norm(both[-1][0][8] - both[-1][1][8])) / palm
                if d_start < 1.3 and 0.8 < d_end < 2.4 and abs(both[-1][0][0, 1] - both[-1][1][0, 1]) / palm < 0.6:
                    if d_tips < 0.55 and both[-1][0][8, 1] < both[-1][0][0, 1] - 0.5 * palm:
                        add("uy", 0.86)
                    elif d_end > d_start + 0.15:
                        add("kitob", 0.84)
                if d_end > 2.6 and open_4 >= 4:
                    add("nima", 0.83)

        # YORDAM (Bir qo'l mushti ikkinchi ochiq kaft ustida yuqoriga ko'tariladi)
        both_f = [
            (_finger_states(_arr(f.get("lh"), HAND_POINTS)[:, :2]), _finger_states(_arr(f.get("rh"), HAND_POINTS)[:, :2]))
            for f in seq if f.get("lh") is not None and f.get("rh") is not None
        ]
        if both_f and net_dy < -0.25:
            ls_mid, rs_mid = both_f[len(both_f) // 2]
            if (ls_mid["open_count"] >= 3 and rs_mid["open_count"] == 0) or (rs_mid["open_count"] >= 3 and ls_mid["open_count"] == 0):
                add("yordam", 0.85)

    matches.sort(key=lambda kv: kv[1], reverse=True)
    return matches
