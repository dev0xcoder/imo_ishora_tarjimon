"""O'zbek imo-ishora tili ketma-ketliklarini tanib olish uchun chuqur neyron tarmoq (BiGRU + Temporal Attention)."""
from __future__ import annotations

import torch
import torch.nn as nn


class SignGRU(nn.Module):
    def __init__(
        self,
        input_dim: int = 157,
        hidden_dim: int = 128,
        num_layers: int = 2,
        num_classes: int = 10,
        dropout: float = 0.25,
    ) -> None:
        super().__init__()
        self.proj = nn.Sequential(
            nn.Linear(input_dim, hidden_dim),
            nn.LayerNorm(hidden_dim),
            nn.GELU(),
            nn.Dropout(dropout),
        )
        self.gru = nn.GRU(
            hidden_dim,
            hidden_dim,
            num_layers=num_layers,
            batch_first=True,
            bidirectional=True,
            dropout=dropout if num_layers > 1 else 0.0,
        )
        self.attn = nn.Linear(hidden_dim * 2, 1)
        self.head = nn.Sequential(
            nn.LayerNorm(hidden_dim * 2),
            nn.Dropout(dropout),
            nn.Linear(hidden_dim * 2, num_classes),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        # x: (B, T, input_dim)
        h = self.proj(x)
        out, _ = self.gru(h)  # (B, T, 2*hidden_dim)
        weights = torch.softmax(self.attn(out), dim=1)  # (B, T, 1)
        pooled = (out * weights).sum(dim=1)
        return self.head(pooled)
