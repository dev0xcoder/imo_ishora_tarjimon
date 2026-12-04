"""O'zbek imo-ishoralarini tanib olish modeli.

Standart model - og'irliklangan k-eng yaqin qo'shni (kNN) klassifikatori:
  * har bir imo-ishora uchun bir nechta namuna bilan ham ishlaydi;
  * "noma'lum imo-ishora"ni aniqlaydi: agar yangi harakat o'qitilgan namunalardan
    juda uzoq bo'lsa (masofa chegarasi) yoki ikki imo-ishora orasida ikkilansa;
  * o'qitish soniyalar ichida bajariladi, shuning uchun yangi imo-ishora qo'shilganda
    model darhol yangilanadi.

Dataset kattalashganda ml/train_sequence_model.py orqali GRU modelini o'qitib,
IMO_RECOGNIZER=torch sozlamasi bilan almashtirish mumkin (services/torch_recognizer.py).
"""
from __future__ import annotations

import json
import threading
import time
from dataclasses import dataclass, field

import numpy as np

from .. import config, db
from .features import FRAME_DIM, hand_frame_ratio, sequence_vector

MODEL_FILE = config.MODEL_DIR / "knn_model.npz"
META_FILE = config.MODEL_DIR / "knn_meta.json"

DEFAULT_THRESHOLD = 0.9   # bitta namuna bo'lganda ishlatiladigan zaxira chegara
MIN_PROB = 0.55           # eng yaqin sinf ehtimoli shundan past bo'lsa - ikkilanish => noma'lum


@dataclass
class TrainReport:
    trained: bool
    num_signs: int = 0
    num_samples: int = 0
    loo_accuracy: float | None = None
    threshold: float | None = None
    duration_ms: int = 0
    trained_at: float | None = None
    warnings: list[str] = field(default_factory=list)
    per_sign: list[dict] = field(default_factory=list)

    def to_dict(self) -> dict:
        return self.__dict__.copy()


def _distance(X: np.ndarray, x: np.ndarray) -> np.ndarray:
    # O'rtacha kvadrat farqning ildizi (kadr va xususiyatlar soniga bog'liq bo'lmagan masshtab)
    return np.sqrt(np.mean((X - x[None, :]) ** 2, axis=1))


def _pairwise(X: np.ndarray) -> np.ndarray:
    sq = np.sum(X ** 2, axis=1)
    d2 = sq[:, None] + sq[None, :] - 2 * X @ X.T
    d2 = np.maximum(d2, 0) / X.shape[1]
    return np.sqrt(d2)


