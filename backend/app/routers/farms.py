from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import CropRecord, Farm, Field, User
from app.schemas import FarmCreateRequest, FieldCreateRequest, FieldUpdateRequest
from app.security import generate_api_key, get_current_user

router = APIRouter(prefix="/farms", tags=["Farms & Fields"])


def _serialize_field(f: Field) -> dict:
    return {
        "id": f.id,
        "farm_id": f.farm_id,
        "name": f.name,
        "crop_type": f.crop_type,
        "cultivation_date": f.cultivation_date,
        "growth_stage": f.growth_stage,
        "area_acres": f.area_acres,
        "soil_condition": f.soil_condition,
        "current_observations": f.current_observations,
        "iot_configured": bool(f.iot_api_key_hash),
        "iot_device_id": f.iot_device_id,
        "last_iot_sync_at": f.last_iot_sync_at.isoformat() if f.last_iot_sync_at else None,
        "created_at": f.created_at.isoformat() if f.created_at else None,
    }


def _serialize_farm(farm: Farm) -> dict:
    return {
        "id": farm.id,
        "name": farm.name,
        "location_name": farm.location_name,
        "state": farm.state,
        "district": farm.district,
        "latitude": farm.latitude,
        "longitude": farm.longitude,
        "total_area_acres": farm.total_area_acres,
        "soil_type": farm.soil_type,
        "notes": farm.notes,
        "created_at": farm.created_at.isoformat() if farm.created_at else None,
        "fields": [_serialize_field(f) for f in farm.fields],
    }


@router.get("")
def list_farms(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    farms = db.query(Farm).filter(Farm.owner_id == current_user.id).order_by(Farm.created_at.desc()).all()
    return [_serialize_farm(f) for f in farms]


@router.post("", status_code=status.HTTP_201_CREATED)
def create_farm(
    payload: FarmCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    farm = Farm(
        owner_id=current_user.id,
        name=payload.name.strip(),
        location_name=payload.location_name.strip(),
        state=payload.state.strip(),
        district=payload.district.strip(),
        latitude=payload.latitude,
        longitude=payload.longitude,
        total_area_acres=payload.total_area_acres,
        soil_type=payload.soil_type.strip(),
        notes=payload.notes.strip(),
    )
    db.add(farm)
    db.commit()
    db.refresh(farm)
    return _serialize_farm(farm)


@router.delete("/{farm_id}")
def delete_farm(
    farm_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    farm = db.query(Farm).filter(Farm.id == farm_id, Farm.owner_id == current_user.id).first()
    if not farm:
        raise HTTPException(status_code=404, detail="Farm not found.")
    db.delete(farm)
    db.commit()
    return {"status": "deleted", "farm_id": farm_id}


@router.get("/fields")
def list_fields(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    fields = db.query(Field).filter(Field.owner_id == current_user.id).order_by(Field.created_at.desc()).all()
    return [_serialize_field(f) for f in fields]


@router.post("/fields", status_code=status.HTTP_201_CREATED)
def create_field(
    payload: FieldCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    farm = db.query(Farm).filter(Farm.id == payload.farm_id, Farm.owner_id == current_user.id).first()
    if not farm:
        raise HTTPException(status_code=404, detail="Parent farm not found or access denied.")

    field = Field(
        farm_id=farm.id,
        owner_id=current_user.id,
        name=payload.name.strip(),
        crop_type=payload.crop_type.strip().lower(),
        cultivation_date=payload.cultivation_date.strip(),
        growth_stage=payload.growth_stage.strip(),
        area_acres=payload.area_acres,
        soil_condition=payload.soil_condition.strip(),
        current_observations=payload.current_observations.strip(),
    )
    db.add(field)
    db.commit()
    db.refresh(field)

    db.add(
        CropRecord(
            field_id=field.id,
            owner_id=current_user.id,
            crop_type=field.crop_type,
            planting_date=field.cultivation_date,
            growth_stage=field.growth_stage,
            status="Active",
        )
    )
    db.commit()
    return _serialize_field(field)


@router.patch("/fields/{field_id}")
def update_field(
    field_id: int,
    payload: FieldUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    field = db.query(Field).filter(Field.id == field_id, Field.owner_id == current_user.id).first()
    if not field:
        raise HTTPException(status_code=404, detail="Field not found.")

    for attr in ("name", "crop_type", "cultivation_date", "growth_stage", "area_acres", "soil_condition", "current_observations"):
        val = getattr(payload, attr)
        if val is not None:
            setattr(field, attr, val.strip() if isinstance(val, str) else val)

    db.commit()
    db.refresh(field)
    return _serialize_field(field)


@router.delete("/fields/{field_id}")
def delete_field(
    field_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    field = db.query(Field).filter(Field.id == field_id, Field.owner_id == current_user.id).first()
    if not field:
        raise HTTPException(status_code=404, detail="Field not found.")
    db.delete(field)
    db.commit()
    return {"status": "deleted", "field_id": field_id}


@router.post("/fields/{field_id}/iot-key")
def provision_iot_key(
    field_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Generate an ESP32 device API key for optional live sensor ingestion."""
    field = db.query(Field).filter(Field.id == field_id, Field.owner_id == current_user.id).first()
    if not field:
        raise HTTPException(status_code=404, detail="Field not found.")
    raw_key, key_hash = generate_api_key()
    field.iot_device_id = f"esp32-field-{field.id}"
    field.iot_api_key_hash = key_hash
    db.commit()
    return {
        "field_id": field.id,
        "iot_device_id": field.iot_device_id,
        "device_api_key": raw_key,
        "note": "Store this key securely in your ESP32 firmware. It will not be shown again.",
    }
