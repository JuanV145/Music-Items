import html
import json
from datetime import datetime, timezone
from typing import List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import HTMLResponse
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from dependencies import get_db, require_bandleader
from email_service import EmailConfig, build_notification_emails, send_notifications, verify_rsvp_token
from models import (
    BandEvent,
    BandEventAssignment,
    BandInstrument,
    BandMusician,
    User,
)
from schemas.bands import (
    BandEventAssignmentsUpdate,
    BandEventCreate,
    BandEventResponse,
    BandEventUpdate,
    BandInstrumentCreate,
    BandInstrumentResponse,
    BandMusicianCreate,
    BandMusicianResponse,
    BandMusicianUpdate,
    BandNotificationPreviewResponse,
    BandNotificationSendResponse,
)

router = APIRouter(prefix="/api/bands", tags=["bands"])

DEFAULT_INSTRUMENTS = (
    "Piano",
    "Guitarra eléctrica",
    "Guitarra acústica",
    "Bajo",
    "Voz principal",
    "Coro",
)


def _instruments_for_ids(db: Session, instrument_ids: List[int]) -> List[BandInstrument]:
    unique_ids = list(dict.fromkeys(instrument_ids))
    if not unique_ids:
        return []

    instruments = (
        db.query(BandInstrument)
        .filter(BandInstrument.id.in_(unique_ids))
        .all()
    )
    if len(instruments) != len(unique_ids):
        raise HTTPException(status_code=400, detail="Uno o varios instrumentos no existen")

    by_id = {instrument.id: instrument for instrument in instruments}
    return [by_id[instrument_id] for instrument_id in unique_ids]


def _normalize_quantities(
    instruments: List[BandInstrument],
    raw_quantities: Optional[dict[int, int]],
) -> str:
    source = raw_quantities or {}
    cleaned: dict[str, int] = {}
    for instrument in instruments:
        raw_val = source.get(instrument.id, 1)
        try:
            qty = int(raw_val)
        except (TypeError, ValueError):
            qty = 1
        cleaned[str(instrument.id)] = max(1, min(qty, 20))
    return json.dumps(cleaned)


def _get_event(db: Session, event_id: int) -> BandEvent:
    event = db.query(BandEvent).filter(BandEvent.id == event_id).first()
    if event is None:
        raise HTTPException(status_code=404, detail="Evento no encontrado")
    return event


def _get_musician(db: Session, musician_id: int) -> BandMusician:
    musician = db.query(BandMusician).filter(BandMusician.id == musician_id).first()
    if musician is None:
        raise HTTPException(status_code=404, detail="Músico no encontrado")
    return musician


def _email_in_use(db: Session, email: str, excluding_id: Optional[int] = None) -> bool:
    query = db.query(BandMusician.id).filter(func.lower(BandMusician.email) == email.lower())
    if excluding_id is not None:
        query = query.filter(BandMusician.id != excluding_id)
    return query.first() is not None


def _commit_or_conflict(db: Session, message: str) -> None:
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail=message)


@router.get("/instruments/", response_model=List[BandInstrumentResponse])
def read_band_instruments(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bandleader),
):
    instruments = (
        db.query(BandInstrument)
        .order_by(BandInstrument.sort_order, BandInstrument.id)
        .all()
    )
    return [instrument.to_dict() for instrument in instruments]


@router.post("/instruments/", response_model=BandInstrumentResponse)
def create_band_instrument(
    payload: BandInstrumentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bandleader),
):
    if db.query(BandInstrument.id).filter(func.lower(BandInstrument.name) == payload.name.lower()).first():
        raise HTTPException(status_code=409, detail="Ese instrumento ya existe")

    max_order = db.query(func.max(BandInstrument.sort_order)).scalar() or 0
    instrument = BandInstrument(name=payload.name, sort_order=max_order + 1)
    db.add(instrument)
    _commit_or_conflict(db, "Ese instrumento ya existe")
    db.refresh(instrument)
    return instrument.to_dict()


