"""O'zbek imo-ishoralarini tanib olish gibrid AI modeli.

Ikki ixtisoslashgan model + fonologik-kinematik UzSL tahlilchi ansambli:
  1. So'z va iboralar (mode="words"):
     - Holistik kNN ketma-ketlik modeli (UzSLR-50 + UzbOI lug'ati + foydalanuvchi namunalari);
     - Fonologik-kinematik UzSL qoidalari (kameraga yaqinlik va tana kesilishiga chidamli).
  2. Daktil alifbosi (mode="dactyl"):
     - 52 o'lchamli sof qo'l shakli va lokal siljish kNN modeli (Mrkomiljon 2 800 MediaPipe
       namunasi asosida, kameradagi joylashuvga va o'ng/chap qo'lga bog'liq emas).
"""
from __future__ import annotations

import json
import threading
import time
from dataclasses import dataclass, field

import numpy as np

from .. import config, db
from .features import FRAME_DIM, HAND_SHAPE_DIM, hand_frame_ratio, handshape_vector, sequence_vector
from .kinematic_uzsl import analyze_kinematics

MODEL_FILE = config.MODEL_DIR / "knn_model_v2.npz"
META_FILE = config.MODEL_DIR / "knn_meta_v2.json"

DEFAULT_THRESHOLD = 0.95
DEFAULT_DACTYL_THRESHOLD = 0.42
MIN_PROB = 0.34


@dataclass
class TrainReport:
    trained: bool
    num_signs: int = 0
    num_word_signs: int = 0
    num_dactyl_signs: int = 0
    num_samples: int = 0
    loo_accuracy: float | None = None
    threshold: float | None = None
    dactyl_threshold: float | None = None
    duration_ms: int = 0
    trained_at: float | None = None
    warnings: list[str] = field(default_factory=list)
    per_sign: list[dict] = field(default_factory=list)

    def to_dict(self) -> dict:
        return self.__dict__.copy()


def _distance(X: np.ndarray, x: np.ndarray) -> np.ndarray:
    return np.sqrt(np.mean((X - x[None, :]) ** 2, axis=1))


def _pairwise(X: np.ndarray) -> np.ndarray:
    sq = np.sum(X ** 2, axis=1)
    d2 = sq[:, None] + sq[None, :] - 2 * X @ X.T
    d2 = np.maximum(d2, 0) / X.shape[1]
    return np.sqrt(d2)


def _calibrate_threshold(X: np.ndarray, y: np.ndarray, default: float, lo: float, hi: float, mult: float) -> tuple[float, int, int, dict[int, int]]:
    if len(y) == 0:
        return default, 0, 0, {}
    D = _pairwise(X)
    np.fill_diagonal(D, np.inf)
    intra = []
    for i in range(len(y)):
        same = y == y[i]
        same[i] = False
        if same.any():
            intra.append(D[i, same].min())
    if intra:
        thr = float(np.percentile(intra, 92) * mult)
    elif len(y) > 1:
        thr = float(np.median(D[np.isfinite(D)]) * 0.65)
    else:
        thr = default
    thr = float(np.clip(thr, lo, hi))

    correct, total = 0, 0
    per_correct: dict[int, int] = {}
    for i in range(len(y)):
        if (y == y[i]).sum() < 2:
            continue
        pred = int(y[int(np.argmin(D[i]))])
        total += 1
        if pred == int(y[i]):
            correct += 1
            per_correct[int(y[i])] = per_correct.get(int(y[i]), 0) + 1
    return thr, correct, total, per_correct


