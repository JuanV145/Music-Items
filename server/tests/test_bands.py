import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

import auth
import dependencies
import email_service
import models
from database import Base
from routers import bands as bands_router


@pytest.fixture
def bands_client(monkeypatch):
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    session_factory = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    db = session_factory()
    admin = models.User(
        username="ADMIN",
        email="admin@example.test",
        hashed_password=auth.get_password_hash("password"),
    )
    db.add(admin)
    db.commit()
    bands_router.seed_default_band(db)

    app = FastAPI()
    app.include_router(bands_router.router)
    app.dependency_overrides[dependencies.get_db] = lambda: db

    monkeypatch.setenv("SECRET_KEY", "test-secret-key-that-is-long-enough")
    monkeypatch.setenv("EMAIL_MODE", "preview")
    monkeypatch.delenv("SMTP_HOST", raising=False)
    token = auth.create_access_token({"sub": "ADMIN"})

    client = TestClient(app)
    yield client, db, {"Authorization": f"Bearer {token}"}

    client.close()
    app.dependency_overrides.clear()
    db.close()
    engine.dispose()


def test_seed_creates_juan_and_the_six_default_instruments(bands_client):
    client, _, headers = bands_client

    instruments = client.get("/api/bands/instruments/", headers=headers)
    musicians = client.get("/api/bands/musicians/", headers=headers)

    assert instruments.status_code == 200
    assert [item["name"] for item in instruments.json()] == [
        "Piano",
        "Guitarra eléctrica",
        "Guitarra acústica",
        "Bajo",
        "Voz principal",
        "Coro",
    ]
    assert musicians.status_code == 200
    assert len(musicians.json()) == 1
    juan = musicians.json()[0]
    assert juan["name"] == "Juan"
    assert "@" in juan["email"]
    assert len(juan["instruments"]) == 6


def test_instrument_columns_and_musician_matrix_can_be_updated(bands_client):
    client, _, headers = bands_client
    instruments = client.get("/api/bands/instruments/", headers=headers).json()

    created_instrument = client.post(
        "/api/bands/instruments/",
        headers=headers,
        json={"name": "Saxo"},
    )
    assert created_instrument.status_code == 200
    assert created_instrument.json()["sort_order"] == 7
    assert created_instrument.json()["name"] == "Saxo"

    created_musician = client.post(
        "/api/bands/musicians/",
        headers=headers,
        json={
            "name": "María",
            "email": "maria@example.com",
            "instrument_ids": [instruments[0]["id"], instruments[1]["id"]],
        },
    )
    assert created_musician.status_code == 200
    maria = created_musician.json()
    assert {item["name"] for item in maria["instruments"]} == {
        "Piano",
        "Guitarra eléctrica",
    }

    updated = client.put(
        f"/api/bands/musicians/{maria['id']}",
        headers=headers,
        json={"instrument_ids": [instruments[4]["id"]]},
    )
    assert updated.status_code == 200
    assert [item["name"] for item in updated.json()["instruments"]] == ["Voz principal"]

    duplicate_email = client.post(
        "/api/bands/musicians/",
        headers=headers,
        json={
            "name": "Otra María",
            "email": "MARIA@example.com",
            "instrument_ids": [],
        },
    )
    assert duplicate_email.status_code == 409


def test_event_lineup_and_email_preview_include_assigned_instrument(bands_client):
    client, db, headers = bands_client
    instruments = client.get("/api/bands/instruments/", headers=headers).json()
    juan = client.get("/api/bands/musicians/", headers=headers).json()[0]
    piano = next(item for item in instruments if item["name"] == "Piano")
    guitar = next(item for item in instruments if item["name"] == "Guitarra eléctrica")

    created_event = client.post(
        "/api/bands/events/",
        headers=headers,
        json={
            "name": "Ensayo general",
            "event_date": "2026-12-20",
            "event_time": "19:30",
            "instrument_ids": [piano["id"], guitar["id"]],
        },
    )
    assert created_event.status_code == 200
    event = created_event.json()
    assert [item["name"] for item in event["instruments"]] == [
        "Piano",
        "Guitarra eléctrica",
    ]

    saved = client.put(
        f"/api/bands/events/{event['id']}/assignments",
        headers=headers,
        json={
            "assignments": [
                {"instrument_id": piano["id"], "musician_id": juan["id"]},
            ]
        },
    )
    assert saved.status_code == 200
    assert saved.json()["assignments"][0]["musician"]["name"] == "Juan"
    assert saved.json()["assignments"][0]["instrument"]["name"] == "Piano"

    preview = client.get(
        f"/api/bands/events/{event['id']}/notifications/preview",
        headers=headers,
    )
    assert preview.status_code == 200
    payload = preview.json()
    assert payload["mode"] == "preview"
    assert payload["smtp_configured"] is False
    assert len(payload["messages"]) == 1
    assert payload["messages"][0]["musician_name"] == "Juan"
    assert payload["messages"][0]["instrument"] == "Piano"
    assert "Ensayo general" in payload["messages"][0]["body"]
    assert "Piano" in payload["messages"][0]["body"]

    sent = client.post(
        f"/api/bands/events/{event['id']}/notifications",
        headers=headers,
    )
    assert sent.status_code == 200
    result = sent.json()
    assert result["simulated"] == 1
    assert result["sent"] == 0
    assert result["messages"][0]["status"] == "simulated"

    refreshed = client.get(f"/api/bands/events/{event['id']}", headers=headers).json()
    assert refreshed["last_notified_at"] is None
    assert refreshed["assignments"][0]["notified_at"] is None