@router.get("/musicians/", response_model=List[BandMusicianResponse])
def read_band_musicians(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bandleader),
):
    musicians = (
        db.query(BandMusician)
        .order_by(func.lower(BandMusician.name), BandMusician.id)
        .all()
    )
    return [musician.to_dict() for musician in musicians]


@router.post("/musicians/", response_model=BandMusicianResponse)
def create_band_musician(
    payload: BandMusicianCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bandleader),
):
    if _email_in_use(db, str(payload.email)):
        raise HTTPException(status_code=409, detail="Ya existe un músico con ese correo")

    instruments = _instruments_for_ids(db, payload.instrument_ids)
    musician = BandMusician(
        name=payload.name,
        email=str(payload.email),
        instruments=instruments,
    )
    db.add(musician)
    _commit_or_conflict(db, "Ya existe un músico con ese correo")
    db.refresh(musician)
    return musician.to_dict()


@router.put("/musicians/{musician_id}", response_model=BandMusicianResponse)
def update_band_musician(
    musician_id: int,
    payload: BandMusicianUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bandleader),
):
    musician = _get_musician(db, musician_id)
    changes = payload.model_dump(exclude_unset=True)

    if changes.get("email") is not None:
        email = str(changes["email"])
        if _email_in_use(db, email, excluding_id=musician_id):
            raise HTTPException(status_code=409, detail="Ya existe un músico con ese correo")
        musician.email = email

    if changes.get("name") is not None:
        musician.name = changes["name"]

    if "instrument_ids" in changes:
        musician.instruments = _instruments_for_ids(db, changes["instrument_ids"] or [])

    _commit_or_conflict(db, "No se pudo guardar el músico")
    db.refresh(musician)
    return musician.to_dict()


@router.delete("/musicians/{musician_id}")
def delete_band_musician(
    musician_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bandleader),
):
    musician = _get_musician(db, musician_id)
    db.delete(musician)
    db.commit()
    return {"message": "Músico eliminado correctamente"}


@router.get("/events/", response_model=List[BandEventResponse])
def read_band_events(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bandleader),
):
    events = (
        db.query(BandEvent)
        .order_by(BandEvent.event_date, BandEvent.event_time, BandEvent.id)
        .all()
    )
    return [event.to_dict() for event in events]


@router.post("/events/", response_model=BandEventResponse)
def create_band_event(
    payload: BandEventCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bandleader),
):
    if payload.instrument_ids:
        instruments = _instruments_for_ids(db, payload.instrument_ids)
    else:
        instruments = (
            db.query(BandInstrument)
            .order_by(BandInstrument.sort_order, BandInstrument.id)
            .all()
        )

    if not instruments:
        raise HTTPException(status_code=400, detail="Crea al menos un instrumento antes de añadir una fecha")

    event = BandEvent(
        name=payload.name,
        event_date=payload.event_date,
        event_time=payload.event_time,
        slot_quantities=_normalize_quantities(instruments, payload.instrument_quantities),
        instruments=instruments,
    )
    db.add(event)
    db.commit()
    db.refresh(event)
    return event.to_dict()


@router.get("/events/{event_id}", response_model=BandEventResponse)
def read_band_event(
    event_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bandleader),
):
    return _get_event(db, event_id).to_dict()


@router.put("/events/{event_id}", response_model=BandEventResponse)
def update_band_event(
    event_id: int,
    payload: BandEventUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bandleader),
):
    event = _get_event(db, event_id)
    changes = payload.model_dump(exclude_unset=True)

    for field in ("name", "event_date", "event_time"):
        if changes.get(field) is not None:
            setattr(event, field, changes[field])

    if "instrument_ids" in changes:
        instruments = _instruments_for_ids(db, changes["instrument_ids"] or [])
        if not instruments:
            raise HTTPException(status_code=400, detail="Una fecha necesita al menos un instrumento")
        event.instruments = instruments

    if "instrument_ids" in changes or "instrument_quantities" in changes:
        merged_quantities = event.get_instrument_quantities()
        if changes.get("instrument_quantities") is not None:
            merged_quantities.update(changes["instrument_quantities"])
        event.slot_quantities = _normalize_quantities(event.instruments, merged_quantities)
        allowed_quantities = event.get_instrument_quantities()
        for assignment in list(event.assignments):
            max_slot = allowed_quantities.get(assignment.instrument_id, 0)
            if (assignment.slot_index or 1) > max_slot:
                event.assignments.remove(assignment)

    db.commit()
    db.refresh(event)
    return event.to_dict()