class KNNRecognizer:
    name = "knn"

    def __init__(self) -> None:
        self.X_words: np.ndarray | None = None
        self.y_words: np.ndarray | None = None
        self.X_dactyl: np.ndarray | None = None
        self.y_dactyl: np.ndarray | None = None
        self.labels: dict[int, str] = {}
        self.norm_to_id: dict[str, int] = {}
        self.categories: dict[int, str] = {}
        self.threshold: float = DEFAULT_THRESHOLD
        self.dactyl_threshold: float = DEFAULT_DACTYL_THRESHOLD
        self.report = TrainReport(trained=False)
        self._lock = threading.Lock()

    # ------------------------------------------------------------ training
    def train(self) -> TrainReport:
        t0 = time.time()
        signs = {s["id"]: s for s in db.list_signs()}
        samples = db.all_samples_with_frames()

        word_vecs, word_ys = [], []
        dactyl_vecs, dactyl_ys = [], []
        counts: dict[int, int] = {}

        for s in samples:
            sid = s["sign_id"]
            if sid not in signs or len(s["frames"]) < 3:
                continue
            counts[sid] = counts.get(sid, 0) + 1
            if signs[sid]["category"] == "harf":
                dactyl_vecs.append(handshape_vector(s["frames"]))
                dactyl_ys.append(sid)
            else:
                word_vecs.append(sequence_vector(s["frames"], config.SEQ_LEN))
                word_ys.append(sid)

        total_samples = len(word_vecs) + len(dactyl_vecs)
        report = TrainReport(trained=False, num_samples=total_samples)
        if total_samples == 0:
            report.warnings.append("Lug'atda namunalar yo'q. Avval imo-ishoralarni yozib oling.")
            with self._lock:
                self.X_words = self.y_words = self.X_dactyl = self.y_dactyl = None
                self.labels, self.norm_to_id, self.categories, self.report = {}, {}, {}, report
            self._save()
            return report

        Xw = np.stack(word_vecs).astype(np.float32) if word_vecs else np.zeros((0, config.SEQ_LEN * FRAME_DIM), dtype=np.float32)
        yw = np.array(word_ys, dtype=np.int64)
        Xd = np.stack(dactyl_vecs).astype(np.float32) if dactyl_vecs else np.zeros((0, HAND_SHAPE_DIM + 2), dtype=np.float32)
        yd = np.array(dactyl_ys, dtype=np.int64)

        thr_w, cw, tw, pc_w = _calibrate_threshold(Xw, yw, DEFAULT_THRESHOLD, 0.20, 2.2, 1.85)
        thr_d, cd, td, pc_d = _calibrate_threshold(Xd, yd, DEFAULT_DACTYL_THRESHOLD, 0.14, 0.85, 1.95)

        classes = sorted(counts.keys())
        report.trained = True
        report.num_signs = len(classes)
        report.num_word_signs = len(set(word_ys))
        report.num_dactyl_signs = len(set(dactyl_ys))
        report.loo_accuracy = ((cw + cd) / (tw + td)) if (tw + td) else None
        report.threshold = thr_w
        report.dactyl_threshold = thr_d
        report.trained_at = time.time()
        report.per_sign = [
            {
                "sign_id": int(c),
                "word": signs[c]["word"],
                "category": signs[c]["category"],
                "samples": counts[c],
                "correct": pc_w.get(c, 0) + pc_d.get(c, 0),
                "tested": counts[c] if counts[c] >= 2 else 0,
            }
            for c in classes
        ]
        few = [p["word"] for p in report.per_sign if p["samples"] < config.MIN_SAMPLES_RECOMMENDED]
        if few:
            report.warnings.append(
                f"{len(few)} ta imo-ishorada {config.MIN_SAMPLES_RECOMMENDED} tadan kam namuna bor: "
                + ", ".join(few[:8]) + (" ..." if len(few) > 8 else "")
            )
        report.duration_ms = int((time.time() - t0) * 1000)

        with self._lock:
            self.X_words, self.y_words = Xw, yw
            self.X_dactyl, self.y_dactyl = Xd, yd
            self.labels = {int(c): signs[c]["word"] for c in classes}
            self.norm_to_id = {signs[c]["normalized"]: int(c) for c in classes}
            self.categories = {int(c): signs[c]["category"] for c in classes}
            self.threshold = thr_w
            self.dactyl_threshold = thr_d
            self.report = report
        self._save()
        return report

    # ------------------------------------------------------------ inference
    def predict(self, frames: list[dict], mode: str = "words", top_k: int = 3) -> dict:
        if len(frames) < 3 or hand_frame_ratio(frames) < 0.2:
            return {"status": "no_hands", "message": "Qo'l harakati aniqlanmadi."}

        with self._lock:
            Xw, yw = self.X_words, self.y_words
            Xd, yd = self.X_dactyl, self.y_dactyl
            labels = dict(self.labels)
            norm_to_id = dict(self.norm_to_id)
            thr_w, thr_d = self.threshold, self.dactyl_threshold

        has_w = Xw is not None and yw is not None and len(yw) > 0
        has_d = Xd is not None and yd is not None and len(yd) > 0
        if not has_w and not has_d:
            return {"status": "no_model", "message": "Model hali o'qitilmagan. Avval lug'atga imo-ishoralar qo'shing."}

        if mode == "dactyl":
            if not has_d:
                return {"status": "no_model", "message": "Daktil harflari lug'atda topilmadi."}
            return self._predict_dactyl(frames, Xd, yd, labels, thr_d, top_k)

        if not has_w and has_d:
            return self._predict_dactyl(frames, Xd, yd, labels, thr_d, top_k)

        res_w = self._predict_words(frames, Xw, yw, labels, norm_to_id, thr_w, top_k)
        if mode == "all" and res_w["status"] == "unknown" and has_d:
            res_d = self._predict_dactyl(frames, Xd, yd, labels, thr_d, top_k)
            if res_d["status"] == "recognized" and res_d.get("confidence", 0) >= 0.68:
                return res_d
        return res_w

    def _predict_dactyl(
        self, frames: list[dict], Xd: np.ndarray, yd: np.ndarray, labels: dict[int, str], thr: float, top_k: int
    ) -> dict:
        x = handshape_vector(frames)
        d = _distance(Xd, x)
        class_d = {int(c): float(d[yd == c].min()) for c in np.unique(yd)}
        ranked = sorted(class_d.items(), key=lambda kv: kv[1])
        dists = np.array([v for _, v in ranked])
        temp = max(thr * 0.22, 1e-3)
        logits = -dists / temp
        probs = np.exp(logits - logits.max())
        probs = probs / probs.sum()

        best_id, best_d = ranked[0]
        top2_prob = float(probs[0] / (probs[0] + probs[1])) if len(probs) > 1 else 1.0
        closeness = float(np.clip(1.0 - best_d / (thr * 1.15), 0.0, 1.0))
        conf = float(0.45 * top2_prob + 0.55 * closeness)
        cands = [
            {"sign_id": cid, "word": labels.get(cid, "?"), "distance": round(dist, 4), "probability": round(float(p), 4)}
            for (cid, dist), p in list(zip(ranked, probs))[:top_k]
        ]
        res = {"distance": round(best_d, 4), "threshold": round(thr, 4), "confidence": round(conf, 4), "candidates": cands, "mode": "dactyl"}
        if best_d > thr * 1.12:
            res.update(status="unknown", message="Daktil harfi aniqlanmadi. Barmoqlar shaklini aniqroq ko'rsating.")
        else:
            res.update(status="recognized", sign_id=best_id, word=labels.get(best_id, "?"))
        return res

    def _predict_words(
        self,
        frames: list[dict],
        Xw: np.ndarray,
        yw: np.ndarray,
        labels: dict[int, str],
        norm_to_id: dict[str, int],
        thr: float,
        top_k: int,
    ) -> dict:
        x = sequence_vector(frames, config.SEQ_LEN)
        if x.shape[0] != Xw.shape[1]:
            return {"status": "no_model", "message": "Model eskirgan. Iltimos, qayta o'qiting."}
        d = _distance(Xw, x)

        class_d = {int(c): float(d[yw == c].min()) for c in np.unique(yw)}
        ranked = sorted(class_d.items(), key=lambda kv: kv[1])
        dists = np.array([v for _, v in ranked])
        temp = max(thr * 0.22, 1e-3)
        logits = -dists / temp
        probs = np.exp(logits - logits.max())
        probs = probs / probs.sum()

        # Top-1 va Top-2 o'rtasidagi nisbiy ishonch (lug'at hajmi K ga bog'liq bo'lmaydi!)
        best_id, best_d = ranked[0]
        top2_prob = float(probs[0] / (probs[0] + probs[1])) if len(probs) > 1 else 1.0
        closeness = float(np.clip(1.0 - best_d / thr, 0.0, 1.0))
        knn_conf = float(0.45 * top2_prob + 0.55 * closeness)

        cands = [
            {"sign_id": cid, "word": labels.get(cid, "?"), "distance": round(dist, 4), "probability": round(float(p), 4)}
            for (cid, dist), p in list(zip(ranked, probs))[:top_k]
        ]

        # Fonologik-kinematik ansambl: agar kNN kamera burchagi sababli ikkilansa,
        # lekin UzSL fonologik qoidasi lug'atdagi imo-ishorani yuqori ishonch bilan tasdiqlasa
        kin_matches = analyze_kinematics(frames)
        kin_hit: tuple[int, float] | None = None
        for norm_word, score in kin_matches:
            if norm_word in norm_to_id:
                kin_hit = (norm_to_id[norm_word], score)
                break

        # 1) kNN o'zi ishonchli topdi
        if best_d <= thr and (len(ranked) == 1 or top2_prob >= 0.56):
            if kin_hit and kin_hit[0] == best_id:
                knn_conf = max(knn_conf, kin_hit[1])
            elif kin_hit and kin_hit[1] >= 0.90 and best_d > thr * 0.78:
                # Kinematik shakl juda aniq (masalan Yaxshi / Salom / Yo'q / Men), kamera masofasi esa farqli
                kid, kscore = kin_hit
                return {
                    "status": "recognized",
                    "sign_id": kid,
                    "word": labels.get(kid, "?"),
                    "distance": round(class_d.get(kid, best_d), 4),
                    "threshold": round(thr, 4),
                    "confidence": round(kscore, 4),
                    "candidates": cands,
                    "mode": "words",
                }
            return {
                "status": "recognized",
                "sign_id": best_id,
                "word": labels.get(best_id, "?"),
                "distance": round(best_d, 4),
                "threshold": round(thr, 4),
                "confidence": round(max(knn_conf, 0.58), 4),
                "candidates": cands,
                "mode": "words",
            }

        # 2) kNN masofasi chegaradan oshdi (boshqa xona/kamera burchagi), lekin kinematik tahlilchi aniq topdi
        if kin_hit and kin_hit[1] >= 0.80:
            kid, kscore = kin_hit
            if not any(c["sign_id"] == kid for c in cands):
                cands = [{"sign_id": kid, "word": labels.get(kid, "?"), "distance": round(class_d.get(kid, best_d), 4), "probability": round(kscore, 4)}] + cands[: top_k - 1]
            return {
                "status": "recognized",
                "sign_id": kid,
                "word": labels.get(kid, "?"),
                "distance": round(class_d.get(kid, best_d), 4),
                "threshold": round(thr, 4),
                "confidence": round(kscore, 4),
                "candidates": cands,
                "mode": "words",
            }

        return {
            "status": "unknown",
            "message": "Imo-ishora aniq tanilmadi. Harakatni aniqroq ko'rsating yoki «Daktil» rejimida harflab yozing.",
            "distance": round(best_d, 4),
            "threshold": round(thr, 4),
            "confidence": round(knn_conf, 4),
            "candidates": cands,
            "mode": "words",
        }

    # ------------------------------------------------------------ persistence
    def _save(self) -> None:
        if self.X_words is not None and self.X_dactyl is not None:
            np.savez_compressed(
                MODEL_FILE,
                Xw=self.X_words,
                yw=self.y_words,
                Xd=self.X_dactyl,
                yd=self.y_dactyl,
            )
        elif MODEL_FILE.exists():
            MODEL_FILE.unlink()
        META_FILE.write_text(
            json.dumps(
                {
                    "labels": {str(k): v for k, v in self.labels.items()},
                    "norm_to_id": self.norm_to_id,
                    "categories": {str(k): v for k, v in self.categories.items()},
                    "threshold": self.threshold,
                    "dactyl_threshold": self.dactyl_threshold,
                    "seq_len": config.SEQ_LEN,
                    "frame_dim": FRAME_DIM,
                    "hand_dim": HAND_SHAPE_DIM + 2,
                    "report": self.report.to_dict(),
                },
                ensure_ascii=False,
                indent=2,
            ),
            encoding="utf-8",
        )

    def load(self) -> bool:
        if not (MODEL_FILE.exists() and META_FILE.exists()):
            return False
        try:
            meta = json.loads(META_FILE.read_text(encoding="utf-8"))
            if (
                meta.get("seq_len") != config.SEQ_LEN
                or meta.get("frame_dim") != FRAME_DIM
                or meta.get("hand_dim") != HAND_SHAPE_DIM + 2
            ):
                return False
            # Bazadagi joriy imo-ishoralar soni bilan mosligini tekshiramiz
            db_count = len(db.list_signs())
            if db_count != len(meta.get("labels", {})):
                return False
            data = np.load(MODEL_FILE)
            with self._lock:
                self.X_words, self.y_words = data["Xw"], data["yw"]
                self.X_dactyl, self.y_dactyl = data["Xd"], data["yd"]
                self.labels = {int(k): v for k, v in meta["labels"].items()}
                self.norm_to_id = {k: int(v) for k, v in meta.get("norm_to_id", {}).items()}
                self.categories = {int(k): v for k, v in meta.get("categories", {}).items()}
                self.threshold = float(meta["threshold"])
                self.dactyl_threshold = float(meta.get("dactyl_threshold", DEFAULT_DACTYL_THRESHOLD))
                self.report = TrainReport(**meta["report"])
            return True
        except Exception:
            return False

    def status(self) -> dict:
        return {"type": self.name, **self.report.to_dict()}


_recognizer = None
_stale = False


def get_recognizer():
    global _recognizer
    if _recognizer is None:
        if config.RECOGNIZER == "torch":
            from .torch_recognizer import TorchRecognizer

            _recognizer = TorchRecognizer()
            if not _recognizer.load():
                raise RuntimeError("PyTorch modeli topilmadi. ml/train_sequence_model.py ni ishga tushiring.")
        else:
            _recognizer = KNNRecognizer()
            if not _recognizer.load():
                _recognizer.train()
    return _recognizer


def mark_dataset_changed() -> None:
    global _stale
    rec = get_recognizer()
    if config.AUTO_TRAIN and isinstance(rec, KNNRecognizer):
        rec.train()
        _stale = False
    else:
        _stale = True


def is_stale() -> bool:
    return _stale
