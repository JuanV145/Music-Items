import json
from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    LargeBinary,
    String,
    Table,
    Text,
    Time,
    UniqueConstraint,
)
from sqlalchemy.sql import false, func
from database import Base
from sqlalchemy.orm import relationship


band_musician_instruments = Table(
    "band_musician_instruments",
    Base.metadata,
    Column("musician_id", Integer, ForeignKey("band_musicians.id"), primary_key=True),
    Column("instrument_id", Integer, ForeignKey("band_instruments.id"), primary_key=True),
)


band_event_instruments = Table(
    "band_event_instruments",
    Base.metadata,
    Column("event_id", Integer, ForeignKey("band_events.id"), primary_key=True),
    Column("instrument_id", Integer, ForeignKey("band_instruments.id"), primary_key=True),
)


band_event_songs = Table(
    "band_event_songs",
    Base.metadata,
    Column("event_id", Integer, ForeignKey("band_events.id"), primary_key=True),
    Column("song_id", Integer, ForeignKey("songs.id"), primary_key=True),
)


class Song(Base):
    __tablename__ = "songs"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(200), nullable=False)
    artist = Column(String(200), nullable=True)
    key_root = Column(String(10), nullable=False)  # e.g., "C", "G#", "Bb"
    key_mode = Column(String(2), nullable=False)   # "" for major, "m" for minor
    tempo = Column(String(10), nullable=False)     # BPM as string
    time_signature = Column(String(10), nullable=False)  # e.g., "4/4", "3/4"
    structure = Column(Text, nullable=True)        # JSON or text structure
    chords_lyrics = Column(Text, nullable=False)   # The actual song content
    youtube_url = Column(String(255), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    def to_dict(self):
        return {
            "id": self.id,
            "title": self.title,
            "artist": self.artist,
            "key_root": self.key_root,
            "key_mode": self.key_mode,
            "tempo": self.tempo,
            "time_signature": self.time_signature,
            "structure": self.structure,
            "chords_lyrics": self.chords_lyrics,
            "youtube_url": self.youtube_url,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None
        }

class DawProject(Base):
    __tablename__ = "daw_projects"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    name = Column(String(200), nullable=False)
    tempo = Column(Integer, nullable=False, default=120)  # BPM
    time_signature = Column(String(10), nullable=False, default='4/4')
    transpose = Column(Integer, nullable=False, default=0)  # semitones
    # Bloqueo optimista: se incrementa en cada guardado del proyecto.
    version = Column(Integer, nullable=False, default=1, server_default='1')
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    owner = relationship("User", back_populates="daw_projects")
    tracks = relationship("DawTrack", back_populates="project", cascade="all, delete-orphan")

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "tempo": self.tempo,
            "time_signature": self.time_signature,
            "transpose": self.transpose,
            "version": self.version,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
            "tracks": [track.to_dict() for track in self.tracks]
        }