def test_smtp_mode_sends_real_messages_and_timestamps_the_lineup(bands_client, monkeypatch):
    client, _, headers = bands_client
    instruments = client.get("/api/bands/instruments/", headers=headers).json()
    juan = client.get("/api/bands/musicians/", headers=headers).json()[0]
    piano = next(item for item in instruments if item["name"] == "Piano")

    event = client.post(
        "/api/bands/events/",
        headers=headers,
        json={
            "name": "Boda",
            "event_date": "2027-02-14",
            "event_time": "18:00",
            "instrument_ids": [piano["id"]],
        },
    ).json()
    client.put(
        f"/api/bands/events/{event['id']}/assignments",
        headers=headers,
        json={
            "assignments": [{"instrument_id": piano["id"], "musician_id": juan["id"]}],
        },
    )

    sent_messages = []

    class FakeSMTP:
        def __init__(self, host, port, timeout=None):
            assert host == "smtp.test"
            assert port == 587

        def __enter__(self):
            return self

        def __exit__(self, exc_type, exc, tb):
            return False

        def ehlo(self):
            return None

        def starttls(self):
            return None

        def login(self, username, password):
            assert username == "band@test"
            assert password == "secret"

        def send_message(self, message):
            sent_messages.append(message)

    monkeypatch.setattr(email_service.smtplib, "SMTP", FakeSMTP)
    monkeypatch.setenv("EMAIL_MODE", "smtp")
    monkeypatch.setenv("SMTP_HOST", "smtp.test")
    monkeypatch.setenv("SMTP_PORT", "587")
    monkeypatch.setenv("SMTP_USERNAME", "band@test")
    monkeypatch.setenv("SMTP_PASSWORD", "secret")
    monkeypatch.setenv("SMTP_FROM", "band@test")
    monkeypatch.setenv("SMTP_USE_TLS", "true")

    response = client.post(f"/api/bands/events/{event['id']}/notifications", headers=headers)

    assert response.status_code == 200
    payload = response.json()
    assert payload["mode"] == "smtp"
    assert payload["sent"] == 1
    assert payload["simulated"] == 0
    assert payload["messages"][0]["status"] == "sent"
    assert len(sent_messages) == 1
    assert sent_messages[0]["To"] == "juan@example.com"
    assert "Piano" in sent_messages[0].get_body(preferencelist=("plain",)).get_content()
    html_part = sent_messages[0].get_body(preferencelist=("html",)).get_content()
    assert "Confirmo" in html_part
    assert "No puedo" in html_part

    refreshed = client.get(f"/api/bands/events/{event['id']}", headers=headers).json()
    assert refreshed["last_notified_at"] is not None
    assert refreshed["assignments"][0]["notified_at"] is not None


def test_notifications_group_multiple_instruments_into_one_email_per_musician(bands_client):
    client, _, headers = bands_client
    instruments = client.get("/api/bands/instruments/", headers=headers).json()
    juan = client.get("/api/bands/musicians/", headers=headers).json()[0]
    piano = next(item for item in instruments if item["name"] == "Piano")
    guitar = next(item for item in instruments if item["name"] == "Guitarra eléctrica")

    event = client.post(
        "/api/bands/events/",
        headers=headers,
        json={
            "name": "Concierto doble",
            "event_date": "2027-03-01",
            "event_time": "21:00",
            "instrument_ids": [piano["id"], guitar["id"]],
        },
    ).json()
    client.put(
        f"/api/bands/events/{event['id']}/assignments",
        headers=headers,
        json={
            "assignments": [
                {"instrument_id": piano["id"], "musician_id": juan["id"]},
                {"instrument_id": guitar["id"], "musician_id": juan["id"]},
            ]
        },
    )

    preview = client.get(
        f"/api/bands/events/{event['id']}/notifications/preview",
        headers=headers,
    ).json()

    assert len(preview["messages"]) == 1
    message = preview["messages"][0]
    assert message["email"] == juan["email"]
    assert "Piano" in message["instrument"]
    assert "Guitarra eléctrica" in message["instrument"]
    assert "Tus instrumentos asignados" in message["body"]

    sent = client.post(
        f"/api/bands/events/{event['id']}/notifications",
        headers=headers,
    ).json()
    assert sent["simulated"] == 1


