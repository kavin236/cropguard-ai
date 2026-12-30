from datetime import datetime
from typing import Any, Optional
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.data.translations import SUPPORTED_LANGUAGES


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    phone: str = Field(default="", max_length=30)
    password: str = Field(..., min_length=8, max_length=128)
    preferred_language: str = Field(default="en")
    state: str = Field(default="Tamil Nadu", max_length=80)
    district: str = Field(default="Coimbatore", max_length=80)
    village: str = Field(default="", max_length=100)

    @field_validator("preferred_language")
    @classmethod
    def check_lang(cls, v: str) -> str:
        return v if v in SUPPORTED_LANGUAGES else "en"


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1)


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str = Field(..., min_length=10)
    new_password: str = Field(..., min_length=8, max_length=128)


class ProfileUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(None, min_length=2, max_length=120)
    phone: Optional[str] = Field(None, max_length=30)
    preferred_language: Optional[str] = None
    state: Optional[str] = Field(None, max_length=80)
    district: Optional[str] = Field(None, max_length=80)
    village: Optional[str] = Field(None, max_length=100)
    primary_crops: Optional[list[str]] = None
    experience_years: Optional[int] = Field(None, ge=0, le=90)
    land_unit: Optional[str] = Field(None, pattern="^(acres|hectares)$")
    notification_email_enabled: Optional[bool] = None
    notification_inapp_enabled: Optional[bool] = None


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str = Field(..., min_length=8, max_length=128)


class FarmCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    location_name: str = Field(..., min_length=2, max_length=150)
    state: str = Field(default="", max_length=80)
    district: str = Field(default="", max_length=80)
    latitude: Optional[float] = Field(None, ge=-90, le=90)
    longitude: Optional[float] = Field(None, ge=-180, le=180)
    total_area_acres: float = Field(default=1.0, gt=0, le=10000)
    soil_type: str = Field(default="Loamy", max_length=60)
    notes: str = Field(default="", max_length=1000)


class FieldCreateRequest(BaseModel):
    farm_id: int
    name: str = Field(..., min_length=2, max_length=120)
    crop_type: str = Field(..., min_length=2, max_length=60)
    cultivation_date: str = Field(..., min_length=4, max_length=30)
    growth_stage: str = Field(default="Vegetative", max_length=60)
    area_acres: float = Field(default=1.0, gt=0, le=10000)
    soil_condition: str = Field(default="Moist", max_length=60)
    current_observations: str = Field(default="", max_length=1000)


class FieldUpdateRequest(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=120)
    crop_type: Optional[str] = None
    cultivation_date: Optional[str] = None
    growth_stage: Optional[str] = None
    area_acres: Optional[float] = Field(None, gt=0, le=10000)
    soil_condition: Optional[str] = None
    current_observations: Optional[str] = None


class WeatherObservationCreate(BaseModel):
    field_id: Optional[int] = None
    temperature_c: float = Field(..., ge=-20, le=60)
    humidity_pct: float = Field(..., ge=0, le=100)
    rainfall_mm: float = Field(default=0.0, ge=0, le=1000)
    wind_kmh: float = Field(default=0.0, ge=0, le=250)
    soil_moisture_pct: Optional[float] = Field(None, ge=0, le=100)
    pm25_ugm3: Optional[float] = Field(None, ge=0, le=1000)
    smoke_observed: bool = False
    notes: str = Field(default="", max_length=500)


class IoTReadingPayload(BaseModel):
    field_id: int
    temperature_c: float = Field(..., ge=-20, le=65)
    humidity_pct: float = Field(..., ge=0, le=100)
    soil_moisture_pct: Optional[float] = Field(None, ge=0, le=100)
    rainfall_mm: float = Field(default=0.0, ge=0, le=1000)
    pm25_ugm3: Optional[float] = Field(None, ge=0, le=1000)
    smoke_observed: bool = False


class RiskEvaluateRequest(BaseModel):
    field_id: int
    temperature_c: Optional[float] = Field(None, ge=-20, le=60)
    humidity_pct: Optional[float] = Field(None, ge=0, le=100)
    rainfall_mm: Optional[float] = Field(None, ge=0, le=1000)
    pm25_ugm3: Optional[float] = Field(None, ge=0, le=1000)
    smoke_observed: bool = False
    observed_symptoms: list[str] = Field(default_factory=list)
    soil_condition: Optional[str] = None
    language: str = "en"


class AssistantChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)
    language: str = "en"
    session_id: str = Field(default="default", max_length=64)
    context_diagnosis_id: Optional[int] = None
    context_field_id: Optional[int] = None


class ReminderCreateRequest(BaseModel):
    field_id: Optional[int] = None
    title: str = Field(..., min_length=2, max_length=160)
    scheduled_for: str = Field(..., min_length=4, max_length=30)
    notes: str = Field(default="", max_length=500)


class CommunityPostCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=180)
    content: str = Field(..., min_length=5, max_length=3000)
    crop_type: str = Field(default="general", max_length=60)
    region: str = Field(default="India", max_length=100)


class CommunityCommentCreate(BaseModel):
    content: str = Field(..., min_length=2, max_length=1500)


class ExpertReviewDecision(BaseModel):
    expert_notes: str = Field(..., min_length=4, max_length=2000)


class TranslationOverrideUpsert(BaseModel):
    translation_key: str = Field(..., min_length=2, max_length=150)
    en: str = ""
    ta: str = ""
    ml: str = ""
    te: str = ""
    hi: str = ""


class AdminAdvisoryCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    message: str = Field(..., min_length=5, max_length=2000)
    target_user_id: Optional[int] = None


class ContactSubmitRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    subject: str = Field(..., min_length=3, max_length=180)
    message: str = Field(..., min_length=5, max_length=3000)
    language: str = "en"


class OfflineSyncBundle(BaseModel):
    observations: list[WeatherObservationCreate] = Field(default_factory=list)
    reminders: list[ReminderCreateRequest] = Field(default_factory=list)


class UserSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    email: str
    phone: Optional[str]
    role: str
    is_active: bool
    preferred_language: str
    created_at: datetime
