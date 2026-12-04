"""O'zbek tilidagi matnni imo-ishoralar ketma-ketligiga aylantirish.

Algoritm:
  1. Matn normallashtiriladi (kirill -> lotin, apostroflar, kichik harf) va tokenlanadi.
  2. Lug'atdagi ko'p so'zli iboralar ("assalomu alaykum", "ovqat tayyorlash" va h.k.) eng uzun moslik bo'yicha topiladi.
  3. O'zbek tili sinonimlari va og'zaki nutq shakllari tekshiriladi ("qalaysiz" -> "qanday", "tashakkur" -> "rahmat").
  4. Morfologik qo'shimchalar olib tashlanib, so'z o'zagi lug'atdan va sinonimlardan qidiriladi ("yaxshimisiz" -> "yaxshi").
  5. Lug'atda alohida imo-ishorasi bo'lmagan so'zlar (atoqli otlar, shahar nomlari va b.) 29 harfli
     o'zbek daktil alifbosi orqali harfma-harf ko'rsatiladi.
"""
from __future__ import annotations

from .. import db
from .uzbek_text import normalize_text, split_letters, stem_candidates, tokenize

LETTER_CATEGORY = "harf"

# Keng tarqalgan o'zbek sinonimlari, sonlar va so'zlashuv shakllarini lug'atdagi tayanch imo-ishoralarga bog'lash
SYNONYMS: dict[str, str] = {
    "assalom": "assalomu alaykum",
    "vaalaykum": "assalomu alaykum",
    "salomlashish": "salom",
    "tashakkur": "rahmat",
    "minnatdorman": "rahmat",
    "minnatdor": "rahmat",
    "uzr": "kechirasiz",
    "afsus": "kechirasiz",
    "ko'rishguncha": "xayr",
    "albatta": "ha",
    "xo'p": "ha",
    "xop": "ha",
    "mayli": "ha",
    "to'g'ri": "ha",
    "emas": "yo'q",
    "hech": "yo'q",
    "zo'r": "yaxshi",
    "ajoyib": "yaxshi",
    "a'lo": "yaxshi",
    "durust": "yaxshi",
    "tinch": "yaxshi",
    "sen": "siz",
    "o'zim": "men",
    "mening": "men",
    "menga": "men",
    "sizga": "siz",
    "sizning": "siz",
    "senga": "siz",
    "yordam berish": "yordam",
    "ko'mak": "yordam",
    "qalay": "qanday",
    "qalaysiz": "qanday",
    "qanaqa": "qanday",
    "ahvol": "qanday",
    "qayer": "qayerda",
    "qani": "qayerda",
    "nechada": "qachon",
    "taom": "ovqat",
    "osh": "ovqat",
    "non": "ovqat",
    "yeyish": "ovqat",
    "pishirish": "ovqat tayyorlash",
    "ichish": "suv",
    "ichimlik": "suv",
    "choy": "suv",
    "piyola": "stakan",
    "doktor": "shifokor",
    "vrach": "shifokor",
    "tabib": "shifokor",
    "kasalxona": "shifokor",
    "shifoxona": "shifokor",
    "kasal": "og'riq",
    "betob": "og'riq",
    "universitet": "maktab",
    "kollej": "maktab",
    "litsey": "maktab",
    "dars": "maktab",
    "o'qish": "kitob",
    "daftar": "kitob",
    "darslik": "kitob",
    "xonadon": "uy",
    "xona": "uy",
    "manzil": "uy",
    "ota": "oila",
    "ona": "oila",
    "aka": "oila",
    "uka": "oila",
    "opa": "oila",
    "singil": "oila",
    "qarindosh": "oila",
    "o'rtoq": "do'st",
    "birodar": "do'st",
    "mehnat": "ish",
    "ishlash": "ish",
    "xizmat": "ish",
    "izlash": "qidirish",
    "topish": "qidirish",
    "boshlash": "boshlanishi",
    "tugash": "oxiri",
    "tamom": "oxiri",
    "ozoda": "toza",
    "sovuq": "qish",
    # Raqamlar
    "1": "bir",
    "2": "ikki",
    "3": "uch",
    "4": "to'rt",
    "5": "besh",
    "6": "olti",
    "7": "yetti",
    "8": "sakkiz",
    "9": "to'qqiz",
    "10": "o'n",
}

# Lotin alifbosidagi C va W harflari uchrasa o'zbek tovushdosh harfiga yo'naltirish
LETTER_FALLBACK = {"c": "s", "w": "v"}


def _dictionary() -> tuple[dict[str, dict], dict[str, dict], int]:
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
        # 1) Ko'p so'zli iboralar va aniq moslik (sinonim iboralar bilan)
        for n in range(min(max(max_len, 2), len(tokens) - i), 0, -1):
            phrase = " ".join(tokens[i:i + n])
            target = SYNONYMS.get(phrase, phrase)
            if target in words:
                match_kind = "phrase" if n > 1 else ("synonym" if target != phrase else "exact")
                items.append({"type": "sign", "text": phrase, "match": match_kind, **_sign_ref(words[target])})
                i += n
                matched = True
                break
        if matched:
            continue

        tok = tokens[i]
        # 2) Morfologik o'zak va o'zak sinonimlari bo'yicha qidirish
        for stem in stem_candidates(tok)[1:]:
            target = SYNONYMS.get(stem, stem)
            if target in words:
                items.append({"type": "sign", "text": tok, "match": "stem", "stem": target, **_sign_ref(words[target])})
                matched = True
                break

        if not matched:
            # Ko'p xonali sonlar (masalan "25" -> "2", "5")
            if tok.isdigit() and all(SYNONYMS.get(ch) in words for ch in tok):
                for ch in tok:
                    w_obj = words[SYNONYMS[ch]]
                    items.append({"type": "sign", "text": ch, "match": "exact", **_sign_ref(w_obj)})
                i += 1
                continue

            # 3) Daktil alifbosi (29 ta o'zbek harfi orqali harflab ko'rsatish)
            raw_parts = [p for p in split_letters(tok) if p != "'"]
            parts = [LETTER_FALLBACK.get(p, p) for p in raw_parts]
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
