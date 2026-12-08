"""Correo de convocatorias para la gestión de bandas.

El modo por defecto es `preview`: no abre conexiones SMTP y deja cada correo
en el log del servidor. Para envíos reales hay que definir `EMAIL_MODE=smtp`
y la configuración SMTP correspondiente.
"""

import base64
import hashlib
import hmac
import html
import json
import logging
import os
import smtplib
import urllib.error
import urllib.request
from dataclasses import dataclass
from email.message import EmailMessage
from typing import List, Optional
from urllib.parse import urlencode

import auth
from models import BandEvent

logger = logging.getLogger("acordes.email")


def _env_bool(name: str, default: bool) -> bool:
    value = os.getenv(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on", "si", "sí"}


@dataclass(frozen=True)
class EmailConfig:
    mode: str
    host: str
    port: int
    username: str
    password: str
    sender: str
    sender_name: str
    use_tls: bool
    use_ssl: bool
    brevo_api_key: str = ""

    @classmethod
    def from_env(cls) -> "EmailConfig":
        mode = os.getenv("EMAIL_MODE", "preview").strip().lower() or "preview"
        if mode not in {"preview", "smtp", "brevo"}:
            mode = "preview"

        username = os.getenv("SMTP_USERNAME", "").strip()
        sender = os.getenv("SMTP_FROM", "").strip() or username

        try:
            port = int(os.getenv("SMTP_PORT", "587"))
        except ValueError:
            port = 587

        return cls(
            mode=mode,
            host=os.getenv("SMTP_HOST", "").strip(),
            port=port,
            username=username,
            password=os.getenv("SMTP_PASSWORD", ""),
            sender=sender,
            sender_name=os.getenv("SMTP_FROM_NAME", "Gestión de Bandas").strip()
            or "Gestión de Bandas",
            use_tls=_env_bool("SMTP_USE_TLS", True),
            use_ssl=_env_bool("SMTP_USE_SSL", False),
            brevo_api_key=os.getenv("BREVO_API_KEY", "").strip(),
        )

    @property
    def smtp_configured(self) -> bool:
        if self.mode == "brevo":
            return bool(self.brevo_api_key) and bool(self.sender)
        return self.mode == "smtp" and bool(self.host) and bool(self.sender)

    @property
    def warning(self) -> Optional[str]:
        if self.mode == "brevo":
            if not self.smtp_configured:
                return (
                    "EMAIL_MODE=brevo está activo, pero falta BREVO_API_KEY o SMTP_FROM. "
                    "El envío se realizará en modo simulación."
                )
            return None
        if self.mode != "smtp":
            return (
                "Modo simulación activo: los correos se registran en la consola del servidor. "
                "Define EMAIL_MODE=smtp (o brevo) y sus variables para enviarlos de verdad."
            )
        if not self.smtp_configured:
            return (
                "EMAIL_MODE=smtp está activo, pero falta SMTP_HOST o SMTP_FROM. "
                "El envío se realizará en modo simulación."
            )
        return None


@dataclass(frozen=True)
class NotificationEmail:
    to: str
    musician_name: str
    instrument: str
    subject: str
    body: str
    html_body: str = ""
    status: str = "pending"
    error: Optional[str] = None


def _rsvp_secret() -> bytes:
    return auth.get_secret_key().encode("utf-8")


def create_rsvp_token(event_id: int, musician_id: int) -> str:
    payload = f"{event_id}:{musician_id}".encode("utf-8")
    sig = hmac.new(_rsvp_secret(), payload, hashlib.sha256).digest()
    token_raw = payload + b"." + base64.urlsafe_b64encode(sig)
    return base64.urlsafe_b64encode(token_raw).decode("ascii")


def verify_rsvp_token(token: str) -> Optional[tuple[int, int]]:
    try:
        raw = base64.urlsafe_b64decode(token.encode("ascii"))
        payload, sig_b64 = raw.split(b".", 1)
        expected_sig = hmac.new(_rsvp_secret(), payload, hashlib.sha256).digest()
        provided_sig = base64.urlsafe_b64decode(sig_b64)
        if not hmac.compare_digest(expected_sig, provided_sig):
            return None
        event_id_str, musician_id_str = payload.decode("utf-8").split(":", 1)
        return int(event_id_str), int(musician_id_str)
    except Exception:
        return None


def _public_backend_url() -> str:
    return os.getenv("PUBLIC_BACKEND_URL", "http://localhost:8000").strip().rstrip("/") or "http://localhost:8000"


def _build_rsvp_url(event_id: int, musician_id: int, response: str) -> str:
    token = create_rsvp_token(event_id, musician_id)
    query = urlencode({"token": token, "response": response})
    return f"{_public_backend_url()}/api/bands/rsvp?{query}"


def create_substitute_token(assignment_id: int, substitute_musician_id: int) -> str:
    payload = f"sub:{assignment_id}:{substitute_musician_id}".encode("utf-8")
    sig = hmac.new(_rsvp_secret(), payload, hashlib.sha256).digest()
    token_raw = payload + b"." + base64.urlsafe_b64encode(sig)
    return base64.urlsafe_b64encode(token_raw).decode("ascii")


def verify_substitute_token(token: str) -> Optional[tuple[int, int]]:
    try:
        raw = base64.urlsafe_b64decode(token.encode("ascii"))
        payload, sig_b64 = raw.split(b".", 1)
        expected_sig = hmac.new(_rsvp_secret(), payload, hashlib.sha256).digest()
        provided_sig = base64.urlsafe_b64decode(sig_b64)
        if not hmac.compare_digest(expected_sig, provided_sig):
            return None
        prefix, assignment_id_str, musician_id_str = payload.decode("utf-8").split(":", 2)
        if prefix != "sub":
            return None
        return int(assignment_id_str), int(musician_id_str)
    except Exception:
        return None


def _build_substitute_rsvp_url(assignment_id: int, substitute_musician_id: int, response: str) -> str:
    token = create_substitute_token(assignment_id, substitute_musician_id)
    query = urlencode({"token": token, "response": response})
    return f"{_public_backend_url()}/api/bands/substitutions/rsvp?{query}"


_MONTHS = (
    "enero",
    "febrero",
    "marzo",
    "abril",
    "mayo",
    "junio",
    "julio",
    "agosto",
    "septiembre",
    "octubre",
    "noviembre",
    "diciembre",
)


def format_event_date(event: BandEvent) -> str:
    if not event.event_date:
        return "Fecha por confirmar"
    return f"{event.event_date.day} de {_MONTHS[event.event_date.month - 1]} de {event.event_date.year}"


def format_event_time(event: BandEvent) -> str:
    if not event.event_time:
        return "Hora por confirmar"
    return event.event_time.strftime("%H:%M")


def _join_instruments(instruments: List[str]) -> str:
    if len(instruments) <= 1:
        return instruments[0] if instruments else ""
    return f"{', '.join(instruments[:-1])} y {instruments[-1]}"


def _build_html_body(
    *,
    musician_name: str,
    event_name: str,
    date_label: str,
    time_label: str,
    instrument_label: str,
    assignment_line: str,
    confirm_url: str,
    decline_url: str,
) -> str:
    safe_musician = html.escape(musician_name)
    safe_event = html.escape(event_name)
    safe_date = html.escape(date_label)
    safe_time = html.escape(time_label)
    safe_instrument = html.escape(instrument_label)
    safe_assignment = html.escape(assignment_line)
    safe_confirm = html.escape(confirm_url, quote=True)
    safe_decline = html.escape(decline_url, quote=True)

    return f"""<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Convocatoria · {safe_event}</title>
  </head>
  <body style="margin:0;padding:24px 12px;background-color:#f4f1ea;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1c1917;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background-color:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e7e2d8;box-shadow:0 8px 24px rgba(28,25,23,0.08);">
      <tr>
        <td style="background-color:#181614;padding:24px 28px;color:#f8f5ef;">
          <p style="margin:0 0 6px;font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#d6a15c;font-weight:700;">
            Acordes y Letras · Gestión de Bandas
          </p>
          <h1 style="margin:0;font-size:22px;line-height:1.25;font-weight:700;color:#ffffff;">
            {safe_event}
          </h1>
        </td>
      </tr>
      <tr>
        <td style="padding:28px;">
          <p style="margin:0 0 14px;font-size:16px;line-height:1.5;">
            Hola <strong>{safe_musician}</strong>,
          </p>
          <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#44403c;">
            Has sido convocado/a para participar en esta fecha. Revisa los detalles y confirma tu disponibilidad:
          </p>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#faf8f3;border:1px solid #e7e2d8;border-radius:10px;margin-bottom:22px;">
            <tr>
              <td style="padding:16px 18px;">
                <p style="margin:0 0 8px;font-size:13px;color:#78716c;">
                  <strong style="color:#1c1917;">Fecha:</strong> {safe_date}
                </p>
                <p style="margin:0 0 8px;font-size:13px;color:#78716c;">
                  <strong style="color:#1c1917;">Hora:</strong> {safe_time}
                </p>
                <p style="margin:0;font-size:13px;color:#78716c;">
                  <strong style="color:#1c1917;">Instrumento:</strong>
                  <span style="display:inline-block;margin-left:4px;padding:2px 10px;border-radius:999px;background-color:#efe6d5;color:#7c4d12;font-weight:600;">
                    {safe_instrument}
                  </span>
                </p>
              </td>
            </tr>
          </table>
          <p style="margin:0 0 22px;font-size:14px;line-height:1.5;color:#57534e;">
            {safe_assignment}
          </p>
          <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 auto 12px;">
            <tr>
              <td style="padding-right:10px;">
                <a href="{safe_confirm}" style="display:inline-block;padding:12px 22px;background-color:#15803d;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;border-radius:8px;">
                  ✓ Confirmo
                </a>
              </td>
              <td style="padding-left:10px;">
                <a href="{safe_decline}" style="display:inline-block;padding:12px 22px;background-color:#b91c1c;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;border-radius:8px;">
                  ✕ No puedo
                </a>
              </td>
            </tr>
          </table>
        </td>
      </tr>
      <tr>
        <td style="padding:16px 28px;background-color:#faf8f3;border-top:1px solid #e7e2d8;font-size:12px;color:#78716c;text-align:center;">
          Enviado desde Gestión de Bandas · Acordes y Letras
        </td>
      </tr>
    </table>
  </body>
</html>"""


def build_notification_emails(event: BandEvent) -> List[NotificationEmail]:
    date_label = format_event_date(event)
    time_label = format_event_time(event)
    grouped: dict[int, dict] = {}

    for assignment in sorted(
        event.assignments,
        key=lambda item: (item.instrument.sort_order, item.instrument.id),
    ):
        if not assignment.musician or not assignment.instrument:
            continue

        entry = grouped.setdefault(
            assignment.musician.id,
            {"musician": assignment.musician, "instruments": []},
        )
        if assignment.instrument.name not in entry["instruments"]:
            entry["instruments"].append(assignment.instrument.name)

    emails: List[NotificationEmail] = []
    for entry in grouped.values():
        musician = entry["musician"]
        instrument_label = _join_instruments(entry["instruments"])
        subject = f"Convocatoria · {event.name} · {instrument_label}"
        confirm_url = _build_rsvp_url(event.id, musician.id, "confirmed")
        decline_url = _build_rsvp_url(event.id, musician.id, "declined")
        if len(entry["instruments"]) == 1:
            assignment_line = (
                f"Tu instrumento asignado para esta fecha es: {instrument_label}."
            )
        else:
            assignment_line = (
                f"Tus instrumentos asignados para esta fecha son: {instrument_label}."
            )
        body = (
            f"Hola {musician.name}:\n\n"
            f"Estás convocado/a para «{event.name}» el {date_label} a las {time_label}.\n\n"
            f"{assignment_line}\n\n"
            "Confirma tu asistencia:\n"
            f"- Confirmo: {confirm_url}\n"
            f"- No puedo: {decline_url}\n\n"
            "Un saludo,\n"
            "Gestión de Bandas · Acordes y Letras"
        )
        html_body = _build_html_body(
            musician_name=musician.name,
            event_name=event.name,
            date_label=date_label,
            time_label=time_label,
            instrument_label=instrument_label,
            assignment_line=assignment_line,
            confirm_url=confirm_url,
            decline_url=decline_url,
        )
        emails.append(
            NotificationEmail(
                to=str(musician.email),
                musician_name=musician.name,
                instrument=instrument_label,
                subject=subject,
                body=body,
                html_body=html_body,
            )
        )

    return emails


def _send_one(item: NotificationEmail, config: EmailConfig) -> NotificationEmail:
    message = EmailMessage()
    message["Subject"] = item.subject
    message["From"] = f"{config.sender_name} <{config.sender}>"
    message["To"] = item.to
    message.set_content(item.body)
    if item.html_body:
        message.add_alternative(item.html_body, subtype="html")

    try:
        if config.use_ssl:
            smtp = smtplib.SMTP_SSL(config.host, config.port, timeout=15)
        else:
            smtp = smtplib.SMTP(config.host, config.port, timeout=15)

        with smtp:
            smtp.ehlo()
            if config.use_tls and not config.use_ssl:
                smtp.starttls()
                smtp.ehlo()
            if config.username:
                smtp.login(config.username, config.password)
            smtp.send_message(message)
    except Exception as error:
        logger.exception("No se pudo enviar la convocatoria a %s", item.to)
        return NotificationEmail(
            to=item.to,
            musician_name=item.musician_name,
            instrument=item.instrument,
            subject=item.subject,
            body=item.body,
            status="failed",
            error=str(error),
        )

    return NotificationEmail(
        to=item.to,
        musician_name=item.musician_name,
        instrument=item.instrument,
        subject=item.subject,
        body=item.body,
        status="sent",
    )


def _send_via_brevo(item: NotificationEmail, config: EmailConfig) -> NotificationEmail:
    payload = {
        "sender": {"name": config.sender_name, "email": config.sender},
        "to": [{"email": item.to, "name": item.musician_name}],
        "subject": item.subject,
        "textContent": item.body,
        "htmlContent": item.html_body or item.body,
    }
    request = urllib.request.Request(
        "https://api.brevo.com/v3/smtp/email",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "accept": "application/json",
            "api-key": config.brevo_api_key,
            "content-type": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=15) as response:
            if response.status >= 400:
                raise RuntimeError(f"Brevo devolvió HTTP {response.status}")
    except urllib.error.HTTPError as error:
        detail = error.read().decode("utf-8", errors="ignore")
        logger.exception("Error HTTP de Brevo al enviar a %s: %s", item.to, detail)
        return NotificationEmail(
            to=item.to,
            musician_name=item.musician_name,
            instrument=item.instrument,
            subject=item.subject,
            body=item.body,
            html_body=item.html_body,
            status="failed",
            error=detail or str(error),
        )
    except Exception as error:
        logger.exception("No se pudo enviar por Brevo a %s", item.to)
        return NotificationEmail(
            to=item.to,
            musician_name=item.musician_name,
            instrument=item.instrument,
            subject=item.subject,
            body=item.body,
            html_body=item.html_body,
            status="failed",
            error=str(error),
        )

    return NotificationEmail(
        to=item.to,
        musician_name=item.musician_name,
        instrument=item.instrument,
        subject=item.subject,
        body=item.body,
        html_body=item.html_body,
        status="sent",
    )


def send_notifications(event: BandEvent) -> tuple[EmailConfig, List[NotificationEmail]]:
    config = EmailConfig.from_env()
    emails = build_notification_emails(event)

    if not config.smtp_configured:
        for item in emails:
            logger.info(
                "CORREO SIMULADO -> %s | %s\n%s",
                item.to,
                item.subject,
                item.body,
            )
        return config, [
            NotificationEmail(
                to=item.to,
                musician_name=item.musician_name,
                instrument=item.instrument,
                subject=item.subject,
                body=item.body,
                status="simulated",
            )
            for item in emails
        ]

    if config.mode == "brevo":
        return config, [_send_via_brevo(item, config) for item in emails]

    return config, [_send_one(item, config) for item in emails]


def send_substitute_notification(
    event: BandEvent,
    assignment_id: int,
    substitute_musician_id: int,
    instrument_name: str,
    original_musician_name: Optional[str],
    substitute_name: str,
    to_email: str,
) -> tuple[EmailConfig, NotificationEmail]:
    config = EmailConfig.from_env()
    date_label = format_event_date(event)
    time_label = format_event_time(event)
    location_label = (event.location or "").strip()
    accept_url = _build_substitute_rsvp_url(assignment_id, substitute_musician_id, "accepted")
    decline_url = _build_substitute_rsvp_url(assignment_id, substitute_musician_id, "declined")
    safe_accept = html.escape(accept_url, quote=True)
    safe_decline = html.escape(decline_url, quote=True)

    safe_musician = html.escape(substitute_name)
    safe_event = html.escape(event.name)
    safe_date = html.escape(date_label)
    safe_time = html.escape(time_label)
    safe_instrument = html.escape(instrument_name)
    safe_location = html.escape(location_label)
    location_html = (
        f'<p style="margin:0 0 8px;font-size:13px;color:#78716c;">'
        f'<strong style="color:#1c1917;">Lugar:</strong> {safe_location}</p>'
        if location_label
        else ""
    )
    replaces_text = (
        f" para suplir a {original_musician_name}" if original_musician_name else ""
    )
    safe_replaces = html.escape(replaces_text)

    subject = f"Solicitud de suplencia · {event.name} · {instrument_name}"
    body = (
        f"Hola {substitute_name},\n\n"
        f"Te invitamos a cubrir una suplencia{replaces_text} en {event.name}.\n"
        f"Fecha: {date_label}\n"
        f"Hora: {time_label}\n"
        + (f"Lugar: {location_label}\n" if location_label else "")
        + f"Rol/Instrumento: {instrument_name}\n\n"
        + f"Aceptar suplencia: {accept_url}\n"
        + f"Rechazar suplencia: {decline_url}\n"
    )
    html_body = f"""<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Suplencia · {safe_event}</title>
  </head>
  <body style="margin:0;padding:24px 12px;background-color:#f4f1ea;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1c1917;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background-color:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e7e2d8;box-shadow:0 8px 24px rgba(28,25,23,0.08);">
      <tr>
        <td style="background-color:#181614;padding:24px 28px;color:#f8f5ef;">
          <p style="margin:0 0 6px;font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#d6a15c;font-weight:700;">
            Acordes y Letras · Solicitud de suplencia
          </p>
          <h1 style="margin:0;font-size:22px;line-height:1.25;font-weight:700;color:#ffffff;">
            {safe_event}
          </h1>
        </td>
      </tr>
      <tr>
        <td style="padding:28px;">
          <p style="margin:0 0 14px;font-size:16px;line-height:1.5;">
            Hola <strong>{safe_musician}</strong>,
          </p>
          <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#44403c;">
            El bandleader te solicita cubrir un rol{safe_replaces} en esta fecha:
          </p>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#faf8f3;border:1px solid #e7e2d8;border-radius:10px;margin-bottom:22px;">
            <tr>
              <td style="padding:16px 18px;">
                <p style="margin:0 0 8px;font-size:13px;color:#78716c;">
                  <strong style="color:#1c1917;">Fecha:</strong> {safe_date}
                </p>
                <p style="margin:0 0 8px;font-size:13px;color:#78716c;">
                  <strong style="color:#1c1917;">Hora:</strong> {safe_time}
                </p>
                {location_html}
                <p style="margin:0;font-size:13px;color:#78716c;">
                  <strong style="color:#1c1917;">Instrumento / Rol:</strong>
                  <span style="display:inline-block;margin-left:4px;padding:2px 10px;border-radius:999px;background-color:#efe6d5;color:#7c4d12;font-weight:600;">
                    {safe_instrument}
                  </span>
                </p>
              </td>
            </tr>
          </table>
          <p style="margin:0 0 22px;font-size:14px;line-height:1.5;color:#57534e;">
            Responde directamente desde aquí con un clic:
          </p>
          <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 auto 12px;">
            <tr>
              <td style="padding-right:10px;">
                <a href="{safe_accept}" style="display:inline-block;padding:12px 22px;background-color:#15803d;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;border-radius:8px;">
                  ✓ Aceptar
                </a>
              </td>
              <td style="padding-left:10px;">
                <a href="{safe_decline}" style="display:inline-block;padding:12px 22px;background-color:#b91c1c;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;border-radius:8px;">
                  ✕ Rechazar
                </a>
              </td>
            </tr>
          </table>
        </td>
      </tr>
      <tr>
        <td style="padding:16px 28px;background-color:#faf8f3;border-top:1px solid #e7e2d8;font-size:12px;color:#78716c;text-align:center;">
          Enviado desde Gestión de Bandas · Acordes y Letras
        </td>
      </tr>
    </table>
  </body>
</html>"""

    item = NotificationEmail(
        to=to_email,
        musician_name=substitute_name,
        instrument=instrument_name,
        subject=subject,
        body=body,
        html_body=html_body,
    )
    if not config.smtp_configured:
        logger.info("CORREO SUPLENCIA SIMULADO -> %s | %s\n%s", item.to, item.subject, item.body)
        return config, NotificationEmail(
            to=item.to,
            musician_name=item.musician_name,
            instrument=item.instrument,
            subject=item.subject,
            body=item.body,
            status="simulated",
        )
    if config.mode == "brevo":
        return config, _send_via_brevo(item, config)
    return config, _send_one(item, config)
