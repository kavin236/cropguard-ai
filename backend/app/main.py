import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy.orm import Session

from app.config import settings
from app.database import Base, SessionLocal, engine, get_db
from app.models import ContactMessage, CropCatalogItem, DiagnosisHistory, DiseaseCatalogItem, Field, PestDetection, User
from app.routers import admin, assistant, auth, community, diagnosis, farms, impact, iot, knowledge, monitoring, notifications, pests, risk
from app.schemas import ContactSubmitRequest
from app.security import verify_media_signature
from app.seed import seed_initial_data


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_initial_data(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title="CropGuard AI API",
    description="Intelligent Agriculture Platform by Team Neural Nexus (SIH Problem Statement 26131)",
    version="1.0.0",
    lifespan=lifespan,
)

origins = [
    settings.FRONTEND_ORIGIN,
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]
railway_domain = os.getenv("RAILWAY_PUBLIC_DOMAIN", "").strip()
if railway_domain:
    origins.append(f"https://{railway_domain}")
render_external = os.getenv("RENDER_EXTERNAL_URL", "").strip()
if render_external:
    origins.append(render_external)

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(set(origins)),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

prefix = settings.API_V1_PREFIX
app.include_router(auth.router, prefix=prefix)
app.include_router(farms.router, prefix=prefix)
app.include_router(diagnosis.router, prefix=prefix)
app.include_router(pests.router, prefix=prefix)
app.include_router(monitoring.router, prefix=prefix)
app.include_router(risk.router, prefix=prefix)
app.include_router(assistant.router, prefix=prefix)
app.include_router(knowledge.router, prefix=prefix)
app.include_router(community.router, prefix=prefix)
app.include_router(notifications.router, prefix=prefix)
app.include_router(impact.router, prefix=prefix)
app.include_router(admin.router, prefix=prefix)
app.include_router(iot.router, prefix=prefix)


@app.get(f"{prefix}/health")
def health_check():
    return {
        "status": "healthy",
        "service": "CropGuard AI Backend",
        "database_dialect": engine.dialect.name,
    }


@app.get(f"{prefix}/public/stats")
def public_platform_stats(db: Session = Depends(get_db)):
    """Real database metrics clearly distinguished from illustrative pilot targets."""
    return {
        "real_database_counts": {
            "registered_accounts": db.query(User).count(),
            "registered_fields": db.query(Field).count(),
            "crop_scans_completed": db.query(DiagnosisHistory).count(),
            "pest_scans_completed": db.query(PestDetection).count(),
            "supported_crops": db.query(CropCatalogItem).filter(CropCatalogItem.is_active == True).count(),
            "disease_profiles": db.query(DiseaseCatalogItem).filter(DiseaseCatalogItem.is_active == True).count(),
            "supported_languages": 5,
        },
        "sample_pilot_targets": {
            "is_illustrative": True,
            "crop_loss_savings_target_pct": 30,
            "income_growth_target_pct": 25,
            "pesticide_reduction_target_pct": 45,
        },
    }


@app.post(f"{prefix}/contact")
def submit_contact(payload: ContactSubmitRequest, db: Session = Depends(get_db)):
    msg = ContactMessage(
        name=payload.name.strip(),
        email=payload.email.lower().strip(),
        subject=payload.subject.strip(),
        message=payload.message.strip(),
        language=payload.language,
    )
    db.add(msg)
    db.commit()
    return {"status": "received", "id": msg.id}


@app.get(f"{prefix}/media/{{file_path:path}}")
def serve_signed_media(file_path: str, sig: str = Query(...)):
    """Serve uploaded leaf/pest images using HMAC-signed URLs while blocking path traversal."""
    if not verify_media_signature(file_path, sig):
        raise HTTPException(status_code=403, detail="Invalid media signature.")
    target = (settings.UPLOAD_DIR / file_path).resolve()
    upload_root = settings.UPLOAD_DIR.resolve()
    if not str(target).startswith(str(upload_root)) or not target.is_file():
        raise HTTPException(status_code=404, detail="Media file not found.")
    return FileResponse(str(target))


def _resolve_static_dist() -> Path | None:
    candidates = [
        Path(__file__).resolve().parent.parent / "static_dist",
        Path(__file__).resolve().parent.parent.parent / "frontend" / "dist",
    ]
    for p in candidates:
        if (p / "index.html").is_file():
            return p
    return None


_STATIC_DIST = _resolve_static_dist()
if _STATIC_DIST is not None:
    for folder in ("assets", "images", "samples"):
        sub = _STATIC_DIST / folder
        if sub.is_dir():
            app.mount(f"/{folder}", StaticFiles(directory=str(sub)), name=f"static-{folder}")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API endpoint not found.")
        candidate = (_STATIC_DIST / full_path).resolve()
        if full_path and str(candidate).startswith(str(_STATIC_DIST.resolve())) and candidate.is_file():
            return FileResponse(str(candidate))
        return FileResponse(str(_STATIC_DIST / "index.html"))
