import secrets
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.data.translations import SUPPORTED_LANGUAGES
from app.models import FarmerProfile, PasswordResetToken, User
from app.rate_limit import limit_auth
from app.schemas import (
    ChangePasswordRequest,
    ForgotPasswordRequest,
    LoginRequest,
    ProfileUpdateRequest,
    RegisterRequest,
    ResetPasswordRequest,
)
from app.security import (
    create_access_token,
    get_current_user,
    hash_password,
    hash_token,
    verify_password,
)
from app.services.notification_service import send_optional_email

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _serialize_user(user: User) -> dict:
    p = user.profile
    return {
        "id": user.id,
        "full_name": user.full_name,
        "email": user.email,
        "phone": user.phone or "",
        "role": user.role,
        "is_active": user.is_active,
        "preferred_language": user.preferred_language,
        "created_at": user.created_at.isoformat() if user.created_at else None,
        "profile": {
            "state": p.state if p else "Tamil Nadu",
            "district": p.district if p else "Coimbatore",
            "village": p.village if p else "",
            "primary_crops": p.primary_crops if p else [],
            "experience_years": p.experience_years if p else 1,
            "land_unit": p.land_unit if p else "acres",
            "notification_email_enabled": p.notification_email_enabled if p else True,
            "notification_inapp_enabled": p.notification_inapp_enabled if p else True,
        },
    }


@router.post("/register", status_code=status.HTTP_201_CREATED, dependencies=[Depends(limit_auth)])
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    existing = db.query(User).filter(User.email == payload.email.lower()).first()
    if existing:
        raise HTTPException(status_code=400, detail="An account with this email already exists.")

    user = User(
        full_name=payload.full_name.strip(),
        email=payload.email.lower().strip(),
        phone=payload.phone.strip(),
        password_hash=hash_password(payload.password),
        role="farmer",  # Always farmer on public registration; admin cannot be self-assigned
        preferred_language=payload.preferred_language,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    profile = FarmerProfile(
        user_id=user.id,
        state=payload.state.strip() or "Tamil Nadu",
        district=payload.district.strip() or "Coimbatore",
        village=payload.village.strip(),
        primary_crops=[],
    )
    db.add(profile)
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id, user.role)
    return {"access_token": token, "token_type": "bearer", "user": _serialize_user(user)}


@router.post("/login", dependencies=[Depends(limit_auth)])
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.lower().strip()).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password.")
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="This account has been deactivated.")

    token = create_access_token(user.id, user.role)
    return {"access_token": token, "token_type": "bearer", "user": _serialize_user(user)}


@router.post("/logout")
def logout():
    # Stateless JWT logout acknowledgement; client clears token
    return {"status": "logged_out"}


@router.get("/me")
def get_me(current_user: User = Depends(get_current_user)):
    return _serialize_user(current_user)


@router.patch("/me")
def update_profile(
    payload: ProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.full_name is not None:
        current_user.full_name = payload.full_name.strip()
    if payload.phone is not None:
        current_user.phone = payload.phone.strip()
    if payload.preferred_language is not None and payload.preferred_language in SUPPORTED_LANGUAGES:
        current_user.preferred_language = payload.preferred_language

    profile = current_user.profile
    if not profile:
        profile = FarmerProfile(user_id=current_user.id)
        db.add(profile)

    if payload.state is not None:
        profile.state = payload.state.strip()
    if payload.district is not None:
        profile.district = payload.district.strip()
    if payload.village is not None:
        profile.village = payload.village.strip()
    if payload.primary_crops is not None:
        profile.primary_crops = payload.primary_crops
    if payload.experience_years is not None:
        profile.experience_years = payload.experience_years
    if payload.land_unit is not None:
        profile.land_unit = payload.land_unit
    if payload.notification_email_enabled is not None:
        profile.notification_email_enabled = payload.notification_email_enabled
    if payload.notification_inapp_enabled is not None:
        profile.notification_inapp_enabled = payload.notification_inapp_enabled

    db.commit()
    db.refresh(current_user)
    return _serialize_user(current_user)


@router.post("/change-password")
def change_password(
    payload: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect.")
    current_user.password_hash = hash_password(payload.new_password)
    db.commit()
    return {"status": "password_updated"}


@router.post("/forgot-password", dependencies=[Depends(limit_auth)])
def forgot_password(payload: ForgotPasswordRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.lower().strip()).first()
    dev_token = None
    if user:
        raw_token = secrets.token_urlsafe(32)
        reset_entry = PasswordResetToken(
            user_id=user.id,
            token_hash=hash_token(raw_token),
            expires_at=datetime.now(timezone.utc) + timedelta(minutes=settings.RESET_TOKEN_EXPIRE_MINUTES),
            used=False,
        )
        db.add(reset_entry)
        db.commit()

        reset_url = f"{settings.FRONTEND_ORIGIN}/reset-password?token={raw_token}"
        sent = send_optional_email(
            user.email,
            "CropGuard AI — Password Reset Request",
            f"Reset your password using this link (expires in {settings.RESET_TOKEN_EXPIRE_MINUTES} minutes): {reset_url}",
        )
        if not sent and settings.ENVIRONMENT == "development":
            dev_token = raw_token

    resp = {
        "status": "ok",
        "message": "If an account exists for that email, reset instructions have been processed.",
    }
    if dev_token:
        resp["dev_reset_token"] = dev_token
        resp["dev_note"] = "SMTP is not configured; development preview token returned locally."
    return resp


@router.post("/reset-password", dependencies=[Depends(limit_auth)])
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    token_hash = hash_token(payload.token)
    entry = (
        db.query(PasswordResetToken)
        .filter(PasswordResetToken.token_hash == token_hash, PasswordResetToken.used == False)
        .first()
    )
    if not entry:
        raise HTTPException(status_code=400, detail="Invalid or already used reset token.")

    exp = entry.expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if exp < datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Reset token has expired.")

    user = db.query(User).filter(User.id == entry.user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")

    user.password_hash = hash_password(payload.new_password)
    entry.used = True
    db.commit()
    return {"status": "password_reset_complete"}
