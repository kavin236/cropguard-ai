from datetime import datetime, timezone
from fastapi import APIRouter, Depends, Header, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Field, WeatherObservation
from app.schemas import IoTReadingPayload
from app.security import hash_token

router = APIRouter(prefix="/iot", tags=["ESP32 IoT Integration"])


@router.post("/readings")
def ingest_iot_reading(
    payload: IoTReadingPayload,
    x_device_key: str = Header(..., alias="X-Device-Key"),
    db: Session = Depends(get_db),
):
    """Receive real telemetry from an authorized ESP32 field node."""
    field = db.query(Field).filter(Field.id == payload.field_id).first()
    if not field or not field.iot_api_key_hash:
        raise HTTPException(status_code=401, detail="Field IoT device not configured.")

    if hash_token(x_device_key) != field.iot_api_key_hash:
        raise HTTPException(status_code=403, detail="Invalid ESP32 device API key.")

    obs = WeatherObservation(
        field_id=field.id,
        owner_id=field.owner_id,
        source="esp32_iot",
        temperature_c=payload.temperature_c,
        humidity_pct=payload.humidity_pct,
        rainfall_mm=payload.rainfall_mm,
        soil_moisture_pct=payload.soil_moisture_pct,
        pm25_ugm3=payload.pm25_ugm3,
        smoke_observed=payload.smoke_observed,
        notes=f"ESP32 Telemetry ({field.iot_device_id})",
    )
    field.last_iot_sync_at = datetime.now(timezone.utc)
    db.add(obs)
    db.commit()
    db.refresh(obs)

    return {"status": "ingested", "observation_id": obs.id, "field_id": field.id}
