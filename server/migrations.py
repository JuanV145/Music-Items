from sqlalchemy import inspect, text
from sqlalchemy.engine import Engine


def migrate_daw_schema(engine: Engine, legacy_owner_id: int) -> None:
    """Add DAW ownership and track metadata columns to existing SQLite databases."""
    inspector = inspect(engine)
    if "daw_projects" not in inspector.get_table_names():
        return

    project_columns = {column["name"] for column in inspector.get_columns("daw_projects")}
    track_columns = {column["name"] for column in inspector.get_columns("daw_tracks")}
    with engine.begin() as connection:
        if "user_id" not in project_columns:
            connection.execute(text(
                "ALTER TABLE daw_projects ADD COLUMN user_id INTEGER REFERENCES users(id)"
            ))
            connection.execute(
                text("UPDATE daw_projects SET user_id = :owner_id WHERE user_id IS NULL"),
                {"owner_id": legacy_owner_id},
            )
        if "version" not in project_columns:
            connection.execute(text(
                "ALTER TABLE daw_projects ADD COLUMN version INTEGER NOT NULL DEFAULT 1"
            ))
        if "color" not in track_columns:
            connection.execute(text("ALTER TABLE daw_tracks ADD COLUMN color VARCHAR(7)"))
        if "source_offset" not in track_columns:
            connection.execute(text(
                "ALTER TABLE daw_tracks ADD COLUMN source_offset FLOAT NOT NULL DEFAULT 0"
            ))
        if "pitch_semitones" not in track_columns:
            connection.execute(text(
                "ALTER TABLE daw_tracks ADD COLUMN pitch_semitones INTEGER NOT NULL DEFAULT 0"
            ))
        if "audio_data" not in track_columns:
            binary_type = "BYTEA" if engine.dialect.name == "postgresql" else "BLOB"
            connection.execute(text(
                f"ALTER TABLE daw_tracks ADD COLUMN audio_data {binary_type}"
            ))


