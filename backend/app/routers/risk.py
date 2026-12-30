from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.data.translations import SUPPORTED_LANGUAGES, t_backend
from app.database import get_db
from app.models import DiagnosisHistory, Field, RiskAssessment, User, WeatherObservation
from app.schemas import RiskEvaluateRequest
from app.security import get_current_user
from app.services.notification_service import create_notification
from app.services.risk_engine import compute_field_risk

router = APIRouter(prefix="/risk", tags=["Intelligent Risk Assessment"])


def _serialize_risk(r: RiskAssessment, db: Session) -> dict:
    fld = db.query(Field).filter(Field.id == r.field_id).first()
    return {
        "id": r.id,
        "field_id": r.field_id,
        "field_name": fld.name if fld else f"Field #{r.field_id}",
        "crop_type": fld.crop_type if fld else "",
        "risk_level": r.risk_level,
        "risk_score": r.risk_score,
        "is_estimated_risk": r.is_estimated_risk,
        "contributing_factors": r.contributing_factors,
        "explanation": r.explanation,
        "preventive_actions": r.preventive_actions,
        "reinspection_days": r.reinspection_days,
        "suggested_reinspection_date": r.suggested_reinspection_date,
        "created_at": r.created_at.isoformat() if r.created_at else None,
    }


@router.post("/evaluate", status_code=status.HTTP_201_CREATED)
def evaluate_risk(
    payload: RiskEvaluateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    field = db.query(Field).filter(Field.id == payload.field_id, Field.owner_id == current_user.id).first()
    if not field:
        raise HTTPException(status_code=404, detail="Field not found.")

    latest_obs = (
        db.query(WeatherObservation)
        .filter(WeatherObservation.field_id == field.id, WeatherObservation.owner_id == current_user.id)
        .order_by(WeatherObservation.observed_at.desc())
        .first()
    )

    temp = payload.temperature_c if payload.temperature_c is not None else (latest_obs.temperature_c if latest_obs else 28.0)
    hum = payload.humidity_pct if payload.humidity_pct is not None else (latest_obs.humidity_pct if latest_obs else 68.0)
    rain = payload.rainfall_mm if payload.rainfall_mm is not None else (latest_obs.rainfall_mm if latest_obs else 0.0)
    pm25 = payload.pm25_ugm3 if payload.pm25_ugm3 is not None else (latest_obs.pm25_ugm3 if latest_obs else None)
    smoke = payload.smoke_observed or (latest_obs.smoke_observed if latest_obs else False)
    soil = payload.soil_condition or field.soil_condition

    recent_diseases = (
        db.query(DiagnosisHistory)
        .filter(
            DiagnosisHistory.field_id == field.id,
            DiagnosisHistory.owner_id == current_user.id,
            DiagnosisHistory.disease_key != "healthy_leaf",
        )
        .count()
    )

    lang = payload.language if payload.language in SUPPORTED_LANGUAGES else current_user.preferred_language
    res = compute_field_risk(
        crop_type=field.crop_type,
        temperature_c=temp,
        humidity_pct=hum,
        rainfall_mm=rain,
        pm25_ugm3=pm25,
        smoke_observed=smoke,
        observed_symptoms=payload.observed_symptoms,
        recent_disease_count=recent_diseases,
        soil_condition=soil,
        language=lang,
    )

    rec = RiskAssessment(
        field_id=field.id,
        owner_id=current_user.id,
        risk_level=res["risk_level"],
        risk_score=res["risk_score"],
        is_estimated_risk=True,
        contributing_factors=res["contributing_factors"],
        explanation=res["explanation"],
        preventive_actions=res["preventive_actions"],
        reinspection_days=res["reinspection_days"],
        suggested_reinspection_date=res["suggested_reinspection_date"],
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)

    if res["risk_level"] in ("High Risk", "Critical Risk"):
        localized_lvl = t_backend(lang, f"risk_label_{res['risk_level']}")
        create_notification(
            db=db,
            user_id=current_user.id,
            category="risk",
            title_text=t_backend(lang, "notif_risk_title"),
            message_text=t_backend(
                lang,
                "notif_risk_msg",
                field=field.name,
                level=localized_lvl,
                days=res["reinspection_days"],
            ),
            link_path="/risk-assessment",
            user_email=current_user.email,
        )

    return _serialize_risk(rec, db)


@router.get("/overview")
def risk_overview(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return latest risk assessment per field plus full assessment history."""
    rows = (
        db.query(RiskAssessment)
        .filter(RiskAssessment.owner_id == current_user.id)
        .order_by(RiskAssessment.created_at.desc())
        .all()
    )
    latest_by_field: dict[int, dict] = {}
    history = []
    for r in rows:
        item = _serialize_risk(r, db)
        history.append(item)
        if r.field_id not in latest_by_field:
            latest_by_field[r.field_id] = item
    return {"latest_per_field": list(latest_by_field.values()), "history": history[:30]}
