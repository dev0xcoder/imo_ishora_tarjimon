"""O'zbek tilidagi matnni imo-ishoralar ketma-ketligiga aylantirish.

Algoritm:
  1. Matn normallashtiriladi (kirill -> lotin, apostroflar, kichik harf) va tokenlanadi.
  2. Lug'atdagi ko'p so'zli iboralar (masalan "assalomu alaykum") eng uzun moslik bo'yicha topiladi.
  3. Topilmagan so'zlar uchun qo'shimchalar olib tashlanib, o'zak lug'atdan qidiriladi
     ("yaxshimisiz" -> "yaxshi").
  4. Shunda ham topilmasa - so'z daktil (barmoq) alifbosi bilan harfma-harf ko'rsatiladi,
     agar barcha harflar lug'atda yozib olingan bo'lsa.
  5. Aks holda so'z "noma'lum" deb belgilanadi va foydalanuvchiga ochiq ko'rsatiladi
     (soxta animatsiya ko'rsatilmaydi).
"""
from __future__ import annotations

from .. import db
from .uzbek_text import normalize_text, split_letters, stem_candidates, tokenize

LETTER_CATEGORY = "harf"


def _dictionary() -> tuple[dict[str, dict], dict[str, dict], int]:
    """normalized -> sign (faqat namunasi borlar), harflar lug'ati, eng uzun ibora uzunligi."""
    words: dict[str, dict] = {}
    letters: dict[str, dict] = {}
    max_len = 1
    for s in db.list_signs():
        if s["sample_count"] <= 0:
            continue
        key = s["normalized"]
        if s["category"] == LETTER_CATEGORY:
            letters[key] = s
        else:
            words[key] = s
            max_len = max(max_len, len(key.split(" ")))
    return words, letters, max_len


def _sign_ref(s: dict) -> dict:
    return {"sign_id": s["id"], "word": s["word"], "verified": bool(s["verified"])}


def translate_text(text: str) -> dict:
    words, letters, max_len = _dictionary()
    tokens = tokenize(text)
    items: list[dict] = []
    i = 0
    while i < len(tokens):
        matched = False
        # 1) Ko'p so'zli iboralar va aniq moslik
        for n in range(min(max_len, len(tokens) - i), 0, -1):
            phrase = " ".join(tokens[i:i + n])
            if phrase in words:
                items.append({"type": "sign", "text": phrase, "match": "phrase" if n > 1 else "exact", **_sign_ref(words[phrase])})
                i += n
                matched = True
                break
        if matched:
            continue

        tok = tokens[i]
        # 2) O'zak bo'yicha qidirish
        for stem in stem_candidates(tok)[1:]:
            if stem in words:
                items.append({"type": "sign", "text": tok, "match": "stem", "stem": stem, **_sign_ref(words[stem])})
                matched = True
                break
        if not matched:
            # 3) Daktil alifbosi (raqamlar ham alohida belgilar sifatida)
            parts = split_letters(tok)
            parts = [p for p in parts if p != "'"]
            missing = sorted({p for p in parts if p not in letters})
            if parts and not missing:
                items.append({
                    "type": "fingerspell",
                    "text": tok,
                    "letters": [{"letter": p, **_sign_ref(letters[p])} for p in parts],
                })
            else:
                items.append({"type": "unknown", "text": tok, "missing_letters": missing})
        i += 1

    known = sum(1 for it in items if it["type"] != "unknown")
    return {
        "input": text,
        "normalized": normalize_text(text),
        "tokens": tokens,
        "items": items,
        "coverage": round(known / len(items), 3) if items else 0.0,
        "dictionary_size": len(words),
        "alphabet_size": len(letters),
    }
