"""O'zbek tili matnini qayta ishlash: normallashtirish, kirill->lotin, tokenlash, qo'shimchalarni ajratish."""
from __future__ import annotations

import re

APOSTROPHES = "ʻʼ‘’`´'ʹ′"
_APOS_RE = re.compile(f"[{re.escape(APOSTROPHES)}]")

_CYR = {
    "а": "a", "б": "b", "в": "v", "г": "g", "д": "d", "ё": "yo", "ж": "j", "з": "z", "и": "i",
    "й": "y", "к": "k", "л": "l", "м": "m", "н": "n", "о": "o", "п": "p", "р": "r", "с": "s", "т": "t",
    "у": "u", "ф": "f", "х": "x", "ц": "s", "ч": "ch", "ш": "sh", "щ": "sh", "ъ": "'", "ь": "", "ы": "i",
    "э": "e", "ю": "yu", "я": "ya", "ў": "o'", "қ": "q", "ғ": "g'", "ҳ": "h",
}
_CYR_VOWELS = set("аеёиоуэюяў")


def cyrillic_to_latin(text: str) -> str:
    out = []
    prev = ""
    for ch in text:
        low = ch.lower()
        if low == "е":
            # So'z boshida yoki unlidan keyin "ye", aks holda "e"
            lat = "ye" if (not prev or not prev.isalpha() or prev.lower() in _CYR_VOWELS or prev.lower() in "ъь") else "e"
        elif low in _CYR:
            lat = _CYR[low]
        else:
            out.append(ch)
            prev = ch
            continue
        if ch.isupper() and lat:
            lat = lat[0].upper() + lat[1:]
        out.append(lat)
        prev = ch
    return "".join(out)


def normalize_text(text: str) -> str:
    """Kichik harf, yagona apostrof ('), kirill -> lotin, ortiqcha bo'shliqlarsiz."""
    text = cyrillic_to_latin(text)
    text = _APOS_RE.sub("'", text)
    text = text.lower()
    text = re.sub(r"\s+", " ", text)
    return text.strip()


_TOKEN_RE = re.compile(r"[a-z0-9]+(?:'[a-z0-9]*)*")


def tokenize(text: str) -> list[str]:
    """Normallashtirilgan matnni so'zlarga ajratadi (o' va g' harflaridagi apostrof saqlanadi)."""
    norm = normalize_text(text)
    tokens = []
    for t in _TOKEN_RE.findall(norm):
        t = t.lstrip("'")
        while t.endswith("'") and not t.endswith(("o'", "g'")):
            t = t[:-1]
        if t:
            tokens.append(t)
    return tokens


def normalize_key(text: str) -> str:
    """Lug'at kaliti: tokenlar bo'shliq bilan birlashtiriladi."""
    return " ".join(tokenize(text))


# O'zbek alifbosi (lotin): ikki belgili harflar birinchi tekshiriladi
DIGRAPHS = ("o'", "g'", "sh", "ch", "ng")
ALPHABET = [
    "a", "b", "d", "e", "f", "g", "h", "i", "j", "k", "l", "m", "n", "o", "p", "q", "r", "s", "t",
    "u", "v", "x", "y", "z", "o'", "g'", "sh", "ch", "ng",
]


def split_letters(word: str) -> list[str]:
    """So'zni o'zbek alifbosi harflariga ajratadi (daktil / barmoq alifbosi uchun)."""
    letters, i = [], 0
    while i < len(word):
        two = word[i:i + 2]
        if two in DIGRAPHS:
            letters.append(two)
            i += 2
        elif word[i] == "'":
            letters.append("'")  # tutuq belgisi
            i += 1
        else:
            letters.append(word[i])
            i += 1
    return letters


# Ko'p uchraydigan qo'shimchalar (so'z o'zagini topish uchun). Uzunlari birinchi.
SUFFIXES = sorted(
    {
        # ko'plik va egalik
        "lar", "larim", "laring", "lari", "larimiz", "laringiz",
        "im", "ing", "i", "si", "imiz", "ingiz", "miz", "ngiz", "m", "ng",
        # kelishiklar
        "ning", "ni", "ga", "ka", "qa", "da", "ta", "dan", "tan", "dagi", "gacha", "dek", "day", "cha",
        # fe'l shakllari
        "di", "dim", "ding", "dik", "dingiz", "dilar", "yapti", "yapman", "yapsan", "yapmiz", "yapsiz",
        "moqda", "moqchi", "gan", "kan", "qan", "ib", "b", "sa", "may", "ma", "mas", "man", "san",
        "siz", "sizlar", "miz", "ylik", "lik", "chi", "dir", "yman", "aman", "ay", "a", "y",
        # yuklamalar
        "mi", "chi", "u", "yu", "ku", "da", "ham",
    },
    key=len,
    reverse=True,
)


def stem_candidates(word: str, max_depth: int = 3, min_len: int = 2) -> list[str]:
    """So'zdan qo'shimchalarni ketma-ket olib tashlab, mumkin bo'lgan o'zaklar ro'yxatini qaytaradi.

    Masalan: "yaxshimisiz" -> ["yaxshimisiz", "yaxshimi", "yaxshi", ...]
    Natija uzun o'zakdan qisqasiga qarab tartiblanadi.
    """
    seen = {word}
    frontier = [word]
    for _ in range(max_depth):
        nxt = []
        for w in frontier:
            for suf in SUFFIXES:
                if w.endswith(suf) and len(w) - len(suf) >= min_len:
                    stem = w[: -len(suf)]
                    if stem not in seen:
                        seen.add(stem)
                        nxt.append(stem)
        frontier = nxt
    return sorted(seen, key=len, reverse=True)


def compose_sentence(words: list[str]) -> str:
    """Tanib olingan so'zlardan o'qilishi qulay gap tuzadi (bosh harf va nuqta)."""
    words = [w.strip() for w in words if w and w.strip()]
    if not words:
        return ""
    text = " ".join(words)
    text = text[0].upper() + text[1:]
    if text[-1] not in ".?!":
        text += "."
    return text


__all__ = [
    "normalize_text", "normalize_key", "tokenize", "split_letters", "stem_candidates",
    "compose_sentence", "cyrillic_to_latin", "ALPHABET",
]
