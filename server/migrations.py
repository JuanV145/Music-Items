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


def migrate_band_schema(engine: Engine) -> None:
    """Add RSVP confirmation columns to existing band_event_assignments tables."""
    inspector = inspect(engine)
    if "band_event_assignments" not in inspector.get_table_names():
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