def migrate_band_schema(engine: Engine) -> None:
    """Add RSVP and multi-slot columns to existing band tables."""
    inspector = inspect(engine)
    table_names = set(inspector.get_table_names())

    if "band_events" in table_names:
        event_columns = {column["name"] for column in inspector.get_columns("band_events")}
        with engine.begin() as connection:
            if "slot_quantities" not in event_columns:
                connection.execute(
                    text(
                        "ALTER TABLE band_events "
                        "ADD COLUMN slot_quantities TEXT NOT NULL DEFAULT '{}'"
                    )
                )
            if "location" not in event_columns:
                connection.execute(
                    text(
                        "ALTER TABLE band_events "
                        "ADD COLUMN location VARCHAR(200)"
                    )
                )

    if "band_event_assignments" not in table_names:
        return

    columns = {column["name"] for column in inspector.get_columns("band_event_assignments")}
    with engine.begin() as connection:
        if "rsvp_status" not in columns:
            connection.execute(
                text(
                    "ALTER TABLE band_event_assignments "
                    "ADD COLUMN rsvp_status VARCHAR(20) NOT NULL DEFAULT 'pending'"
                )
            )
        if "rsvp_responded_at" not in columns:
            connection.execute(
                text(
                    "ALTER TABLE band_event_assignments "
                    "ADD COLUMN rsvp_responded_at TIMESTAMP"
                )
            )
        if "slot_index" not in columns:
            connection.execute(
                text(
                    "ALTER TABLE band_event_assignments "
                    "ADD COLUMN slot_index INTEGER NOT NULL DEFAULT 1"
                )
            )
        if "is_cancelled" not in columns:
            connection.execute(
                text(
                    "ALTER TABLE band_event_assignments "
                    "ADD COLUMN is_cancelled BOOLEAN NOT NULL DEFAULT FALSE"
                )
            )
        if "replaced_musician_name" not in columns:
            connection.execute(
                text(
                    "ALTER TABLE band_event_assignments "
                    "ADD COLUMN replaced_musician_name VARCHAR(150)"
                )
            )
        if "substitute_musician_id" not in columns:
            connection.execute(
                text(
                    "ALTER TABLE band_event_assignments "
                    "ADD COLUMN substitute_musician_id INTEGER REFERENCES band_musicians(id)"
                )
            )
        if "substitute_status" not in columns:
            connection.execute(
                text(
                    "ALTER TABLE band_event_assignments "
                    "ADD COLUMN substitute_status VARCHAR(20)"
                )
            )
        if "substitute_email_status" not in columns:
            connection.execute(
                text(
                    "ALTER TABLE band_event_assignments "
                    "ADD COLUMN substitute_email_status VARCHAR(20)"
                )
            )
        if "substitute_email_error" not in columns:
            connection.execute(
                text(
                    "ALTER TABLE band_event_assignments "
                    "ADD COLUMN substitute_email_error VARCHAR(300)"
                )
            )

        if engine.dialect.name == "postgresql":
            connection.execute(
                text(
                    "ALTER TABLE band_event_assignments "
                    "DROP CONSTRAINT IF EXISTS uq_band_event_instrument"
                )
            )
            connection.execute(
                text(
                    "CREATE UNIQUE INDEX IF NOT EXISTS uq_band_event_instrument_slot "
                    "ON band_event_assignments (event_id, instrument_id, slot_index)"
                )
            )
        elif engine.dialect.name == "sqlite":
            ddl = connection.execute(
                text(
                    "SELECT sql FROM sqlite_master "
                    "WHERE type='table' AND name='band_event_assignments'"
                )
            ).scalar_one_or_none()
            if ddl and "uq_band_event_instrument)" in ddl:
                connection.execute(
                    text(
                        "CREATE TABLE band_event_assignments_new ("
                        "id INTEGER PRIMARY KEY, "
                        "event_id INTEGER NOT NULL REFERENCES band_events(id), "
                        "instrument_id INTEGER NOT NULL REFERENCES band_instruments(id), "
                        "slot_index INTEGER NOT NULL DEFAULT 1, "
                        "musician_id INTEGER NOT NULL REFERENCES band_musicians(id), "
                        "notified_at DATETIME, "
                        "rsvp_status VARCHAR(20) NOT NULL DEFAULT 'pending', "
                        "rsvp_responded_at DATETIME, "
                        "created_at DATETIME DEFAULT CURRENT_TIMESTAMP, "
                        "updated_at DATETIME, "
                        "CONSTRAINT uq_band_event_instrument_slot UNIQUE (event_id, instrument_id, slot_index)"
                        ")"
                    )
                )
                connection.execute(
                    text(
                        "INSERT INTO band_event_assignments_new "
                        "(id, event_id, instrument_id, slot_index, musician_id, notified_at, "
                        "rsvp_status, rsvp_responded_at, created_at, updated_at) "
                        "SELECT id, event_id, instrument_id, COALESCE(slot_index, 1), musician_id, "
                        "notified_at, COALESCE(rsvp_status, 'pending'), rsvp_responded_at, "
                        "created_at, updated_at FROM band_event_assignments"
                    )
                )
                connection.execute(text("DROP TABLE band_event_assignments"))
                connection.execute(
                    text("ALTER TABLE band_event_assignments_new RENAME TO band_event_assignments")
                )



def migrate_user_schema(engine: Engine) -> None:
    """Add role column to existing users tables."""
    inspector = inspect(engine)
    if "users" not in inspector.get_table_names():
        return

    columns = {column["name"] for column in inspector.get_columns("users")}
    with engine.begin() as connection:
        if "role" not in columns:
            connection.execute(
                text(
                    "ALTER TABLE users "
                    "ADD COLUMN role VARCHAR(32) NOT NULL DEFAULT 'bandleader'"
                )
            )


def migrate_songs_schema(engine: Engine) -> None:
    """Add optional youtube_url column to songs table if missing."""
    inspector = inspect(engine)
    if "songs" not in inspector.get_table_names():
        return
    columns = {column["name"] for column in inspector.get_columns("songs")}
    if "youtube_url" not in columns:
        with engine.begin() as connection:
            connection.execute(text("ALTER TABLE songs ADD COLUMN youtube_url VARCHAR(255)"))
