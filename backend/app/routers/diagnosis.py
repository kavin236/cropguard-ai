import json
import uuid
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse, JSONResponse
from sqlalchemy.orm import Session

from app.config import settings
from app.data.agricultural_catalog import CROPS_DATA
from app.data.translations import SUPPORTED_LANGUAGES, t_backend
from app.database import get_db
from app.ml.inference_service import inference_service
from app.models import (
    DiagnosisHistory,
    Farm,
    Field,
    InferenceLog,
    Report,
    UploadedImage,
    User,
)
from app.rate_limit import limit_inference
from app.security import get_current_user, sign_media_path
from app.services.notification_service import create_notification
from app.services.pdf_service import generate_diagnosis_pdf

router = APIRouter(prefix="/diagnosis", tags=["AI Crop Diagnosis"])


def _media_url(rel_path: str) -> str:
    sig = sign_media_path(rel_path)
    return f"{settings.API_V1_PREFIX}/media/{rel_path}?sig={sig}"


def _serialize_diagnosis(diag: DiagnosisHistory, db: Session) -> dict:
    field_name = ""
    if diag.field_id:
        fld = db.query(Field).filter(Field.id == diag.field_id).first()
        field_name = fld.name if fld else ""

    imgs = [
        {
            "id": img.id,
            "url": _media_url(img.file_path),
            "original_filename": img.original_filename,
            "width": img.width,
            "height": img.height,
            "quality_score": img.quality_score,
            "quality_status": img.quality_status,
            "quality_issues": img.quality_issues,
            "visual_metrics": img.visual_metrics,
        }
        for img in diag.images
    ]
    return {
        "id": diag.id,
        "field_id": diag.field_id,
        "field_name": field_name,
        "crop_type": diag.crop_type,
        "inference_mode": diag.inference_mode,
        "is_demo_output": diag.is_demo_output,
        "predicted_label": diag.predicted_label,
        "disease_key": diag.disease_key,
        "disease_category": diag.disease_category,
        "confidence_score": diag.confidence_score,
        "certainty_status": diag.certainty_status,
        "severity_level": diag.severity_level,
        "symptoms_selected": diag.symptoms_selected,
        "symptoms_detected": diag.symptoms_detected,
        "field_conditions": diag.field_conditions,
        "contributing_conditions": diag.contributing_conditions,
        "recommendations": diag.recommendations,
        "prevention_guidance": diag.prevention_guidance,
        "monitoring_suggestions": diag.monitoring_suggestions,
        "expert_review_requested": diag.expert_review_requested,
        "expert_review_status": diag.expert_review_status,
        "expert_notes": diag.expert_notes,
        "images": imgs,
        "created_at": diag.created_at.isoformat() if diag.created_at else None,
    }


@router.get("/model-status")
def model_status():
    return inference_service.get_model_status()


