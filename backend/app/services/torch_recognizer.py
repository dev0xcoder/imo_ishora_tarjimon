"""Ixtiyoriy: PyTorch GRU modeli bilan tanib olish (katta dataset uchun).

Model ml/train_sequence_model.py orqali o'qitiladi va backend/models/seq_model.pt ga saqlanadi.
Ishlatish: IMO_RECOGNIZER=torch muhit o'zgaruvchisi bilan backendni ishga tushiring.
"""
from __future__ import annotations

import numpy as np

from .. import config
from .features import hand_frame_ratio, resample, sequence_matrix, trim_inactive

MODEL_PATH = config.MODEL_DIR / "seq_model.pt"


class TorchRecognizer:
    name = "torch"

    def __init__(self) -> None:
        self.model = None
        self.labels: dict[int, str] = {}
        self.idx_to_sign: list[int] = []
        self.unknown_threshold = 0.6
        self.meta: dict = {}

    def load(self) -> bool:
        if not MODEL_PATH.exists():
            return False
        import sys
        import torch  # noqa: WPS433

        ml_dir = str(config.BASE_DIR.parent / "ml")
        if ml_dir not in sys.path:
            sys.path.insert(0, ml_dir)
        from ml_models import SignGRU  # type: ignore

        ckpt = torch.load(MODEL_PATH, map_location="cpu", weights_only=False)
        self.model = SignGRU(**ckpt["config"])
        self.model.load_state_dict(ckpt["state_dict"])
        self.model.eval()
        self.idx_to_sign = ckpt["idx_to_sign"]
        self.labels = {int(k): v for k, v in ckpt["labels"].items()}
        self.unknown_threshold = ckpt.get("unknown_threshold", 0.6)
        self.meta = ckpt.get("report", {})
        return True

    def train(self):  # pragma: no cover
        raise RuntimeError("Torch modeli ml/train_sequence_model.py orqali o'qitiladi.")

    def predict(self, frames: list[dict], top_k: int = 3) -> dict:
        import torch

        if len(frames) < 3 or hand_frame_ratio(frames) < 0.2:
            return {"status": "no_hands", "message": "Qo'l harakati aniqlanmadi."}
        x = resample(sequence_matrix(trim_inactive(frames)), config.SEQ_LEN)
        with torch.no_grad():
            logits = self.model(torch.from_numpy(x[None]).float())
            probs = torch.softmax(logits, dim=-1)[0].numpy()
        order = np.argsort(-probs)[:top_k]
        cands = [
            {"sign_id": self.idx_to_sign[i], "word": self.labels[self.idx_to_sign[i]], "probability": round(float(probs[i]), 4)}
            for i in order
        ]
        best = cands[0]
        res = {"confidence": best["probability"], "candidates": cands}
        if best["probability"] < self.unknown_threshold:
            res.update(status="unknown", message="Bu imo-ishora hali modelga o'rgatilmagan (noma'lum).")
        else:
            res.update(status="recognized", sign_id=best["sign_id"], word=best["word"])
        return res

    def status(self) -> dict:
        return {"type": self.name, "trained": self.model is not None, **self.meta}
