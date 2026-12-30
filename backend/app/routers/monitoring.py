from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Farm, Field, InspectionReminder, User, WeatherObservation
from app.schemas import OfflineSyncBundle, ReminderCreateRequest, WeatherObservationCreate
from app.security import get_current_user
from app.services.weather_service import fetch_live_weather

router = APIRouter(prefix="/monitoring", tags=["Smart Field Monitoring"])


def _serialize_obs(o: WeatherObservation) -> dict:
    return {
        "id": o.id,
        "field_id": o.field_id,
        "source": o.source,
        "temperature_c": o.temperature_c,
        "humidity_pct": o.humidity_pct,
        "rainfall_mm": o.rainfall_mm,
        "wind_kmh": o.wind_kmh,
        "soil_moisture_pct": o.soil_moisture_pct,
        "pm25_ugm3": o.pm25_ugm3,
        "smoke_observed": o.smoke_observed,
        "notes": o.notes,
        "observed_at": o.observed_at.isoformat() if o.observed_at else None,
    }


@router.get("/weather")
async def get_weather(
    location: str = Query(default="Coimbatore"),
    field_id: Optional[int] = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    lat = None
    lon = None
    loc = location
    if field_id is not None:
        fld = db.query(Field).filter(Field.id == field_id, Field.owner_id == current_user.id).first()
        if fld:
            frm = db.query(Farm).filter(Farm.id == fld.farm_id).first()
            if frm:
                lat = frm.latitude
                lon = frm.longitude
                loc = frm.location_name or loc
    return await fetch_live_weather(latitude=lat, longitude=lon, location_name=loc)


@router.get("/observations")
def list_observations(
    field_id: Optional[int] = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(WeatherObservation).filter(WeatherObservation.owner_id == current_user.id)
    if field_id is not None:
        q = q.filter(WeatherObservation.field_id == field_id)
    rows = q.order_by(WeatherObservation.observed_at.desc()).limit(60).all()
    return [_serialize_obs(r) for r in rows]


@router.post("/observations", status_code=status.HTTP_201_CREATED)
def add_manual_observation(
    payload: WeatherObservationCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.field_id is not None:
        fld = db.query(Field).filter(Field.id == payload.field_id, Field.owner_id == current_user.id).first()
        if not fld:
            raise HTTPException(status_code=404, detail="Field not found.")

    obs = WeatherObservation(
        field_id=payload.field_id,
        owner_id=current_user.id,
        source="manual",
        temperature_c=payload.temperature_c,
        humidity_pct=payload.humidity_pct,
        rainfall_mm=payload.rainfall_mm,
        wind_kmh=payload.wind_kmh,
        soil_moisture_pct=payload.soil_moisture_pct,
        pm25_ugm3=payload.pm25_ugm3,
        smoke_observed=payload.smoke_observed,
        notes=payload.notes.strip(),
    )
    db.add(obs)
    db.commit()
    db.refresh(obs)
    return _serialize_obs(obs)


@router.post("/offline-sync")
def sync_offline_bundle(
    bundle: OfflineSyncBundle,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Synchronize queued offline observations and inspection reminders once connectivity returns."""
    synced_obs = 0
    synced_rem = 0
    for item in bundle.observations:
        if item.field_id is not None:
            fld = db.query(Field).filter(Field.id == item.field_id, Field.owner_id == current_user.id).first()
            if not fld:
                continue
        db.add(
            WeatherObservation(
                field_id=item.field_id,
                owner_id=current_user.id,
                source="manual",
                temperature_c=item.temperature_c,
                humidity_pct=item.humidity_pct,
                rainfall_mm=item.rainfall_mm,
                wind_kmh=item.wind_kmh,
                soil_moisture_pct=item.soil_moisture_pct,
                pm25_ugm3=item.pm25_ugm3,
                smoke_observed=item.smoke_observed,
                notes=f"[Offline Synced] {item.notes}".strip(),
            )
        )
        synced_obs += 1

    for rem in bundle.reminders:
        db.add(
            InspectionReminder(
                user_id=current_user.id,
                field_id=rem.field_id,
                title=rem.title.strip(),
                scheduled_for=rem.scheduled_for.strip(),
                notes=rem.notes.strip(),
            )
        )
        synced_rem += 1

    db.commit()
    return {"status": "synced", "observations_synced": synced_obs, "reminders_synced": synced_rem}