def test_event_assignments_reject_instruments_outside_the_date(bands_client):
    client, _, headers = bands_client
    instruments = client.get("/api/bands/instruments/", headers=headers).json()
    juan = client.get("/api/bands/musicians/", headers=headers).json()[0]

    event = client.post(
        "/api/bands/events/",
        headers=headers,
        json={
            "name": "Concierto",
            "event_date": "2027-01-10",
            "event_time": "20:00",
            "instrument_ids": [instruments[0]["id"]],
        },
    ).json()

    response = client.put(
        f"/api/bands/events/{event['id']}/assignments",
        headers=headers,
        json={
            "assignments": [
                {"instrument_id": instruments[1]["id"], "musician_id": juan["id"]},
            ]
        },
    )

    assert response.status_code == 400


def test_rsvp_endpoint_updates_assignment_status_and_rejects_invalid_token(bands_client):
    client, _, headers = bands_client
    instruments = client.get("/api/bands/instruments/", headers=headers).json()
    juan = client.get("/api/bands/musicians/", headers=headers).json()[0]
    piano = next(item for item in instruments if item["name"] == "Piano")

    event = client.post(
        "/api/bands/events/",
        headers=headers,
        json={
            "name": "Culto domingo",
            "event_date": "2027-04-04",
            "event_time": "10:00",
            "instrument_ids": [piano["id"]],
        },
    ).json()
    client.put(
        f"/api/bands/events/{event['id']}/assignments",
        headers=headers,
        json={"assignments": [{"instrument_id": piano["id"], "musician_id": juan["id"]}]},
    )

    from email_service import create_rsvp_token

    token = create_rsvp_token(event["id"], juan["id"])

    bad = client.get("/api/bands/rsvp?token=invalido&response=confirmed")
    assert bad.status_code == 400

    confirm = client.get(f"/api/bands/rsvp?token={token}&response=confirmed")
    assert confirm.status_code == 200
    assert "Asistencia confirmada" in confirm.text

    refreshed = client.get(f"/api/bands/events/{event['id']}", headers=headers).json()
    assert refreshed["assignments"][0]["rsvp_status"] == "confirmed"
    assert refreshed["assignments"][0]["rsvp_responded_at"] is not None

    decline = client.get(f"/api/bands/rsvp?token={token}&response=declined")
    assert decline.status_code == 200
    assert "no puede asistir" in decline.text

    refreshed = client.get(f"/api/bands/events/{event['id']}", headers=headers).json()
    assert refreshed["assignments"][0]["rsvp_status"] == "declined"


def test_event_supports_multiple_slots_per_instrument(bands_client):
    client, _, headers = bands_client
    instruments = client.get("/api/bands/instruments/", headers=headers).json()
    juan = client.get("/api/bands/musicians/", headers=headers).json()[0]
    guitar = next(item for item in instruments if item["name"] == "Guitarra eléctrica")
    coro = next(item for item in instruments if item["name"] == "Coro")

    ana = client.post(
        "/api/bands/musicians/",
        headers=headers,
        json={"name": "Ana", "email": "ana@example.com", "instrument_ids": [guitar["id"]]},
    ).json()

    event = client.post(
        "/api/bands/events/",
        headers=headers,
        json={
            "name": "Domingo especial",
            "event_date": "2027-05-10",
            "event_time": "10:00",
            "instrument_ids": [guitar["id"], coro["id"]],
            "instrument_quantities": {str(guitar["id"]): 2, str(coro["id"]): 4},
        },
    ).json()

    assert event["instrument_quantities"][str(guitar["id"])] == 2
    assert event["instrument_quantities"][str(coro["id"])] == 4

    updated = client.put(
        f"/api/bands/events/{event['id']}/assignments",
        headers=headers,
        json={
            "assignments": [
                {"instrument_id": guitar["id"], "slot_index": 1, "musician_id": juan["id"]},
                {"instrument_id": guitar["id"], "slot_index": 2, "musician_id": ana["id"]},
                {"instrument_id": coro["id"], "slot_index": 1, "musician_id": juan["id"]},
            ]
        },
    )
    assert updated.status_code == 200
    assignments = updated.json()["assignments"]
    assert len(assignments) == 3
    assert [a["slot_index"] for a in assignments] == [1, 2, 1]
