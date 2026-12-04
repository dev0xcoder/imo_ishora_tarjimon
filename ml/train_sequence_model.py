"""SQLite bazadagi o'zbek imo-ishora namunalaridan PyTorch BiGRU modelini o'qitish skripti.

Talablar:
    pip install torch

Ishga tushirish:
    python ml/train_sequence_model.py --epochs 80
Keyin backendni PyTorch modeli bilan yoqish:
    $env:IMO_RECOGNIZER="torch"; uvicorn app.main:app --port 8000
"""
from __future__ import annotations

import argparse
import random
import sys
import time
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
sys.path.insert(0, str(ROOT / "ml"))

from app import config, db  # noqa: E402
from app.services.features import FRAME_DIM, resample, sequence_matrix, trim_inactive  # noqa: E402


def augment(seq: np.ndarray) -> np.ndarray:
    out = seq.copy()
    # Kichik masshtab tebranishi va shovqin
    scale = random.uniform(0.93, 1.07)
    out *= scale
    out += np.random.normal(0.0, 0.012, size=out.shape).astype(np.float32)
    return out


def main() -> None:
    parser = argparse.ArgumentParser(description="O'zbek imo-ishora tili BiGRU modelini o'qitish")
    parser.add_argument("--epochs", type=int, default=80)
    parser.add_argument("--lr", type=float, default=1e-3)
    parser.add_argument("--hidden", type=int, default=128)
    args = parser.parse_args()

    try:
        import torch
        import torch.nn as nn
        from torch.utils.data import DataLoader, TensorDataset
    except ImportError as exc:
        raise SystemExit("PyTorch o'rnatilmagan. O'rnatish: pip install torch") from exc

    from ml_models import SignGRU

    db.init_db()
    signs = {s["id"]: s for s in db.list_signs()}
    samples = db.all_samples_with_frames()

    by_sign: dict[int, list[np.ndarray]] = {}
    for m in samples:
        sid = m["sign_id"]
        if sid not in signs or len(m["frames"]) < 3:
            continue
        mat = resample(sequence_matrix(trim_inactive(m["frames"])), config.SEQ_LEN)
        by_sign.setdefault(sid, []).append(mat)

    valid_signs = sorted(sid for sid, arrs in by_sign.items() if len(arrs) >= 2)
    if len(valid_signs) < 2:
        raise SystemExit("BiGRU o'qitish uchun kamida 2 ta imo-ishora va har birida kamida 2 tadan namuna bo'lishi kerak.")

    idx_to_sign = valid_signs
    sign_to_idx = {sid: i for i, sid in enumerate(idx_to_sign)}

    X_train, y_train, X_val, y_val = [], [], [], []
    for sid in valid_signs:
        arrs = by_sign[sid][:]
        random.shuffle(arrs)
        n_val = max(1, len(arrs) // 5)
        for a in arrs[:n_val]:
            X_val.append(a)
            y_val.append(sign_to_idx[sid])
        for a in arrs[n_val:]:
            X_train.append(a)
            y_train.append(sign_to_idx[sid])
            for _ in range(3):
                X_train.append(augment(a))
                y_train.append(sign_to_idx[sid])

    train_ds = TensorDataset(torch.tensor(np.stack(X_train)), torch.tensor(y_train, dtype=torch.long))
    val_X = torch.tensor(np.stack(X_val))
    val_y = torch.tensor(y_val, dtype=torch.long)

    loader = DataLoader(train_ds, batch_size=min(32, len(train_ds)), shuffle=True)
    model_cfg = {
        "input_dim": FRAME_DIM,
        "hidden_dim": args.hidden,
        "num_layers": 2,
        "num_classes": len(idx_to_sign),
        "dropout": 0.25,
    }
    model = SignGRU(**model_cfg)
    opt = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=1e-4)
    loss_fn = nn.CrossEntropyLoss()

    t0 = time.time()
    best_acc = 0.0
    best_state = None
    for epoch in range(1, args.epochs + 1):
        model.train()
        for bx, by in loader:
            opt.zero_grad()
            loss = loss_fn(model(bx), by)
            loss.backward()
            opt.step()

        model.eval()
        with torch.no_grad():
            preds = model(val_X).argmax(dim=-1)
            acc = float((preds == val_y).float().mean().item())
            if acc >= best_acc:
                best_acc = acc
                best_state = {k: v.cpu().clone() for k, v in model.state_dict().items()}
        if epoch % 20 == 0 or epoch == args.epochs:
            print(f"[{epoch}/{args.epochs}] val_acc={acc:.3f}")

    out_path = config.MODEL_DIR / "seq_model.pt"
    torch.save(
        {
            "config": model_cfg,
            "state_dict": best_state or model.state_dict(),
            "idx_to_sign": idx_to_sign,
            "labels": {str(sid): signs[sid]["word"] for sid in idx_to_sign},
            "unknown_threshold": 0.6,
            "report": {
                "num_signs": len(idx_to_sign),
                "num_samples": sum(len(by_sign[s]) for s in idx_to_sign),
                "loo_accuracy": round(best_acc, 4),
                "trained_at": time.time(),
                "duration_ms": int((time.time() - t0) * 1000),
            },
        },
        out_path,
    )
    print(f"Saqlandi -> {out_path} (eng yaxshi val_acc={best_acc:.3f})")


if __name__ == "__main__":
    main()
