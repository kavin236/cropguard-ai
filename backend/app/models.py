from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import relationship
from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(120), nullable=False)
    email = Column(String(160), unique=True, index=True, nullable=False)
    phone = Column(String(30), nullable=True)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(20), default="farmer", nullable=False)  # farmer | admin
    is_active = Column(Boolean, default=True, nullable=False)
    preferred_language = Column(String(5), default="en", nullable=False)  # en|ta|ml|te|hi
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    profile = relationship("FarmerProfile", back_populates="user", uselist=False, cascade="all, delete-orphan")
    farms = relationship("Farm", back_populates="owner", cascade="all, delete-orphan")


class FarmerProfile(Base):
    __tablename__ = "farmer_profiles"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    state = Column(String(80), default="Tamil Nadu", nullable=False)
    district = Column(String(80), default="Coimbatore", nullable=False)
    village = Column(String(100), default="", nullable=False)
    primary_crops = Column(JSON, default=list, nullable=False)
    experience_years = Column(Integer, default=1, nullable=False)
    land_unit = Column(String(20), default="acres", nullable=False)
    notification_email_enabled = Column(Boolean, default=True, nullable=False)
    notification_inapp_enabled = Column(Boolean, default=True, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    user = relationship("User", back_populates="profile")


class PasswordResetToken(Base):
    __tablename__ = "password_reset_tokens"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    token_hash = Column(String(128), index=True, nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    used = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class Farm(Base):
    __tablename__ = "farms"

    id = Column(Integer, primary_key=True, index=True)
    owner_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    name = Column(String(120), nullable=False)
    location_name = Column(String(150), nullable=False)
    state = Column(String(80), default="", nullable=False)
    district = Column(String(80), default="", nullable=False)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    total_area_acres = Column(Float, default=1.0, nullable=False)
    soil_type = Column(String(60), default="Loamy", nullable=False)
    notes = Column(Text, default="", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    owner = relationship("User", back_populates="farms")
    fields = relationship("Field", back_populates="farm", cascade="all, delete-orphan")


class Field(Base):
    __tablename__ = "fields"

    id = Column(Integer, primary_key=True, index=True)
    farm_id = Column(Integer, ForeignKey("farms.id", ondelete="CASCADE"), index=True, nullable=False)
    owner_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    name = Column(String(120), nullable=False)
    crop_type = Column(String(60), nullable=False)
    cultivation_date = Column(String(30), nullable=False)
    growth_stage = Column(String(60), default="Vegetative", nullable=False)
    area_acres = Column(Float, default=1.0, nullable=False)
    soil_condition = Column(String(60), default="Moist", nullable=False)
    current_observations = Column(Text, default="", nullable=False)
    iot_device_id = Column(String(80), nullable=True)
    iot_api_key_hash = Column(String(128), nullable=True)
    last_iot_sync_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    farm = relationship("Farm", back_populates="fields")
    crop_records = relationship("CropRecord", back_populates="field", cascade="all, delete-orphan")


class CropRecord(Base):
    __tablename__ = "crop_records"

    id = Column(Integer, primary_key=True, index=True)
    field_id = Column(Integer, ForeignKey("fields.id", ondelete="CASCADE"), index=True, nullable=False)
    owner_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    crop_type = Column(String(60), nullable=False)
    variety = Column(String(80), default="", nullable=False)
    planting_date = Column(String(30), nullable=False)
    growth_stage = Column(String(60), default="Vegetative", nullable=False)
    status = Column(String(40), default="Active", nullable=False)
    notes = Column(Text, default="", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    field = relationship("Field", back_populates="crop_records")


class DiagnosisHistory(Base):
    __tablename__ = "diagnosis_history"

    id = Column(Integer, primary_key=True, index=True)
    owner_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    field_id = Column(Integer, ForeignKey("fields.id", ondelete="SET NULL"), index=True, nullable=True)
    crop_type = Column(String(60), nullable=False)
    inference_mode = Column(String(30), default="demo_mode", nullable=False)  # trained_model | demo_mode
    is_demo_output = Column(Boolean, default=True, nullable=False)
    predicted_label = Column(String(140), nullable=False)
    disease_key = Column(String(80), nullable=False)
    disease_category = Column(String(60), nullable=False)  # Fungal | Bacterial | Viral | Nutrient | Healthy | Uncertain
    confidence_score = Column(Float, nullable=False)
    certainty_status = Column(String(30), nullable=False)  # confirmed | uncertain | poor_image
    severity_level = Column(String(30), nullable=False)  # None | Low | Moderate | High | Critical
    symptoms_selected = Column(JSON, default=list, nullable=False)
    symptoms_detected = Column(JSON, default=list, nullable=False)
    field_conditions = Column(JSON, default=dict, nullable=False)
    contributing_conditions = Column(JSON, default=list, nullable=False)
    recommendations = Column(JSON, default=list, nullable=False)
    prevention_guidance = Column(JSON, default=list, nullable=False)
    monitoring_suggestions = Column(JSON, default=list, nullable=False)
    expert_review_requested = Column(Boolean, default=False, nullable=False)
    expert_review_status = Column(String(30), default="none", nullable=False)  # none | pending | reviewed
    expert_notes = Column(Text, default="", nullable=False)
    reviewed_by = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    images = relationship("UploadedImage", back_populates="diagnosis", cascade="all, delete-orphan")


class UploadedImage(Base):
    __tablename__ = "uploaded_images"

    id = Column(Integer, primary_key=True, index=True)
    owner_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    diagnosis_id = Column(Integer, ForeignKey("diagnosis_history.id", ondelete="CASCADE"), nullable=True)
    pest_detection_id = Column(Integer, ForeignKey("pest_detections.id", ondelete="CASCADE"), nullable=True)
    file_path = Column(String(255), nullable=False)
    original_filename = Column(String(180), nullable=False)
    mime_type = Column(String(60), nullable=False)
    file_size_bytes = Column(Integer, nullable=False)
    width = Column(Integer, nullable=False)
    height = Column(Integer, nullable=False)
    quality_score = Column(Float, nullable=False)
    quality_status = Column(String(20), nullable=False)  # good | fair | poor
    quality_issues = Column(JSON, default=list, nullable=False)
    visual_metrics = Column(JSON, default=dict, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    diagnosis = relationship("DiagnosisHistory", back_populates="images")


class PestDetection(Base):
    __tablename__ = "pest_detections"

    id = Column(Integer, primary_key=True, index=True)
    owner_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    field_id = Column(Integer, ForeignKey("fields.id", ondelete="SET NULL"), nullable=True)
    crop_type = Column(String(60), nullable=False)
    inference_mode = Column(String(30), default="demo_mode", nullable=False)
    is_demo_output = Column(Boolean, default=True, nullable=False)
    pest_key = Column(String(80), nullable=False)
    pest_name = Column(String(120), nullable=False)
    confidence_score = Column(Float, nullable=False)
    certainty_status = Column(String(30), nullable=False)
    affected_crops = Column(JSON, default=list, nullable=False)
    visible_symptoms = Column(JSON, default=list, nullable=False)
    potential_damage = Column(Text, default="", nullable=False)
    prevention_methods = Column(JSON, default=list, nullable=False)
    ipm_recommendations = Column(JSON, default=list, nullable=False)
    image_path = Column(String(255), nullable=False)
    notes = Column(Text, default="", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class WeatherObservation(Base):
    __tablename__ = "weather_observations"

    id = Column(Integer, primary_key=True, index=True)
    field_id = Column(Integer, ForeignKey("fields.id", ondelete="CASCADE"), index=True, nullable=True)
    owner_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    source = Column(String(30), default="manual", nullable=False)  # open_meteo_api | manual | esp32_iot
    temperature_c = Column(Float, nullable=False)
    humidity_pct = Column(Float, nullable=False)
    rainfall_mm = Column(Float, default=0.0, nullable=False)
    wind_kmh = Column(Float, default=0.0, nullable=False)
    soil_moisture_pct = Column(Float, nullable=True)
    pm25_ugm3 = Column(Float, nullable=True)
    smoke_observed = Column(Boolean, default=False, nullable=False)
    notes = Column(Text, default="", nullable=False)
    observed_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class RiskAssessment(Base):
    __tablename__ = "risk_assessments"

    id = Column(Integer, primary_key=True, index=True)
    field_id = Column(Integer, ForeignKey("fields.id", ondelete="CASCADE"), index=True, nullable=False)
    owner_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    risk_level = Column(String(30), nullable=False)  # Normal | Low Risk | Moderate Risk | High Risk | Critical Risk
    risk_score = Column(Float, nullable=False)
    is_estimated_risk = Column(Boolean, default=True, nullable=False)
    contributing_factors = Column(JSON, default=list, nullable=False)
    explanation = Column(Text, nullable=False)
    preventive_actions = Column(JSON, default=list, nullable=False)
    reinspection_days = Column(Integer, default=5, nullable=False)
    suggested_reinspection_date = Column(String(30), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    category = Column(String(30), default="advisory", nullable=False)
    title_key = Column(String(100), default="", nullable=False)
    message_key = Column(String(100), default="", nullable=False)
    title_text = Column(String(200), nullable=False)
    message_text = Column(Text, nullable=False)
    params = Column(JSON, default=dict, nullable=False)
    link_path = Column(String(120), default="/dashboard", nullable=False)
    is_read = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class InspectionReminder(Base):
    __tablename__ = "inspection_reminders"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    field_id = Column(Integer, ForeignKey("fields.id", ondelete="SET NULL"), nullable=True)
    title = Column(String(160), nullable=False)
    scheduled_for = Column(String(30), nullable=False)
    notes = Column(Text, default="", nullable=False)
    is_completed = Column(Boolean, default=False, nullable=False)
    notified = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class ChatHistory(Base):
    __tablename__ = "chat_history"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    session_id = Column(String(64), default="default", index=True, nullable=False)
    role = Column(String(20), nullable=False)  # user | assistant
    language = Column(String(5), default="en", nullable=False)
    message = Column(Text, nullable=False)
    context_diagnosis_id = Column(Integer, ForeignKey("diagnosis_history.id", ondelete="SET NULL"), nullable=True)
    context_field_id = Column(Integer, ForeignKey("fields.id", ondelete="SET NULL"), nullable=True)
    provider = Column(String(30), default="local_knowledge", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class Report(Base):
    __tablename__ = "reports"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    diagnosis_id = Column(Integer, ForeignKey("diagnosis_history.id", ondelete="CASCADE"), nullable=False)
    language = Column(String(5), default="en", nullable=False)
    file_path = Column(String(255), nullable=False)
    generated_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class CropCatalogItem(Base):
    __tablename__ = "crop_catalog_items"

    id = Column(Integer, primary_key=True, index=True)
    crop_key = Column(String(60), unique=True, index=True, nullable=False)
    names = Column(JSON, nullable=False)  # {"en": "...", "ta": "...", ...}
    season = Column(String(80), default="Kharif / Rabi", nullable=False)
    ideal_temp_min = Column(Float, default=18.0, nullable=False)
    ideal_temp_max = Column(Float, default=32.0, nullable=False)
    ideal_humidity_max = Column(Float, default=80.0, nullable=False)
    care_summary = Column(JSON, default=dict, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)


class DiseaseCatalogItem(Base):
    __tablename__ = "disease_catalog_items"

    id = Column(Integer, primary_key=True, index=True)
    disease_key = Column(String(80), unique=True, index=True, nullable=False)
    crop_key = Column(String(60), nullable=False)
    category = Column(String(40), nullable=False)
    names = Column(JSON, nullable=False)
    descriptions = Column(JSON, nullable=False)
    symptoms = Column(JSON, nullable=False)
    next_steps = Column(JSON, nullable=False)
    prevention = Column(JSON, nullable=False)
    source_reference = Column(String(200), default="ICAR / PlantVillage Taxonomy", nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)


class PestCatalogItem(Base):
    __tablename__ = "pest_catalog_items"

    id = Column(Integer, primary_key=True, index=True)
    pest_key = Column(String(80), unique=True, index=True, nullable=False)
    names = Column(JSON, nullable=False)
    affected_crops = Column(JSON, default=list, nullable=False)
    symptoms = Column(JSON, nullable=False)
    damage_summary = Column(JSON, nullable=False)
    prevention = Column(JSON, nullable=False)
    ipm_steps = Column(JSON, nullable=False)
    source_reference = Column(String(200), default="NIPHM / ICAR IPM Guidelines", nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)


class KnowledgeArticle(Base):
    __tablename__ = "knowledge_articles"

    id = Column(Integer, primary_key=True, index=True)
    slug = Column(String(100), unique=True, index=True, nullable=False)
    category = Column(String(50), nullable=False)  # crop_care | soil_health | seasonal | prevention | best_practices | faq
    titles = Column(JSON, nullable=False)
    summaries = Column(JSON, nullable=False)
    contents = Column(JSON, nullable=False)
    source_citation = Column(String(200), default="ICAR / TNAU Agritech Portal", nullable=False)
    is_published = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class TranslationOverride(Base):
    __tablename__ = "translation_overrides"

    id = Column(Integer, primary_key=True, index=True)
    translation_key = Column(String(150), unique=True, index=True, nullable=False)
    en = Column(Text, default="", nullable=False)
    ta = Column(Text, default="", nullable=False)
    ml = Column(Text, default="", nullable=False)
    te = Column(Text, default="", nullable=False)
    hi = Column(Text, default="", nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class CommunityPost(Base):
    __tablename__ = "community_posts"

    id = Column(Integer, primary_key=True, index=True)
    author_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    author_display_name = Column(String(100), nullable=False)
    region = Column(String(100), default="India", nullable=False)
    crop_type = Column(String(60), default="general", nullable=False)
    title = Column(String(180), nullable=False)
    content = Column(Text, nullable=False)
    image_path = Column(String(255), nullable=True)
    is_flagged = Column(Boolean, default=False, nullable=False)
    is_approved = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    comments = relationship("CommunityComment", back_populates="post", cascade="all, delete-orphan")


class CommunityComment(Base):
    __tablename__ = "community_comments"

    id = Column(Integer, primary_key=True, index=True)
    post_id = Column(Integer, ForeignKey("community_posts.id", ondelete="CASCADE"), index=True, nullable=False)
    author_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    author_display_name = Column(String(100), nullable=False)
    content = Column(Text, nullable=False)
    is_flagged = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    post = relationship("CommunityPost", back_populates="comments")


class InferenceLog(Base):
    __tablename__ = "inference_logs"

    id = Column(Integer, primary_key=True, index=True)
    task_type = Column(String(20), nullable=False)  # disease | pest
    inference_mode = Column(String(30), nullable=False)
    predicted_label = Column(String(140), nullable=False)
    confidence_score = Column(Float, nullable=False)
    latency_ms = Column(Float, nullable=False)
    success = Column(Boolean, default=True, nullable=False)
    error_message = Column(Text, default="", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class ContactMessage(Base):
    __tablename__ = "contact_messages"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    email = Column(String(160), nullable=False)
    subject = Column(String(180), nullable=False)
    message = Column(Text, nullable=False)
    language = Column(String(5), default="en", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
