"""O'zbek tilidagi matnni ovozga aylantirish (Text-to-Speech).

edge-tts kutubxonasi orqali Microsoft'ning o'zbek neyron ovozlari ishlatiladi
(uz-UZ-MadinaNeural - ayol, uz-UZ-SardorNeural - erkak). Internet talab qilinadi.
Boshqa provayder (masalan, Uzbekvoice.ai, Aisha AI) ulash uchun `synthesize` funksiyasini almashtiring.
"""
from __future__ import annotations

import hashlib
from collections import OrderedDict

from .. import config

VOICES = {"ayol": "uz-UZ-MadinaNeural", "erkak": "uz-UZ-SardorNeural"}

_cache: "OrderedDict[str, bytes]" = OrderedDict()
_CACHE_MAX = 64


class TTSUnavailable(RuntimeError):
    pass


async def synthesize(text: str, voice: str | None = None, rate: str = "+0%") -> bytes:
    if not config.TTS_ENABLED:
        raise TTSUnavailable("TTS o'chirilgan")
    voice = VOICES.get(voice or "", voice or config.TTS_VOICE)
    key = hashlib.sha1(f"{voice}|{rate}|{text}".encode()).hexdigest()
    if key in _cache:
        _cache.move_to_end(key)
        return _cache[key]
    try:
        import edge_tts  # type: ignore
    except ImportError as e:  # pragma: no cover
        raise TTSUnavailable("edge-tts o'rnatilmagan") from e
    try:
        communicate = edge_tts.Communicate(text, voice, rate=rate)
        chunks = []
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                chunks.append(chunk["data"])
    except Exception as e:  # noqa: BLE001
        raise TTSUnavailable(f"TTS xizmatiga ulanib bo'lmadi: {e}") from e
    audio = b"".join(chunks)
    if not audio:
        raise TTSUnavailable("Ovoz yaratilmadi")
    _cache[key] = audio
    if len(_cache) > _CACHE_MAX:
        _cache.popitem(last=False)
    return audio
