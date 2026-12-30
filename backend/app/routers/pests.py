import uuid
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.config import settings
from app.data.translations import SUPPORTED_LANGUAGES, t_backend
from app.database import get_db
from app.ml.inference_service import inference_service
from app.models import Field, InferenceLog, PestDetection, UploadedImage, User
from app.rate_limit import limit_inference
from app.security import get_current_user, sign_media_path

router = APIRouter(prefix="/pests", tags=["Smart Pest Identification"])


def _serialize_pest(p: PestDetection) -> dict:
    sig = sign_media_path(p.image_path)
    return {
        "id": p.id,
        "field_id": p.field_id,
        "crop_type": p.crop_type,
        "inference_mode": p.inference_mode,
        "is_demo_output": p.is_demo_output,
        "pest_key": p.pest_key,
        "pest_name": p.pest_name,
        "confidence_score": p.confidence_score,
        "certainty_status": p.certainty_status,
        "affected_crops": p.affected_crops,
        "visible_symptoms": p.visible_symptoms,
        "potential_damage": p.potential_damage,
        "prevention_methods": p.prevention_methods,
        "ipm_recommendations": p.ipm_recommendations,
        "image_url": f"{settings.API_V1_PREFIX}/media/{p.image_path}?sig={sig}",
        "notes": p.notes,
        "created_at": p.created_at.isoformat() if p.created_at else None,
    }


@router.post("/analyze", status_code=status.HTTP_201_CREATED, dependencies=[Depends(limit_inference)])
async def analyze_pest(
    crop_type: str = Form("tomato"),
    field_id: Optional[int] = Form(None),
    notes: str = Form(""),
    language: str = Form("en"),
    image: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if field_id is not None:
        fld = db.query(Field).filter(Field.id == field_id, Field.owner_id == current_user.id).first()
        if not fld:
            raise HTTPException(status_code=404, detail="Field not found.")

    raw = await image.read()
    lang = language if language in SUPPORTED_LANGUAGES else current_user.preferred_language
    try:
        result = inference_service.analyze_pest_image(
            image_bytes=raw,
            crop_type=crop_type.lower().strip(),
            notes=notes,
            language=lang,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    db.add(
        InferenceLog(
            task_type="pest",
            inference_mode=result["inference_mode"],
            predicted_label=result["pest_name"],
            confidence_score=result["confidence_score"],
            latency_ms=result["latency_ms"],
            success=True,
        )
    )
    db.commit()

    if result["status"] == "poor_image":
        assessed = result["assessed"]
        return JSONResponse(
            status_code=200,
            content={
                "status": "poor_image",
                "quality_status": "poor",
                "quality_score": assessed.quality_score,
                "quality_issues": assessed.quality_issues,
                "message": t_backend(lang, "certainty_poor_image"),
            },
        )

    assessed = result["assessed"]
    pest_dir = settings.UPLOAD_DIR / "pests"
    pest_dir.mkdir(parents=True, exist_ok=True)
    ext = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp"}.get(assessed.mime_type, ".jpg")
    rel_path = f"pests/{uuid.uuid4().hex}{ext}"
    (settings.UPLOAD_DIR / rel_path).write_bytes(raw)

    record = PestDetection(
        owner_id=current_user.id,
        field_id=field_id,
        crop_type=crop_type.lower().strip(),
        inference_mode=result["inference_mode"],
        is_demo_output=result["is_demo_output"],
        pest_key=result["pest_key"],
        pest_name=result["pest_name"],
        confidence_score=result["confidence_score"],
        certainty_status=result["certainty_status"],
        affected_crops=result["affected_crops"],
        visible_symptoms=result["visible_symptoms"],
        potential_damage=result["potential_damage"],
        prevention_methods=result["prevention_methods"],
        ipm_recommendations=result["ipm_recommendations"],
        image_path=rel_path,
        notes=notes.strip(),
    )
    db.add(record)
    db.commit()
    db.refresh(record)

    db.add(
        UploadedImage(
            owner_id=current_user.id,
            pest_detection_id=record.id,
            file_path=rel_path,
            original_filename=(image.filename or "pest.jpg")[:180],
            mime_type=assessed.mime_type,
            file_size_bytes=len(raw),
            width=assessed.width,
            height=assessed.height,
            quality_score=assessed.quality_score,
            quality_status=assessed.quality_status,
            quality_issues=assessed.quality_issues,
            visual_metrics=assessed.visual_metrics,
        )
    )
    db.commit()

    out = _serialize_pest(record)
    out["status"] = "ok"
    out["source_reference"] = result.get("source_reference", "")
    return out


@router.get("/history")
def list_pest_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(PestDetection)
        .filter(PestDetection.owner_id == current_user.id)
        .order_by(PestDetection.created_at.desc())
        .all()
    )
    return [_serialize_pest(r) for r in rows]
