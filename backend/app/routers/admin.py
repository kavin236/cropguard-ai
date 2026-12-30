from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.ml.inference_service import inference_service
from app.models import (
    CommunityPost,
    CropCatalogItem,
    DiagnosisHistory,
    DiseaseCatalogItem,
    Field,
    InferenceLog,
    KnowledgeArticle,
    PestCatalogItem,
    PestDetection,
    TranslationOverride,
    User,
)
from app.schemas import AdminAdvisoryCreate, ExpertReviewDecision, TranslationOverrideUpsert
from app.security import require_admin
from app.services.notification_service import create_notification

router = APIRouter(prefix="/admin", tags=["Administrator Panel"])


@router.get("/overview")
def admin_overview(
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    total_users = db.query(User).count()
    farmers_count = db.query(User).filter(User.role == "farmer").count()
    total_fields = db.query(Field).count()
    total_diagnoses = db.query(DiagnosisHistory).count()
    total_pests = db.query(PestDetection).count()
    pending_expert = db.query(DiagnosisHistory).filter(DiagnosisHistory.expert_review_status == "pending").count()
    flagged_posts = db.query(CommunityPost).filter(CommunityPost.is_flagged == True).count()

    avg_latency = db.query(func.coalesce(func.avg(InferenceLog.latency_ms), 0.0)).scalar() or 0.0
    error_count = db.query(InferenceLog).filter(InferenceLog.success == False).count()

    recent_diagnoses = (
        db.query(DiagnosisHistory).order_by(DiagnosisHistory.created_at.desc()).limit(15).all()
    )

    return {
        "stats": {
            "total_users": total_users,
            "farmers_count": farmers_count,
            "total_fields": total_fields,
            "total_diagnoses": total_diagnoses,
            "total_pests": total_pests,
            "pending_expert_reviews": pending_expert,
            "flagged_community_posts": flagged_posts,
        },
        "model_status": inference_service.get_model_status(),
        "inference_telemetry": {
            "total_runs": db.query(InferenceLog).count(),
            "avg_latency_ms": round(float(avg_latency), 2),
            "error_count": error_count,
        },
        "recent_diagnoses": [
            {
                "id": d.id,
                "owner_id": d.owner_id,
                "crop_type": d.crop_type,
                "predicted_label": d.predicted_label,
                "confidence_score": d.confidence_score,
                "inference_mode": d.inference_mode,
                "certainty_status": d.certainty_status,
                "expert_review_status": d.expert_review_status,
                "created_at": d.created_at.isoformat() if d.created_at else None,
            }
            for d in recent_diagnoses
        ],
    }


@router.get("/users")
def list_users(
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    users = db.query(User).order_by(User.created_at.desc()).all()
    return [
        {
            "id": u.id,
            "full_name": u.full_name,
            "email": u.email,
            "role": u.role,
            "is_active": u.is_active,
            "preferred_language": u.preferred_language,
            "district": u.profile.district if u.profile else "",
            "state": u.profile.state if u.profile else "",
            "created_at": u.created_at.isoformat() if u.created_at else None,
        }
        for u in users
    ]


@router.patch("/users/{user_id}/toggle-active")
def toggle_user_active(
    user_id: int,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    if user_id == admin_user.id:
        raise HTTPException(status_code=400, detail="Cannot deactivate your own admin account.")
    u = db.query(User).filter(User.id == user_id).first()
    if not u:
        raise HTTPException(status_code=404, detail="User not found.")
    u.is_active = not u.is_active
    db.commit()
    return {"id": u.id, "is_active": u.is_active}


@router.get("/expert-reviews")
def list_expert_reviews(
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(DiagnosisHistory)
        .filter(DiagnosisHistory.expert_review_requested == True)
        .order_by(DiagnosisHistory.created_at.desc())
        .all()
    )
    return [
        {
            "id": d.id,
            "owner_id": d.owner_id,
            "crop_type": d.crop_type,
            "predicted_label": d.predicted_label,
            "confidence_score": d.confidence_score,
            "certainty_status": d.certainty_status,
            "expert_review_status": d.expert_review_status,
            "expert_notes": d.expert_notes,
            "created_at": d.created_at.isoformat() if d.created_at else None,
        }
        for d in rows
    ]


@router.post("/expert-reviews/{diagnosis_id}/resolve")
def resolve_expert_review(
    diagnosis_id: int,
    payload: ExpertReviewDecision,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    diag = db.query(DiagnosisHistory).filter(DiagnosisHistory.id == diagnosis_id).first()
    if not diag:
        raise HTTPException(status_code=404, detail="Diagnosis not found.")
    diag.expert_review_status = "reviewed"
    diag.expert_notes = payload.expert_notes.strip()
    diag.reviewed_by = admin_user.id
    db.commit()

    owner = db.query(User).filter(User.id == diag.owner_id).first()
    if owner:
        create_notification(
            db=db,
            user_id=owner.id,
            category="expert",
            title_text="Expert Consultation Updated",
            message_text=f"Agronomy reviewer responded to your Diagnosis #{diag.id}: {diag.expert_notes[:120]}",
            link_path="/dashboard?tab=history",
            user_email=owner.email,
        )
    return {"status": "reviewed", "diagnosis_id": diag.id}


@router.get("/catalog-summary")
def admin_catalogs(
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    return {
        "crops": [{"id": c.id, "crop_key": c.crop_key, "names": c.names, "is_active": c.is_active} for c in db.query(CropCatalogItem).all()],
        "diseases": [{"id": d.id, "disease_key": d.disease_key, "crop_key": d.crop_key, "category": d.category, "names": d.names, "is_active": d.is_active} for d in db.query(DiseaseCatalogItem).all()],
        "pests": [{"id": p.id, "pest_key": p.pest_key, "names": p.names, "is_active": p.is_active} for p in db.query(PestCatalogItem).all()],
        "articles": [{"id": a.id, "slug": a.slug, "category": a.category, "titles": a.titles, "is_published": a.is_published} for a in db.query(KnowledgeArticle).all()],
    }


@router.patch("/crops/{crop_id}/toggle")
def toggle_crop(crop_id: int, _admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    item = db.query(CropCatalogItem).filter(CropCatalogItem.id == crop_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Crop not found.")
    item.is_active = not item.is_active
    db.commit()
    return {"id": item.id, "is_active": item.is_active}


@router.patch("/diseases/{disease_id}/toggle")
def toggle_disease(disease_id: int, _admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    item = db.query(DiseaseCatalogItem).filter(DiseaseCatalogItem.id == disease_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Disease not found.")
    item.is_active = not item.is_active
    db.commit()
    return {"id": item.id, "is_active": item.is_active}


@router.patch("/articles/{article_id}/toggle")
def toggle_article(article_id: int, _admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    item = db.query(KnowledgeArticle).filter(KnowledgeArticle.id == article_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Article not found.")
    item.is_published = not item.is_published
    db.commit()
    return {"id": item.id, "is_published": item.is_published}


@router.get("/community/flagged")
def list_flagged_posts(_admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.query(CommunityPost).filter(CommunityPost.is_flagged == True).all()
    return [{"id": p.id, "title": p.title, "content": p.content, "is_approved": p.is_approved} for p in rows]


@router.post("/community/{post_id}/moderate")
def moderate_post(post_id: int, approve: bool = True, _admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    p = db.query(CommunityPost).filter(CommunityPost.id == post_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Post not found.")
    p.is_flagged = False
    p.is_approved = approve
    db.commit()
    return {"id": p.id, "is_approved": p.is_approved}


@router.get("/translations")
def list_translation_overrides(_admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.query(TranslationOverride).order_by(TranslationOverride.translation_key.asc()).all()
    return [
        {
            "id": r.id,
            "translation_key": r.translation_key,
            "en": r.en,
            "ta": r.ta,
            "ml": r.ml,
            "te": r.te,
            "hi": r.hi,
        }
        for r in rows
    ]


@router.post("/translations")
def upsert_translation_override(
    payload: TranslationOverrideUpsert,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    row = db.query(TranslationOverride).filter(TranslationOverride.translation_key == payload.translation_key).first()
    if not row:
        row = TranslationOverride(translation_key=payload.translation_key)
        db.add(row)
    row.en = payload.en
    row.ta = payload.ta
    row.ml = payload.ml
    row.te = payload.te
    row.hi = payload.hi
    db.commit()
    db.refresh(row)
    return {"status": "saved", "id": row.id}


@router.post("/advisories/broadcast")
def broadcast_advisory(
    payload: AdminAdvisoryCreate,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    if payload.target_user_id:
        users = db.query(User).filter(User.id == payload.target_user_id, User.is_active == True).all()
    else:
        users = db.query(User).filter(User.role == "farmer", User.is_active == True).all()

    for u in users:
        create_notification(
            db=db,
            user_id=u.id,
            category="advisory",
            title_text=payload.title.strip(),
            message_text=payload.message.strip(),
            link_path="/knowledge",
            user_email=u.email,
        )
    return {"status": "sent", "recipients": len(users)}