@router.delete("/events/{event_id}")
def delete_band_event(
    event_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bandleader),
):
    event = _get_event(db, event_id)
    db.delete(event)
    db.commit()
    return {"message": "Evento eliminado correctamente"}


@router.put("/events/{event_id}/assignments", response_model=BandEventResponse)
def replace_band_assignments(
    event_id: int,
    payload: BandEventAssignmentsUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bandleader),
):
    event = _get_event(db, event_id)
    allowed_quantities = event.get_instrument_quantities()
    seen_slots: set[tuple[int, int]] = set()
    prepared: list[tuple[int, int, int]] = []

    for item in payload.assignments:
        if item.instrument_id not in allowed_quantities:
            raise HTTPException(
                status_code=400,
                detail="El instrumento no forma parte de esta fecha",
            )
        if item.slot_index < 1 or item.slot_index > allowed_quantities[item.instrument_id]:
            raise HTTPException(
                status_code=400,
                detail="Ese puesto excede la cantidad configurada para el instrumento",
            )
        slot_key = (item.instrument_id, item.slot_index)
        if slot_key in seen_slots:
            raise HTTPException(
                status_code=400,
                detail="Ese puesto ya tiene una persona asignada",
            )
        _get_musician(db, item.musician_id)
        seen_slots.add(slot_key)
        prepared.append((item.instrument_id, item.slot_index, item.musician_id))

    event.assignments.clear()
    db.flush()

    for instrument_id, slot_index, musician_id in prepared:
        event.assignments.append(
            BandEventAssignment(
                instrument_id=instrument_id,
                slot_index=slot_index,
                musician_id=musician_id,
            )
        )

    db.commit()
    db.refresh(event)
    return event.to_dict()


@router.get(
    "/events/{event_id}/notifications/preview",
    response_model=BandNotificationPreviewResponse,
)
def preview_band_notifications(
    event_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bandleader),
):
    event = _get_event(db, event_id)
    if not event.assignments:
        raise HTTPException(status_code=400, detail="La banda aún no tiene integrantes asignados")

    config = EmailConfig.from_env()
    emails = build_notification_emails(event)
    return {
        "mode": "smtp" if config.smtp_configured else "preview",
        "smtp_configured": config.smtp_configured,
        "warning": config.warning,
        "messages": [
            {
                "musician_name": item.musician_name,
                "email": item.to,
                "instrument": item.instrument,
                "subject": item.subject,
                "body": item.body,
                "status": "pending",
                "error": None,
            }
            for item in emails
        ],
    }


@router.post(
    "/events/{event_id}/notifications",
    response_model=BandNotificationSendResponse,
)
def send_band_notifications(
    event_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bandleader),
):
    event = _get_event(db, event_id)
    if not event.assignments:
        raise HTTPException(status_code=400, detail="La banda aún no tiene integrantes asignados")

    config, emails = send_notifications(event)
    statuses = {item.to: item.status for item in emails}
    successful = {"sent"}
    now = datetime.now(timezone.utc)

    for assignment in event.assignments:
        if not assignment.musician:
            continue
        status = statuses.get(str(assignment.musician.email))
        if status in successful:
            assignment.notified_at = now

    if any(item.status in successful for item in emails):
        event.last_notified_at = now

    db.commit()
    db.refresh(event)

    return {
        "mode": "smtp" if config.smtp_configured else "preview",
        "smtp_configured": config.smtp_configured,
        "warning": config.warning,
        "messages": [
            {
                "musician_name": item.musician_name,
                "email": item.to,
                "instrument": item.instrument,
                "subject": item.subject,
                "body": item.body,
                "status": item.status,
                "error": item.error,
            }
            for item in emails
        ],
        "sent": sum(1 for item in emails if item.status == "sent"),
        "simulated": sum(1 for item in emails if item.status == "simulated"),
        "failed": sum(1 for item in emails if item.status == "failed"),
    }


