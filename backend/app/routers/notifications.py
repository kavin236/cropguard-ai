from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Field, InspectionReminder, Notification, User
from app.schemas import ReminderCreateRequest
from app.security import get_current_user

router = APIRouter(prefix="/notifications", tags=["Notifications & Smart Reminders"])


@router.get("")
def list_notifications(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id)
        .order_by(Notification.created_at.desc())
        .limit(60)
        .all()
    )
    unread = sum(1 for r in rows if not r.is_read)
    return {
        "unread_count": unread,
        "items": [
            {
                "id": r.id,
                "category": r.category,
                "title_text": r.title_text,
                "message_text": r.message_text,
                "link_path": r.link_path,
                "is_read": r.is_read,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ],
    }


@router.post("/{notification_id}/read")
def mark_read(
    notification_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    row = (
        db.query(Notification)
        .filter(Notification.id == notification_id, Notification.user_id == current_user.id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Notification not found.")
    row.is_read = True
    db.commit()
    return {"status": "read"}


@router.post("/read-all")
def mark_all_read(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.query(Notification).filter(Notification.user_id == current_user.id, Notification.is_read == False).update(
        {"is_read": True}
    )
    db.commit()
    return {"status": "all_read"}


@router.get("/reminders")
def list_reminders(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(InspectionReminder)
        .filter(InspectionReminder.user_id == current_user.id)
        .order_by(InspectionReminder.scheduled_for.asc())
        .all()
    )
    return [
        {
            "id": r.id,
            "field_id": r.field_id,
            "title": r.title,
            "scheduled_for": r.scheduled_for,
            "notes": r.notes,
            "is_completed": r.is_completed,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rows
    ]


@router.post("/reminders", status_code=status.HTTP_201_CREATED)
def create_reminder(
    payload: ReminderCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.field_id is not None:
        fld = db.query(Field).filter(Field.id == payload.field_id, Field.owner_id == current_user.id).first()
        if not fld:
            raise HTTPException(status_code=404, detail="Field not found.")
    rem = InspectionReminder(
        user_id=current_user.id,
        field_id=payload.field_id,
        title=payload.title.strip(),
        scheduled_for=payload.scheduled_for.strip(),
        notes=payload.notes.strip(),
    )
    db.add(rem)
    db.commit()
    db.refresh(rem)
    return {
        "id": rem.id,
        "field_id": rem.field_id,
        "title": rem.title,
        "scheduled_for": rem.scheduled_for,
        "notes": rem.notes,
        "is_completed": rem.is_completed,
    }


@router.patch("/reminders/{reminder_id}/toggle")
def toggle_reminder(
    reminder_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rem = (
        db.query(InspectionReminder)
        .filter(InspectionReminder.id == reminder_id, InspectionReminder.user_id == current_user.id)
        .first()
    )
    if not rem:
        raise HTTPException(status_code=404, detail="Reminder not found.")
    rem.is_completed = not rem.is_completed
    db.commit()
    return {"id": rem.id, "is_completed": rem.is_completed}


@router.delete("/reminders/{reminder_id}")
def delete_reminder(
    reminder_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rem = (
        db.query(InspectionReminder)
        .filter(InspectionReminder.id == reminder_id, InspectionReminder.user_id == current_user.id)
        .first()
    )
    if not rem:
        raise HTTPException(status_code=404, detail="Reminder not found.")
    db.delete(rem)
    db.commit()
    return {"status": "deleted"}