class KNNRecognizer:
    name = "knn"

    def __init__(self) -> None:
        self.X: np.ndarray | None = None
        self.y: np.ndarray | None = None          # sign_id lar
        self.labels: dict[int, str] = {}          # sign_id -> so'z
        self.threshold: float = DEFAULT_THRESHOLD
        self.report = TrainReport(trained=False)
        self._lock = threading.Lock()

    # ------------------------------------------------------------ training
    def train(self) -> TrainReport:
        t0 = time.time()
        signs = {s["id"]: s for s in db.list_signs()}
        samples = db.all_samples_with_frames()
        vecs, ys = [], []
        for s in samples:
            if s["sign_id"] not in signs or len(s["frames"]) < 3:
                continue
            vecs.append(sequence_vector(s["frames"], config.SEQ_LEN))
            ys.append(s["sign_id"])

        report = TrainReport(trained=False, num_samples=len(vecs))
        if not vecs:
            report.warnings.append("Lug'atda namunalar yo'q. Avval imo-ishoralarni yozib oling.")
            with self._lock:
                self.X, self.y, self.labels, self.report = None, None, {}, report
            self._save()
            return report

        X = np.stack(vecs).astype(np.float32)
        y = np.array(ys)
        classes = sorted(set(ys))
        report.num_signs = len(classes)

        D = _pairwise(X)
        np.fill_diagonal(D, np.inf)

        # Har bir namuna uchun o'z sinfidagi eng yaqin qo'shni masofasi
        intra = []
        for i in range(len(y)):
            same = (y == y[i])
            same[i] = False
            if same.any():
                intra.append(D[i, same].min())
        if intra:
            threshold = float(np.percentile(intra, 90) * 1.6)
        elif len(y) > 1:
            threshold = float(np.median(D[np.isfinite(D)]) * 0.5)
        else:
            threshold = DEFAULT_THRESHOLD
        threshold = float(np.clip(threshold, 0.15, 3.0))

        # Leave-one-out aniqligi (faqat >=2 namunali sinflar uchun)
        correct, total = 0, 0
        per_sign = {c: {"sign_id": int(c), "word": signs[c]["word"], "samples": 0, "correct": 0, "tested": 0} for c in classes}
        for i in range(len(y)):
            per_sign[y[i]]["samples"] += 1
            if (y == y[i]).sum() < 2:
                continue
            pred = y[int(np.argmin(D[i]))]
            total += 1
            per_sign[y[i]]["tested"] += 1
            if pred == y[i]:
                correct += 1
                per_sign[y[i]]["correct"] += 1

        report.loo_accuracy = (correct / total) if total else None
        report.threshold = threshold
        report.trained = True
        report.trained_at = time.time()
        report.per_sign = list(per_sign.values())
        few = [p["word"] for p in report.per_sign if p["samples"] < config.MIN_SAMPLES_RECOMMENDED]
        if few:
            report.warnings.append(
                f"{len(few)} ta imo-ishorada {config.MIN_SAMPLES_RECOMMENDED} tadan kam namuna bor: "
                + ", ".join(few[:10]) + (" ..." if len(few) > 10 else "")
            )
        if len(classes) == 1:
            report.warnings.append("Faqat bitta imo-ishora o'qitilgan - model faqat uni yoki 'noma'lum'ni qaytaradi.")
        report.duration_ms = int((time.time() - t0) * 1000)

        with self._lock:
            self.X, self.y = X, y
            self.labels = {int(c): signs[c]["word"] for c in classes}
            self.threshold = threshold
            self.report = report
        self._save()
        return report

    # ------------------------------------------------------------ inference
    def predict(self, frames: list[dict], top_k: int = 3) -> dict:
        if len(frames) < 3 or hand_frame_ratio(frames) < 0.2:
            return {"status": "no_hands", "message": "Qo'l harakati aniqlanmadi."}
        with self._lock:
            X, y, labels, thr = self.X, self.y, self.labels, self.threshold
        if X is None or y is None or len(y) == 0:
            return {"status": "no_model", "message": "Model hali o'qitilmagan. Avval lug'atga imo-ishoralar qo'shing."}

        x = sequence_vector(frames, config.SEQ_LEN)
        if x.shape[0] != X.shape[1]:
            return {"status": "no_model", "message": "Model eskirgan. Iltimos, qayta o'qiting."}
        d = _distance(X, x)

        # Har bir sinf uchun eng yaqin masofa
        class_d: dict[int, float] = {}
        for c in np.unique(y):
            class_d[int(c)] = float(d[y == c].min())
        ranked = sorted(class_d.items(), key=lambda kv: kv[1])
        dists = np.array([v for _, v in ranked])
        temp = max(thr * 0.25, 1e-3)
        logits = -dists / temp
        probs = np.exp(logits - logits.max())
        probs = probs / probs.sum()

        # Masofaga asoslangan ishonch: chegaraga yaqinlashgani sari kamayadi
        best_id, best_d = ranked[0]
        closeness = float(np.clip(1.0 - best_d / thr, 0.0, 1.0))
        confidence = float(probs[0] * (0.5 + 0.5 * closeness)) if len(ranked) > 1 else 0.5 + 0.5 * closeness

        candidates = [
            {"sign_id": cid, "word": labels.get(cid, "?"), "distance": round(dist, 4), "probability": round(float(p), 4)}
            for (cid, dist), p in list(zip(ranked, probs))[:top_k]
        ]
        result = {
            "distance": round(best_d, 4),
            "threshold": round(thr, 4),
            "confidence": round(confidence, 4),
            "candidates": candidates,
        }
        if best_d > thr:
            result.update(status="unknown", message="Bu imo-ishora hali modelga o'rgatilmagan (noma'lum).")
        elif len(ranked) > 1 and probs[0] < MIN_PROB:
            result.update(status="unknown", message="Imo-ishora aniq emas: bir nechta o'xshash variant bor. Qaytadan ko'rsating.")
        else:
            result.update(status="recognized", sign_id=best_id, word=labels.get(best_id, "?"))
        return result

    # ------------------------------------------------------------ persistence
    def _save(self) -> None:
        if self.X is not None and self.y is not None:
            np.savez_compressed(MODEL_FILE, X=self.X, y=self.y)
        elif MODEL_FILE.exists():
            MODEL_FILE.unlink()
        META_FILE.write_text(
            json.dumps(
                {
                    "labels": {str(k): v for k, v in self.labels.items()},
                    "threshold": self.threshold,
                    "seq_len": config.SEQ_LEN,
                    "frame_dim": FRAME_DIM,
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
            if meta.get("seq_len") != config.SEQ_LEN or meta.get("frame_dim") != FRAME_DIM:
                return False
            data = np.load(MODEL_FILE)
            with self._lock:
                self.X, self.y = data["X"], data["y"]
                self.labels = {int(k): v for k, v in meta["labels"].items()}
                self.threshold = float(meta["threshold"])
                self.report = TrainReport(**meta["report"])
            return True
        except Exception:  # noqa: BLE001 - buzilgan fayl bo'lsa qayta o'qitiladi
            return False

    def status(self) -> dict:
        return {"type": self.name, **self.report.to_dict()}


_recognizer = None
_stale = False


def get_recognizer():
    """Sozlamaga ko'ra modelni qaytaradi (singleton)."""
    global _recognizer
    if _recognizer is None:
        if config.RECOGNIZER == "torch":
            from .torch_recognizer import TorchRecognizer  # ixtiyoriy, PyTorch kerak

            _recognizer = TorchRecognizer()
            if not _recognizer.load():
                raise RuntimeError("PyTorch modeli topilmadi. ml/train_sequence_model.py ni ishga tushiring.")
        else:
            _recognizer = KNNRecognizer()
            if not _recognizer.load():
                _recognizer.train()
    return _recognizer


def mark_dataset_changed() -> None:
    """Dataset o'zgarganda chaqiriladi: AUTO_TRAIN yoqilgan bo'lsa darhol qayta o'qitadi."""
    global _stale
    rec = get_recognizer()
    if config.AUTO_TRAIN and isinstance(rec, KNNRecognizer):
        rec.train()
        _stale = False
    else:
        _stale = True


def is_stale() -> bool:
    return _stale
