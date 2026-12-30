from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.data.translations import SUPPORTED_LANGUAGES
from app.database import get_db
from app.models import ChatHistory, DiagnosisHistory, Field, User
from app.schemas import AssistantChatRequest
from app.security import get_current_user
from app.services.assistant_service import generate_assistant_reply

router = APIRouter(prefix="/assistant", tags=["CropGuard AI Assistant"])


@router.get("/history")
def get_chat_history(
    session_id: str = Query(default="default"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(ChatHistory)
        .filter(ChatHistory.user_id == current_user.id, ChatHistory.session_id == session_id)
        .order_by(ChatHistory.created_at.asc())
        .limit(100)
        .all()
    )
    return [
        {
            "id": r.id,
            "role": r.role,
            "language": r.language,
            "message": r.message,
            "provider": r.provider,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rows
    ]


@router.delete("/history")
def clear_chat_history(
    session_id: str = Query(default="default"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.query(ChatHistory).filter(ChatHistory.user_id == current_user.id, ChatHistory.session_id == session_id).delete()
    db.commit()
    return {"status": "cleared"}


@router.post("/chat")
async def chat_with_assistant(
    payload: AssistantChatRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    lang = payload.language if payload.language in SUPPORTED_LANGUAGES else current_user.preferred_language

    diag_ctx = None
    if payload.context_diagnosis_id:
        d = (
            db.query(DiagnosisHistory)
            .filter(DiagnosisHistory.id == payload.context_diagnosis_id, DiagnosisHistory.owner_id == current_user.id)
            .first()
        )
        if d:
            diag_ctx = {
                "crop_type": d.crop_type,
                "predicted_label": d.predicted_label,
                "confidence_score": d.confidence_score,
                "severity_level": d.severity_level,
                "recommendations": d.recommendations,
            }

    fld_ctx = None
    if payload.context_field_id:
        f = (
            db.query(Field)
            .filter(Field.id == payload.context_field_id, Field.owner_id == current_user.id)
            .first()
        )
        if f:
            fld_ctx = {
                "name": f.name,
                "crop_type": f.crop_type,
                "growth_stage": f.growth_stage,
                "soil_condition": f.soil_condition,
            }

    db.add(
        ChatHistory(
            user_id=current_user.id,
            session_id=payload.session_id,
            role="user",
            language=lang,
            message=payload.message.strip(),
            context_diagnosis_id=payload.context_diagnosis_id,
            context_field_id=payload.context_field_id,
        )
    )
    db.commit()

    reply, provider = await generate_assistant_reply(
        user_message=payload.message.strip(),
        language=lang,
        diagnosis_context=diag_ctx,
        field_context=fld_ctx,
    )

    assistant_msg = ChatHistory(
        user_id=current_user.id,
        session_id=payload.session_id,
        role="assistant",
        language=lang,
        message=reply,
        context_diagnosis_id=payload.context_diagnosis_id,
        context_field_id=payload.context_field_id,
        provider=provider,
    )
    db.add(assistant_msg)
    db.commit()
    db.refresh(assistant_msg)

    return {
        "id": assistant_msg.id,
        "role": "assistant",
        "language": lang,
        "message": reply,
        "provider": provider,
        "created_at": assistant_msg.created_at.isoformat() if assistant_msg.created_at else None,
    }
