import smtplib
from email.message import EmailMessage
from sqlalchemy.orm import Session

from app.config import settings
from app.models import FarmerProfile, Notification


def send_optional_email(to_email: str, subject: str, body: str) -> bool:
    """Send email notification only when SMTP is explicitly configured."""
    if not settings.SMTP_HOST or not to_email:
        return False
    try:
        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = settings.SMTP_FROM_EMAIL
        msg["To"] = to_email
        msg.set_content(body)
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=8) as server:
            server.starttls()
            if settings.SMTP_USER and settings.SMTP_PASSWORD:
                server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            server.send_message(msg)
        return True
    except Exception:
        return False


def create_notification(
    db: Session,
    user_id: int,
    category: str,
    title_text: str,
    message_text: str,
    link_path: str = "/dashboard",
    title_key: str = "",
    message_key: str = "",
    params: dict | None = None,
    user_email: str = "",
) -> Notification:
    profile = db.query(FarmerProfile).filter(FarmerProfile.user_id == user_id).first()
    inapp_enabled = profile.notification_inapp_enabled if profile else True
    email_enabled = profile.notification_email_enabled if profile else False

    notif = Notification(
        user_id=user_id,
        category=category,
        title_key=title_key,
        message_key=message_key,
        title_text=title_text,
        message_text=message_text,
        params=params or {},
        link_path=link_path,
        is_read=not inapp_enabled,
    )
    db.add(notif)
    db.commit()
    db.refresh(notif)

    if email_enabled and user_email:
        send_optional_email(user_email, f"[CropGuard AI] {title_text}", message_text)

    return notif
