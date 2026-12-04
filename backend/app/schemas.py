"""API so'rov va javob sxemalari (Pydantic)."""
from __future__ import annotations

from typing import Any, Literal, Optional

from pydantic import BaseModel, Field

CATEGORIES = ["soz", "ibora", "harf", "raqam", "savol", "boshqa"]


class SignCreate(BaseModel):
    word: str = Field(..., min_length=1, max_length=120, description="O'zbekcha so'z yoki ibora")
    category: str = Field("soz")
    description: str = Field("", max_length=1000)
    verified: bool = Field(False, description="Imo-ishora tili mutaxassisi tomonidan tasdiqlanganmi")
    source: str = Field("", max_length=300, description="Manba: kim ko'rsatgan / qaysi lug'at")


class SignUpdate(BaseModel):
    word: Optional[str] = Field(None, min_length=1, max_length=120)
    category: Optional[str] = None
    description: Optional[str] = Field(None, max_length=1000)
    verified: Optional[bool] = None
    source: Optional[str] = Field(None, max_length=300)
    reference_sample_id: Optional[int] = None


class SampleCreate(BaseModel):
    frames: list[dict[str, Any]] = Field(..., min_length=3, max_length=600)
    fps: float = Field(30, gt=0, le=120)
    signer: str = Field("", max_length=120)


class RecognizeRequest(BaseModel):
    frames: list[dict[str, Any]] = Field(..., min_length=1, max_length=600)
    provisional: bool = False
    mode: Literal["words", "dactyl", "all"] = "words"


class TextTranslateRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=2000)
    save_history: bool = True


class HistoryCreate(BaseModel):
    direction: Literal["sign_to_text", "text_to_sign"]
    input: str = Field("", max_length=4000)
    output: str = Field(..., max_length=4000)
    meta: dict[str, Any] = Field(default_factory=dict)


class ComposeRequest(BaseModel):
    words: list[str]
