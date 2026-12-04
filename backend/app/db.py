"""SQLite ma'lumotlar bazasi qatlami (standart kutubxona sqlite3)."""
from __future__ import annotations

import json
import sqlite3
import threading
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import Any, Iterator

from . import config

_lock = threading.Lock()

SCHEMA = """
CREATE TABLE IF NOT EXISTS signs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    word TEXT NOT NULL,
    normalized TEXT NOT NULL UNIQUE,
    category TEXT NOT NULL DEFAULT 'soz',
    description TEXT NOT NULL DEFAULT '',
    verified INTEGER NOT NULL DEFAULT 0,
    source TEXT NOT NULL DEFAULT '',
    reference_sample_id INTEGER,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS samples (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sign_id INTEGER NOT NULL REFERENCES signs(id) ON DELETE CASCADE,
    frames TEXT NOT NULL,
    fps REAL NOT NULL DEFAULT 30,
    frame_count INTEGER NOT NULL,
    signer TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_samples_sign ON samples(sign_id);
CREATE TABLE IF NOT EXISTS history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    direction TEXT NOT NULL,
    input TEXT NOT NULL,
    output TEXT NOT NULL,
    meta TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
);
"""


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _connect() -> sqlite3.Connection:
    conn = sqlite3.connect(config.DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


@contextmanager
def get_conn() -> Iterator[sqlite3.Connection]:
    with _lock:
        conn = _connect()
        try:
            yield conn
            conn.commit()
        finally:
            conn.close()


def init_db() -> None:
    with get_conn() as conn:
        conn.executescript(SCHEMA)


def row_to_dict(row: sqlite3.Row | None) -> dict[str, Any] | None:
    return dict(row) if row is not None else None


# ---------------------------------------------------------------- signs
def list_signs(q: str | None = None, category: str | None = None) -> list[dict]:
    sql = (
        "SELECT s.*, (SELECT COUNT(*) FROM samples m WHERE m.sign_id = s.id) AS sample_count "
        "FROM signs s WHERE 1=1"
    )
    args: list[Any] = []
    if q:
        sql += " AND (s.normalized LIKE ? OR s.word LIKE ?)"
        args += [f"%{q.lower()}%", f"%{q}%"]
    if category:
        sql += " AND s.category = ?"
        args.append(category)
    sql += " ORDER BY s.word COLLATE NOCASE"
    with get_conn() as conn:
        return [dict(r) for r in conn.execute(sql, args).fetchall()]


def get_sign(sign_id: int) -> dict | None:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT s.*, (SELECT COUNT(*) FROM samples m WHERE m.sign_id = s.id) AS sample_count "
            "FROM signs s WHERE s.id = ?",
            (sign_id,),
        ).fetchone()
        return row_to_dict(row)


def get_sign_by_normalized(normalized: str) -> dict | None:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM signs WHERE normalized = ?", (normalized,)).fetchone()
        return row_to_dict(row)


def create_sign(word: str, normalized: str, category: str, description: str, verified: bool, source: str) -> dict:
    with get_conn() as conn:
        cur = conn.execute(
            "INSERT INTO signs (word, normalized, category, description, verified, source, created_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?)",
            (word, normalized, category, description, int(verified), source, now_iso()),
        )
        sign_id = cur.lastrowid
    return get_sign(sign_id)  # type: ignore[arg-type]


def update_sign(sign_id: int, fields: dict[str, Any]) -> dict | None:
    allowed = {"word", "normalized", "category", "description", "verified", "source", "reference_sample_id"}
    fields = {k: v for k, v in fields.items() if k in allowed}
    if fields:
        sets = ", ".join(f"{k} = ?" for k in fields)
        with get_conn() as conn:
            conn.execute(f"UPDATE signs SET {sets} WHERE id = ?", (*fields.values(), sign_id))
    return get_sign(sign_id)


def delete_sign(sign_id: int) -> None:
    with get_conn() as conn:
        conn.execute("DELETE FROM samples WHERE sign_id = ?", (sign_id,))
        conn.execute("DELETE FROM signs WHERE id = ?", (sign_id,))


# ---------------------------------------------------------------- samples
def add_sample(sign_id: int, frames: list[dict], fps: float, signer: str) -> dict:
    with get_conn() as conn:
        cur = conn.execute(
            "INSERT INTO samples (sign_id, frames, fps, frame_count, signer, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            (sign_id, json.dumps(frames, separators=(",", ":")), fps, len(frames), signer, now_iso()),
        )
        sample_id = cur.lastrowid
    return {"id": sample_id, "sign_id": sign_id, "fps": fps, "frame_count": len(frames), "signer": signer}


def list_samples(sign_id: int) -> list[dict]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT id, sign_id, fps, frame_count, signer, created_at FROM samples WHERE sign_id = ? ORDER BY id",
            (sign_id,),
        ).fetchall()
        return [dict(r) for r in rows]


def get_sample(sample_id: int) -> dict | None:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM samples WHERE id = ?", (sample_id,)).fetchone()
    if row is None:
        return None
    d = dict(row)
    d["frames"] = json.loads(d["frames"])
    return d


def delete_sample(sample_id: int) -> None:
    with get_conn() as conn:
        conn.execute("UPDATE signs SET reference_sample_id = NULL WHERE reference_sample_id = ?", (sample_id,))
        conn.execute("DELETE FROM samples WHERE id = ?", (sample_id,))


def all_samples_with_frames(sign_id: int | None = None) -> list[dict]:
    sql = "SELECT m.id, m.sign_id, m.frames, m.fps FROM samples m"
    args: tuple = ()
    if sign_id is not None:
        sql += " WHERE m.sign_id = ?"
        args = (sign_id,)
    with get_conn() as conn:
        rows = conn.execute(sql + " ORDER BY m.id", args).fetchall()
    out = []
    for r in rows:
        d = dict(r)
        d["frames"] = json.loads(d["frames"])
        out.append(d)
    return out


# ---------------------------------------------------------------- history
def add_history(direction: str, input_text: str, output_text: str, meta: dict | None = None) -> dict:
    with get_conn() as conn:
        cur = conn.execute(
            "INSERT INTO history (direction, input, output, meta, created_at) VALUES (?, ?, ?, ?, ?)",
            (direction, input_text, output_text, json.dumps(meta or {}, ensure_ascii=False), now_iso()),
        )
        hid = cur.lastrowid
        row = conn.execute("SELECT * FROM history WHERE id = ?", (hid,)).fetchone()
    return _history_row(row)


def _history_row(row: sqlite3.Row) -> dict:
    d = dict(row)
    d["meta"] = json.loads(d.get("meta") or "{}")
    return d


def list_history(limit: int = 50, direction: str | None = None) -> list[dict]:
    sql = "SELECT * FROM history"
    args: list[Any] = []
    if direction:
        sql += " WHERE direction = ?"
        args.append(direction)
    sql += " ORDER BY id DESC LIMIT ?"
    args.append(limit)
    with get_conn() as conn:
        return [_history_row(r) for r in conn.execute(sql, args).fetchall()]


def delete_history(history_id: int | None = None) -> None:
    with get_conn() as conn:
        if history_id is None:
            conn.execute("DELETE FROM history")
        else:
            conn.execute("DELETE FROM history WHERE id = ?", (history_id,))
