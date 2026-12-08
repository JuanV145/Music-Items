from datetime import date, time
from typing import Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


class BandInstrumentCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)

    @field_validator("name")
    @classmethod
    def trim_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("El nombre del instrumento no puede estar vacío")
        return cleaned


class BandInstrumentResponse(BaseModel):
    id: int
    name: str
    sort_order: int
    created_at: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class BandMusicianCreate(BaseModel):
    user_id: Optional[int] = None
    name: Optional[str] = Field(default=None, min_length=1, max_length=150)
    email: Optional[EmailStr] = None
    instrument_ids: List[int] = Field(default_factory=list)

    @field_validator("name")
    @classmethod
    def trim_name(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return value
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("El nombre del músico no puede estar vacío")
        return cleaned


class BandMusicianUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=150)
    email: Optional[EmailStr] = None
    instrument_ids: Optional[List[int]] = None

    @field_validator("name")
    @classmethod
    def trim_name(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return value
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("El nombre del músico no puede estar vacío")
        return cleaned


class BandMusicianResponse(BaseModel):
    id: int
    name: str
    email: str
    instruments: List[BandInstrumentResponse] = Field(default_factory=list)
    created_at: Optional[str] = None
    updated_at: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class BandEventSongSummary(BaseModel):
    id: int
    title: str
    artist: Optional[str] = None
    key_root: str
    key_mode: str
    youtube_url: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class BandEventCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    event_date: date
    event_time: time
    location: Optional[str] = Field(default=None, max_length=200)
    instrument_ids: List[int] = Field(default_factory=list)
    instrument_quantities: Optional[Dict[int, int]] = None
    song_ids: List[int] = Field(default_factory=list)

    @field_validator("name")
    @classmethod
    def trim_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("El nombre del evento no puede estar vacío")
        return cleaned


class BandEventUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=200)
    event_date: Optional[date] = None
    event_time: Optional[time] = None
    location: Optional[str] = Field(default=None, max_length=200)
    instrument_ids: Optional[List[int]] = None
    instrument_quantities: Optional[Dict[int, int]] = None
    song_ids: Optional[List[int]] = None

    @field_validator("name")
    @classmethod
    def trim_name(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return value
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("El nombre del evento no puede estar vacío")
        return cleaned


class BandAssignmentRequest(BaseModel):
    instrument_id: int
    musician_id: Optional[int] = None
    user_id: Optional[int] = None
    slot_index: int = Field(default=1, ge=1, le=20)
    rsvp_status: Optional[Literal["pending", "confirmed", "declined"]] = None


class BandAssignmentRsvpUpdate(BaseModel):
    rsvp_status: Literal["pending", "confirmed", "declined"]


class BandSubstituteRequest(BaseModel):
    musician_id: Optional[int] = None
    user_id: Optional[int] = None


class BandSubstituteRespondRequest(BaseModel):
    accept: bool


class PendingSubstitutionResponse(BaseModel):
    assignment_id: int
    event_id: int
    event_name: str
    event_date: str
    event_time: str
    location: Optional[str] = None
    instrument_name: str
    original_musician_name: Optional[str] = None


class BandEventAssignmentsUpdate(BaseModel):
    assignments: List[BandAssignmentRequest] = Field(default_factory=list)


class BandEventAssignmentResponse(BaseModel):
    id: int
    event_id: int
    slot_index: int = 1
    instrument: Optional[BandInstrumentResponse] = None
    musician: Optional[BandMusicianResponse] = None
    notified_at: Optional[str] = None
    rsvp_status: Literal["pending", "confirmed", "declined"] = "pending"
    rsvp_responded_at: Optional[str] = None
    is_cancelled: bool = False
    replaced_musician_name: Optional[str] = None
    substitute_musician: Optional[BandMusicianResponse] = None
    substitute_status: Optional[Literal["pending", "accepted", "declined"]] = None
    substitute_email_status: Optional[Literal["sent", "simulated", "failed", "no_email"]] = None
    substitute_email_error: Optional[str] = None
    created_at: Optional[str] = None
    updated_at: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class BandEventResponse(BaseModel):
    id: int
    name: str
    event_date: str
    event_time: str
    location: Optional[str] = None
    last_notified_at: Optional[str] = None
    instruments: List[BandInstrumentResponse] = Field(default_factory=list)
    songs: List[BandEventSongSummary] = Field(default_factory=list)
    instrument_quantities: Dict[str, int] = Field(default_factory=dict)
    assignments: List[BandEventAssignmentResponse] = Field(default_factory=list)
    created_at: Optional[str] = None
    updated_at: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class BandNotificationMessage(BaseModel):
    musician_name: str
    email: str
    instrument: str
    subject: str
    body: str
    status: str = "pending"
    error: Optional[str] = None


class BandNotificationPreviewResponse(BaseModel):
    mode: Literal["preview", "smtp"]
    smtp_configured: bool
    warning: Optional[str] = None
    messages: List[BandNotificationMessage] = Field(default_factory=list)


class BandNotificationSendResponse(BandNotificationPreviewResponse):
    sent: int = 0
    simulated: int = 0
    failed: int = 0
