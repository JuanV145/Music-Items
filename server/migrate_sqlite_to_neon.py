"""Copia los datos de server/songs.db (SQLite) a PostgreSQL (Neon).

Uso:
  cd server
  DATABASE_URL="postgresql://..." ./venv/bin/python migrate_sqlite_to_neon.py
"""

import os
import sys

from sqlalchemy import MetaData, create_engine, text

from database import Base
import models  # noqa: F401 - registra todos los modelos en Base.metadata

SQLITE_URL = "sqlite:///./songs.db"

TABLE_ORDER = [
    "users",
    "songs",
    "daw_projects",
    "daw_tracks",
    "band_instruments",
    "band_musicians",
    "band_musician_instruments",
    "band_events",
    "band_event_instruments",
    "band_event_assignments",
]


def main() -> None:
    pg_url = os.getenv("DATABASE_URL", "").strip()
    if not pg_url or pg_url.startswith("sqlite"):
        print("Error: define DATABASE_URL con tu cadena de conexión postgresql:// de Neon.")
        sys.exit(1)

    if pg_url.startswith("postgres://"):
        pg_url = pg_url.replace("postgres://", "postgresql://", 1)

    sqlite_engine = create_engine(SQLITE_URL, connect_args={"check_same_thread": False})
    pg_engine = create_engine(pg_url, pool_pre_ping=True)

    Base.metadata.create_all(bind=pg_engine)

    sqlite_meta = MetaData()
    sqlite_meta.reflect(bind=sqlite_engine)

    with sqlite_engine.connect() as src, pg_engine.begin() as dst:
        for table_name in TABLE_ORDER:
            if table_name not in sqlite_meta.tables:
                continue

            table = sqlite_meta.tables[table_name]
            rows = [dict(row._mapping) for row in src.execute(table.select()).fetchall()]
            if not rows:
                print(f"- {table_name}: 0 filas (omitida)")
                continue

            dst_table = Base.metadata.tables[table_name]
            existing_count = dst.execute(
                text(f"SELECT COUNT(*) FROM {table_name}")
            ).scalar_one()
            if existing_count > 0:
                print(f"- {table_name}: ya tiene {existing_count} fila(s) en Neon (omitida)")
                continue

            if table_name == "daw_projects":
                leader_id = dst.execute(
                    text("SELECT id FROM users WHERE role = 'bandleader' ORDER BY id LIMIT 1")
                ).scalar_one_or_none()
                if leader_id is not None:
                    valid_user_ids = {
                        r[0] for r in dst.execute(text("SELECT id FROM users")).fetchall()
                    }
                    for row in rows:
                        if row.get("user_id") not in valid_user_ids:
                            row["user_id"] = leader_id

            if table_name == "band_event_assignments":
                valid_musician_ids = {
                    r[0] for r in dst.execute(text("SELECT id FROM band_musicians")).fetchall()
                }
                rows = [row for row in rows if row.get("musician_id") in valid_musician_ids]
                if not rows:
                    print(f"- {table_name}: 0 filas válidas (omitida)")
                    continue

            dst.execute(dst_table.insert(), rows)
            print(f"- {table_name}: {len(rows)} fila(s) copiadas")

            if "id" in dst_table.c:
                dst.execute(
                    text(
                        f"SELECT setval(pg_get_serial_sequence('{table_name}', 'id'), "
                        f"COALESCE((SELECT MAX(id) FROM {table_name}), 1), true)"
                    )
                )

    print("Migración completada.")


if __name__ == "__main__":
    main()