@router.post("/analyze", status_code=status.HTTP_201_CREATED, dependencies=[Depends(limit_inference)])
async def analyze_crop(
    crop_type: str = Form(...),
    field_id: Optional[int] = Form(None),
    temperature_c: float = Form(28.0),
    humidity_pct: float = Form(70.0),
    rainfall_mm: float = Form(0.0),
    soil_condition: str = Form("Moist"),
    growth_stage: str = Form("Vegetative"),
    symptoms_json: str = Form("[]"),
    notes: str = Form(""),
    language: str = Form("en"),
    images: list[UploadFile] = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Multi-image AI Crop Disease Diagnosis endpoint with OpenCV quality check & model/demo separation."""
    if not images:
        raise HTTPException(status_code=400, detail="Please upload at least one crop leaf image.")
    if len(images) > 5:
        raise HTTPException(status_code=400, detail="Maximum 5 images per diagnosis inspection.")

    if field_id is not None:
        fld = db.query(Field).filter(Field.id == field_id, Field.owner_id == current_user.id).first()
        if not fld:
            raise HTTPException(status_code=404, detail="Selected field not found.")

    try:
        symptoms = json.loads(symptoms_json)
        if not isinstance(symptoms, list):
            symptoms = []
    except Exception:
        symptoms = []

    lang = language if language in SUPPORTED_LANGUAGES else current_user.preferred_language
    raw_list: list[bytes] = []
    filenames: list[str] = []
    for f in images:
        content = await f.read()
        raw_list.append(content)
        filenames.append(f.filename or "leaf.jpg")

    field_conditions = {
        "temperature_c": temperature_c,
        "humidity_pct": humidity_pct,
        "rainfall_mm": rainfall_mm,
        "soil_condition": soil_condition,
        "growth_stage": growth_stage,
        "notes": notes,
    }

    try:
        result = inference_service.analyze_crop_images(
            image_bytes_list=raw_list,
            crop_type=crop_type.lower().strip(),
            symptoms=symptoms,
            field_conditions=field_conditions,
            language=lang,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        db.add(
            InferenceLog(
                task_type="disease",
                inference_mode="error",
                predicted_label="Error",
                confidence_score=0.0,
                latency_ms=0.0,
                success=False,
                error_message=str(exc),
            )
        )
        db.commit()
        raise HTTPException(status_code=500, detail="Failed to analyze image.")

    db.add(
        InferenceLog(
            task_type="disease",
            inference_mode=result["inference_mode"],
            predicted_label=result["predicted_label"],
            confidence_score=result["confidence_score"],
            latency_ms=result["latency_ms"],
            success=True,
        )
    )
    db.commit()

    # If all uploaded images had poor quality, ask user for clearer image without saving fake diagnosis
    if result["status"] == "poor_image":
        return JSONResponse(
            status_code=200,
            content={
                "status": "poor_image",
                "quality_status": "poor",
                "quality_score": result["quality_score"],
                "quality_issues": result["quality_issues"],
                "message": t_backend(lang, "certainty_poor_image"),
                "inference_mode": result["inference_mode"],
                "is_demo_output": result["is_demo_output"],
            },
        )

    # Persist diagnosis and uploaded image files safely
    diag = DiagnosisHistory(
        owner_id=current_user.id,
        field_id=field_id,
        crop_type=crop_type.lower().strip(),
        inference_mode=result["inference_mode"],
        is_demo_output=result["is_demo_output"],
        predicted_label=result["predicted_label"],
        disease_key=result["disease_key"],
        disease_category=result["disease_category"],
        confidence_score=result["confidence_score"],
        certainty_status=result["certainty_status"],
        severity_level=result["severity_level"],
        symptoms_selected=symptoms,
        symptoms_detected=result["symptoms_detected"],
        field_conditions=field_conditions,
        contributing_conditions=result["contributing_conditions"],
        recommendations=result["recommendations"],
        prevention_guidance=result["prevention_guidance"],
        monitoring_suggestions=result["monitoring_suggestions"],
    )
    db.add(diag)
    db.commit()
    db.refresh(diag)

    diag_dir = settings.UPLOAD_DIR / "diagnosis"
    diag_dir.mkdir(parents=True, exist_ok=True)
    ext_map = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp"}

    for idx, assessed in enumerate(result["assessed_images"]):
        ext = ext_map.get(assessed.mime_type, ".jpg")
        rel_path = f"diagnosis/{uuid.uuid4().hex}{ext}"
        abs_path = settings.UPLOAD_DIR / rel_path
        abs_path.write_bytes(raw_list[idx])

        db.add(
            UploadedImage(
                owner_id=current_user.id,
                diagnosis_id=diag.id,
                file_path=rel_path,
                original_filename=filenames[idx][:180],
                mime_type=assessed.mime_type,
                file_size_bytes=len(raw_list[idx]),
                width=assessed.width,
                height=assessed.height,
                quality_score=assessed.quality_score,
                quality_status=assessed.quality_status,
                quality_issues=assessed.quality_issues,
                visual_metrics=assessed.visual_metrics,
            )
        )
    db.commit()
    db.refresh(diag)

    conf_pct = round(diag.confidence_score * 100, 1)
    create_notification(
        db=db,
        user_id=current_user.id,
        category="diagnosis",
        title_text=t_backend(lang, "notif_diag_title"),
        message_text=t_backend(lang, "notif_diag_msg", crop=crop_type.title(), label=diag.predicted_label, confidence=conf_pct),
        link_path="/dashboard?tab=history",
        user_email=current_user.email,
    )

    payload = _serialize_diagnosis(diag, db)
    payload["status"] = "ok"
    payload["description"] = result.get("description", "")
    payload["source_reference"] = result.get("source_reference", "")
    payload["latency_ms"] = result["latency_ms"]
    return payload


@router.get("/history")
def list_history(
    q: str = Query(default=""),
    crop_type: str = Query(default=""),
    category: str = Query(default=""),
    date_from: str = Query(default=""),
    date_to: str = Query(default=""),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(DiagnosisHistory).filter(DiagnosisHistory.owner_id == current_user.id)
    if crop_type:
        query = query.filter(DiagnosisHistory.crop_type == crop_type.lower())
    if category:
        query = query.filter(DiagnosisHistory.disease_category == category)
    rows = query.order_by(DiagnosisHistory.created_at.desc()).all()

    out = []
    q_low = q.strip().lower()
    for row in rows:
        dt_str = row.created_at.strftime("%Y-%m-%d") if row.created_at else ""
        if date_from and dt_str < date_from:
            continue
        if date_to and dt_str > date_to:
            continue
        if q_low and q_low not in row.predicted_label.lower() and q_low not in row.crop_type.lower():
            continue
        out.append(_serialize_diagnosis(row, db))
    return out


@router.get("/compare")
def compare_diagnoses(
    ids: str = Query(..., description="Comma-separated diagnosis IDs to compare"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        id_list = [int(x.strip()) for x in ids.split(",") if x.strip()]
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid diagnosis ID list.")

    rows = (
        db.query(DiagnosisHistory)
        .filter(DiagnosisHistory.id.in_(id_list), DiagnosisHistory.owner_id == current_user.id)
        .order_by(DiagnosisHistory.created_at.asc())
        .all()
    )
    return [_serialize_diagnosis(r, db) for r in rows]


@router.get("/{diagnosis_id}")
def get_diagnosis(
    diagnosis_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    row = (
        db.query(DiagnosisHistory)
        .filter(DiagnosisHistory.id == diagnosis_id, DiagnosisHistory.owner_id == current_user.id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Diagnosis record not found.")
    return _serialize_diagnosis(row, db)


@router.post("/{diagnosis_id}/request-expert")
def request_expert_review(
    diagnosis_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    row = (
        db.query(DiagnosisHistory)
        .filter(DiagnosisHistory.id == diagnosis_id, DiagnosisHistory.owner_id == current_user.id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Diagnosis record not found.")
    row.expert_review_requested = True
    if row.expert_review_status == "none":
        row.expert_review_status = "pending"
    db.commit()
    return {"status": "expert_review_requested", "expert_review_status": row.expert_review_status}


@router.get("/{diagnosis_id}/report")
def download_pdf_report(
    diagnosis_id: int,
    language: str = Query(default="en"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    diag = (
        db.query(DiagnosisHistory)
        .filter(DiagnosisHistory.id == diagnosis_id, DiagnosisHistory.owner_id == current_user.id)
        .first()
    )
    if not diag:
        raise HTTPException(status_code=404, detail="Diagnosis record not found.")

    lang = language if language in SUPPORTED_LANGUAGES else current_user.preferred_language
    serialized = _serialize_diagnosis(diag, db)

    crop_display = diag.crop_type.title()
    for c in CROPS_DATA:
        if c["crop_key"] == diag.crop_type:
            crop_display = c["names"].get(lang, c["names"]["en"])
            break

    location_label = "India"
    if current_user.profile:
        location_label = f"{current_user.profile.district}, {current_user.profile.state}".strip(", ")
    if diag.field_id:
        fld = db.query(Field).filter(Field.id == diag.field_id).first()
        if fld:
            frm = db.query(Farm).filter(Farm.id == fld.farm_id).first()
            if frm:
                location_label = frm.location_name

    img_abs = None
    if diag.images:
        candidate = settings.UPLOAD_DIR / diag.images[0].file_path
        if candidate.exists():
            img_abs = str(candidate)

    pdf_path = generate_diagnosis_pdf(
        diagnosis=serialized,
        farmer_name=current_user.full_name,
        location_label=location_label,
        crop_display=crop_display,
        field_name=serialized.get("field_name") or "-",
        image_abs_path=img_abs,
        language=lang,
    )

    rep = Report(
        user_id=current_user.id,
        diagnosis_id=diag.id,
        language=lang,
        file_path=pdf_path.name,
    )
    db.add(rep)
    db.commit()

    return FileResponse(
        path=str(pdf_path),
        media_type="application/pdf",
        filename=f"CropGuard_Report_{diag.id}_{lang}.pdf",
    )