def _rsvp_page(title: str, message: str, accent: str) -> str:
    safe_title = html.escape(title)
    safe_message = html.escape(message)
    return f"""<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>{safe_title}</title>
  </head>
  <body style="margin:0;padding:40px 16px;background:#f4f1ea;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1c1917;">
    <main style="max-width:460px;margin:0 auto;background:#fff;border:1px solid #e7e2d8;border-radius:14px;padding:28px;box-shadow:0 8px 24px rgba(28,25,23,0.08);text-align:center;">
      <p style="margin:0 0 10px;font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:{accent};font-weight:700;">
        Gestión de Bandas · Acordes y Letras
      </p>
      <h1 style="margin:0 0 12px;font-size:22px;">{safe_title}</h1>
      <p style="margin:0;font-size:15px;line-height:1.55;color:#57534e;">{safe_message}</p>
    </main>
  </body>
</html>"""


@router.get("/rsvp", response_class=HTMLResponse)
def respond_band_rsvp(
    token: str = Query(...),
    response: Literal["confirmed", "declined"] = Query(...),
    db: Session = Depends(get_db),
):
    parsed = verify_rsvp_token(token)
    if parsed is None:
        return HTMLResponse(
            content=_rsvp_page(
                "Enlace no válido",
                "El enlace de confirmación no es válido o ha sido alterado.",
                "#b91c1c",
            ),
            status_code=400,
        )

    event_id, musician_id = parsed
    assignments = (
        db.query(BandEventAssignment)
        .filter(
            BandEventAssignment.event_id == event_id,
            BandEventAssignment.musician_id == musician_id,
        )
        .all()
    )
    if not assignments:
        return HTMLResponse(
            content=_rsvp_page(
                "Convocatoria no encontrada",
                "Esta asignación ya no existe o fue modificada.",
                "#b91c1c",
            ),
            status_code=404,
        )

    now = datetime.now(timezone.utc)
    for assignment in assignments:
        assignment.rsvp_status = response
        assignment.rsvp_responded_at = now
    db.commit()

    musician_name = assignments[0].musician.name if assignments[0].musician else "Músico"
    event_name = assignments[0].event.name if assignments[0].event else "el evento"
    if response == "confirmed":
        return HTMLResponse(
            content=_rsvp_page(
                "Asistencia confirmada",
                f"¡Gracias, {musician_name}! Confirmaste tu asistencia para «{event_name}».",
                "#15803d",
            )
        )

    return HTMLResponse(
        content=_rsvp_page(
            "Respuesta registrada",
            f"Registramos que {musician_name} no puede asistir a «{event_name}». Avisaremos para buscar un reemplazo.",
            "#b91c1c",
        )
    )


def seed_default_band(db: Session) -> None:
    """Crea la plantilla inicial solo cuando las tablas están vacías."""
    if db.query(BandInstrument.id).first() is None:
        db.add_all(
            [
                BandInstrument(name=name, sort_order=index + 1)
                for index, name in enumerate(DEFAULT_INSTRUMENTS)
            ]
        )
        db.commit()

    if db.query(BandMusician.id).first() is None:
        instruments = (
            db.query(BandInstrument)
            .order_by(BandInstrument.sort_order, BandInstrument.id)
            .all()
        )
        db.add(
            BandMusician(
                name="Juan",
                email="juan@example.com",
                instruments=instruments,
            )
        )
        db.commit()
