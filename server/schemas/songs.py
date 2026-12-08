import re
from typing import Optional
from urllib.parse import parse_qs, urlparse

from pydantic import BaseModel, ConfigDict, field_validator

_YOUTUBE_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")


def normalize_youtube_url(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    try:
        parsed = urlparse(cleaned)
    except ValueError as exc:
        raise ValueError("Enlace de YouTube no válido") from exc

    host = (parsed.hostname or "").lower()
    video_id: Optional[str] = None
    if host == "youtu.be":
        video_id = parsed.path.lstrip("/").split("/")[0]
    elif host.endswith("youtube.com") or host.endswith("youtube-nocookie.com"):
        if parsed.path == "/watch":
            video_id = (parse_qs(parsed.query).get("v") or [None])[0]
        elif parsed.path.startswith("/embed/"):
            video_id = parsed.path.split("/embed/", 1)[1].split("/")[0]
        elif parsed.path.startswith("/shorts/"):
            video_id = parsed.path.split("/shorts/", 1)[1].split("/")[0]

    if not video_id or not _YOUTUBE_ID_RE.match(video_id):
        raise ValueError("Enlace de YouTube no válido")
    return f"https://youtu.be/{video_id}"


class SongBase(BaseModel):
    title: str
    artist: Optional[str] = None
    key_root: str
    key_mode: str = ""
    tempo: str
    time_signature: str
    structure: Optional[str] = None
    chords_lyrics: str
    youtube_url: Optional[str] = None

    @field_validator("youtube_url")
    @classmethod
    def validate_youtube_url(cls, value: Optional[str]) -> Optional[str]:
        return normalize_youtube_url(value)


class SongCreate(SongBase):
    pass


class SongUpdate(BaseModel):
    title: Optional[str] = None
    artist: Optional[str] = None
    key_root: Optional[str] = None
    key_mode: Optional[str] = None
    tempo: Optional[str] = None
    time_signature: Optional[str] = None
    structure: Optional[str] = None
    chords_lyrics: Optional[str] = None
    youtube_url: Optional[str] = None

    @field_validator("youtube_url")
    @classmethod
    def validate_youtube_url(cls, value: Optional[str]) -> Optional[str]:
        return normalize_youtube_url(value)


class SongResponse(SongBase):
    id: int
    created_at: str
    updated_at: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)