class DawTrack(Base):
    __tablename__ = "daw_tracks"

    id = Column(Integer, primary_key=True, index=True)
    project_id = Column(Integer, ForeignKey("daw_projects.id"), nullable=False)
    name = Column(String(200), nullable=False)
    audio_file_path = Column(String(500), nullable=False)  # path to the stored audio file
    audio_data = Column(LargeBinary, nullable=True)  # respaldo permanente en PostgreSQL/SQLite
    volume = Column(Float, nullable=False, default=1.0)
    pan = Column(Float, nullable=False, default=0.0)
    muted = Column(Boolean, nullable=False, default=False)
    solo = Column(Boolean, nullable=False, default=False)
    clip_offset = Column(Float, nullable=False, default=0.0)  # start offset in seconds
    clip_duration = Column(Float, nullable=False)  # duration to play in seconds
    color = Column(String(7), nullable=True)
    source_offset = Column(Float, nullable=False, default=0.0)
    pitch_semitones = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    # Relationship to project
    project = relationship("DawProject", back_populates="tracks")

    def to_dict(self):
        return {
            "id": self.id,
            "project_id": self.project_id,
            "name": self.name,
            "audio_file_path": self.audio_file_path,
            "volume": self.volume,
            "pan": self.pan,
            "muted": self.muted,
            "solo": self.solo,
            "clip_offset": self.clip_offset,
            "clip_duration": self.clip_duration,
            "color": self.color,
            "source_offset": self.source_offset,
            "pitch_semitones": self.pitch_semitones,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None
        }


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(150), unique=True, index=True, nullable=False)
    email = Column(String(255), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    role = Column(String(32), nullable=False, default="bandleader", server_default="bandleader")
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    daw_projects = relationship("DawProject", back_populates="owner")

    def to_dict(self):
        return {
            "id": self.id,
            "username": self.username,
            "email": self.email,
            "role": self.role or "bandleader",
            "is_active": self.is_active,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None
        }


class BandInstrument(Base):
    __tablename__ = "band_instruments"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(80), unique=True, nullable=False)
    sort_order = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    musicians = relationship(
        "BandMusician",
        secondary=band_musician_instruments,
        back_populates="instruments",
    )
    events = relationship(
        "BandEvent",
        secondary=band_event_instruments,
        back_populates="instruments",
    )
    assignments = relationship(
        "BandEventAssignment",
        back_populates="instrument",
        cascade="all, delete-orphan",
    )

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "sort_order": self.sort_order,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class BandMusician(Base):
    __tablename__ = "band_musicians"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(150), nullable=False)
    email = Column(String(255), unique=True, nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    instruments = relationship(
        "BandInstrument",
        secondary=band_musician_instruments,
        back_populates="musicians",
        order_by="BandInstrument.sort_order",
    )
    assignments = relationship(
        "BandEventAssignment",
        foreign_keys="BandEventAssignment.musician_id",
        back_populates="musician",
        cascade="all, delete-orphan",
    )

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "email": self.email,
            "instruments": [
                instrument.to_dict()
                for instrument in sorted(self.instruments, key=lambda item: (item.sort_order, item.id))
            ],
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class BandEvent(Base):
    __tablename__ = "band_events"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(200), nullable=False)
    event_date = Column(Date, nullable=False)
    event_time = Column(Time, nullable=False)
    location = Column(String(200), nullable=True)
    slot_quantities = Column(Text, nullable=False, default="{}", server_default="{}")
    last_notified_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    instruments = relationship(
        "BandInstrument",
        secondary=band_event_instruments,
        back_populates="events",
        order_by="BandInstrument.sort_order",
    )
    songs = relationship(
        "Song",
        secondary=band_event_songs,
        order_by="Song.title",
    )
    assignments = relationship(
        "BandEventAssignment",
        back_populates="event",
        cascade="all, delete-orphan",
    )

    def get_instrument_quantities(self) -> dict[int, int]:
        try:
            raw = json.loads(self.slot_quantities or "{}")
        except (TypeError, ValueError):
            raw = {}
        quantities: dict[int, int] = {}
        for instrument in self.instruments:
            val = raw.get(str(instrument.id), 1)
            try:
                qty = int(val)
            except (TypeError, ValueError):
                qty = 1
            quantities[instrument.id] = max(1, min(qty, 20))
        return quantities

    def to_dict(self):
        sorted_instruments = sorted(self.instruments, key=lambda item: (item.sort_order, item.id))
        quantities = self.get_instrument_quantities()
        return {
            "id": self.id,
            "name": self.name,
            "event_date": self.event_date.isoformat() if self.event_date else None,
            "event_time": self.event_time.strftime("%H:%M:%S") if self.event_time else None,
            "location": self.location,
            "last_notified_at": self.last_notified_at.isoformat() if self.last_notified_at else None,
            "instruments": [instrument.to_dict() for instrument in sorted_instruments],
            "songs": [
                {
                    "id": song.id,
                    "title": song.title,
                    "artist": song.artist,
                    "key_root": song.key_root,
                    "key_mode": song.key_mode,
                    "youtube_url": song.youtube_url,
                }
                for song in sorted(self.songs, key=lambda item: (item.title.lower(), item.id))
            ],
            "instrument_quantities": {
                str(instrument.id): quantities.get(instrument.id, 1)
                for instrument in sorted_instruments
            },
            "assignments": [
                assignment.to_dict()
                for assignment in sorted(
                    self.assignments,
                    key=lambda item: (item.instrument.sort_order, item.instrument.id, item.slot_index or 1),
                )
            ],
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class BandEventAssignment(Base):
    __tablename__ = "band_event_assignments"
    __table_args__ = (
        UniqueConstraint(
            "event_id",
            "instrument_id",
            "slot_index",
            name="uq_band_event_instrument_slot",
        ),
    )

    id = Column(Integer, primary_key=True, index=True)
    event_id = Column(Integer, ForeignKey("band_events.id"), nullable=False, index=True)
    instrument_id = Column(Integer, ForeignKey("band_instruments.id"), nullable=False, index=True)
    slot_index = Column(Integer, nullable=False, default=1, server_default="1")
    musician_id = Column(Integer, ForeignKey("band_musicians.id"), nullable=False, index=True)
    notified_at = Column(DateTime(timezone=True), nullable=True)
    rsvp_status = Column(String(20), nullable=False, default="pending", server_default="pending")
    rsvp_responded_at = Column(DateTime(timezone=True), nullable=True)
    is_cancelled = Column(Boolean, nullable=False, default=False, server_default=false())
    replaced_musician_name = Column(String(150), nullable=True)
    substitute_musician_id = Column(Integer, ForeignKey("band_musicians.id"), nullable=True)
    substitute_status = Column(String(20), nullable=True)
    substitute_email_status = Column(String(20), nullable=True)
    substitute_email_error = Column(String(300), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    event = relationship("BandEvent", back_populates="assignments")
    instrument = relationship("BandInstrument", back_populates="assignments")
    musician = relationship(
        "BandMusician",
        foreign_keys=[musician_id],
        back_populates="assignments",
    )
    substitute_musician = relationship(
        "BandMusician",
        foreign_keys=[substitute_musician_id],
    )

    def to_dict(self):
        return {
            "id": self.id,
            "event_id": self.event_id,
            "slot_index": self.slot_index or 1,
            "instrument": self.instrument.to_dict() if self.instrument else None,
            "musician": self.musician.to_dict() if self.musician else None,
            "notified_at": self.notified_at.isoformat() if self.notified_at else None,
            "rsvp_status": self.rsvp_status or "pending",
            "rsvp_responded_at": self.rsvp_responded_at.isoformat() if self.rsvp_responded_at else None,
            "is_cancelled": bool(self.is_cancelled),
            "replaced_musician_name": self.replaced_musician_name,
            "substitute_musician": (
                self.substitute_musician.to_dict() if self.substitute_musician else None
            ),
            "substitute_status": self.substitute_status,
            "substitute_email_status": self.substitute_email_status,
            "substitute_email_error": self.substitute_email_error,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }