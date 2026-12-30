from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import DiagnosisHistory, Field, PestDetection, RiskAssessment, User, WeatherObservation
from app.security import get_optional_user

router = APIRouter(prefix="/impact", tags=["Environmental Impact & Dashboard Metrics"])


@router.get("/summary")
def get_impact_summary(
    current_user: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    """
    Returns verified database counts + transparent formula-driven estimates.
    Explicitly separates measured DB totals from illustrative Smart India Hackathon target metrics.
    """
    scope_user_id = current_user.id if current_user and current_user.role != "admin" else None

    diag_q = db.query(DiagnosisHistory)
    field_q = db.query(Field)
    pest_q = db.query(PestDetection)
    risk_q = db.query(RiskAssessment)
    obs_q = db.query(WeatherObservation)

    if scope_user_id is not None:
        diag_q = diag_q.filter(DiagnosisHistory.owner_id == scope_user_id)
        field_q = field_q.filter(Field.owner_id == scope_user_id)
        pest_q = pest_q.filter(PestDetection.owner_id == scope_user_id)
        risk_q = risk_q.filter(RiskAssessment.owner_id == scope_user_id)
        obs_q = obs_q.filter(WeatherObservation.owner_id == scope_user_id)

    total_scans = diag_q.count()
    healthy_scans = diag_q.filter(DiagnosisHistory.disease_key == "healthy_leaf").count()
    disease_scans = total_scans - healthy_scans
    total_fields = field_q.count()
    total_pests = pest_q.count()
    total_observations = obs_q.count()

    area_val = field_q.with_entities(func.coalesce(func.sum(Field.area_acres), 0.0)).scalar() or 0.0
    high_risk_count = risk_q.filter(RiskAssessment.risk_level.in_(["High Risk", "Critical Risk"])).count()

    # Formula-based estimates grounded ONLY in recorded user/platform scans & monitored acreage
    est_loss_prevented_inr = round((disease_scans * 1400) + (healthy_scans * 250), 0)
    est_pesticide_saved_inr = round(healthy_scans * 550 + total_pests * 400, 0)
    est_unnecessary_sprays_avoided = healthy_scans

    # Crop distribution from recorded scans
    by_crop_rows = (
        diag_q.with_entities(DiagnosisHistory.crop_type, func.count(DiagnosisHistory.id))
        .group_by(DiagnosisHistory.crop_type)
        .all()
    )
    scans_by_crop = [{"crop": c, "count": cnt} for c, cnt in by_crop_rows]

    return {
        "scope": "farmer" if scope_user_id else "platform",
        "recorded_metrics": {
            "total_fields": total_fields,
            "monitored_acres": round(float(area_val), 2),
            "total_scans": total_scans,
            "healthy_observations": healthy_scans,
            "disease_detections": disease_scans,
            "pest_detections": total_pests,
            "high_risk_assessments": high_risk_count,
            "environmental_observations": total_observations,
            "scans_by_crop": scans_by_crop,
        },
        "estimated_impact": {
            "is_estimate": True,
            "estimated_crop_loss_prevented_inr": est_loss_prevented_inr,
            "estimated_pesticide_cost_saved_inr": est_pesticide_saved_inr,
            "estimated_unnecessary_sprays_avoided": est_unnecessary_sprays_avoided,
            "assumptions": [
                "Early detection before outbreak spread is conservatively modeled at ₹1,400 saved per timely intervened crop issue.",
                "Confirming healthy foliage avoids blanket prophylactic sprays (~₹550/acre average spray cost).",
                "All figures scale directly from your actual recorded CropGuard AI scans; zero scans yield ₹0 estimates.",
            ],
        },
        "illustrative_pilot_targets": {
            "is_target_benchmark": True,
            "crop_loss_savings_target_pct": 30,
            "farmer_income_growth_target_pct": 25,
            "pesticide_expenditure_reduction_target_pct": 45,
            "note": "Illustrative Smart India Hackathon target goals (Team Neural Nexus, PS 26131) — not verified platform-wide field trial outcomes.",
        },
    }
