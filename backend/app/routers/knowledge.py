from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.data.agricultural_catalog import SYMPTOM_OPTIONS
from app.database import get_db
from app.models import CropCatalogItem, DiseaseCatalogItem, KnowledgeArticle, PestCatalogItem, TranslationOverride

router = APIRouter(prefix="/knowledge", tags=["Agricultural Knowledge Centre"])


@router.get("/catalog")
def get_catalogs(
    language: str = Query(default="en"),
    db: Session = Depends(get_db),
):
    lang = language if language in ("en", "ta", "ml", "te", "hi") else "en"
    crops = db.query(CropCatalogItem).filter(CropCatalogItem.is_active == True).all()
    diseases = db.query(DiseaseCatalogItem).filter(DiseaseCatalogItem.is_active == True).all()
    pests = db.query(PestCatalogItem).filter(PestCatalogItem.is_active == True).all()

    return {
        "crops": [
            {
                "crop_key": c.crop_key,
                "name": c.names.get(lang, c.names.get("en", c.crop_key)),
                "names": c.names,
                "season": c.season,
                "ideal_temp_min": c.ideal_temp_min,
                "ideal_temp_max": c.ideal_temp_max,
                "ideal_humidity_max": c.ideal_humidity_max,
            }
            for c in crops
        ],
        "symptoms": [
            {
                "key": s["key"],
                "label": s["names"].get(lang, s["names"]["en"]),
            }
            for s in SYMPTOM_OPTIONS
        ],
        "diseases": [
            {
                "disease_key": d.disease_key,
                "crop_key": d.crop_key,
                "category": d.category,
                "name": d.names.get(lang, d.names.get("en", d.disease_key)),
                "description": d.descriptions.get(lang, d.descriptions.get("en", "")),
                "symptoms": d.symptoms.get(lang, d.symptoms.get("en", [])),
                "next_steps": d.next_steps.get(lang, d.next_steps.get("en", [])),
                "prevention": d.prevention.get(lang, d.prevention.get("en", [])),
                "source_reference": d.source_reference,
            }
            for d in diseases
        ],
        "pests": [
            {
                "pest_key": p.pest_key,
                "name": p.names.get(lang, p.names.get("en", p.pest_key)),
                "affected_crops": p.affected_crops,
                "symptoms": p.symptoms.get(lang, p.symptoms.get("en", [])),
                "damage_summary": p.damage_summary.get(lang, p.damage_summary.get("en", "")),
                "prevention": p.prevention.get(lang, p.prevention.get("en", [])),
                "ipm_steps": p.ipm_steps.get(lang, p.ipm_steps.get("en", [])),
                "source_reference": p.source_reference,
            }
            for p in pests
        ],
    }


@router.get("/articles")
def get_articles(
    language: str = Query(default="en"),
    category: str = Query(default=""),
    q: str = Query(default=""),
    db: Session = Depends(get_db),
):
    lang = language if language in ("en", "ta", "ml", "te", "hi") else "en"
    query = db.query(KnowledgeArticle).filter(KnowledgeArticle.is_published == True)
    if category:
        query = query.filter(KnowledgeArticle.category == category)
    rows = query.order_by(KnowledgeArticle.id.asc()).all()

    q_low = q.strip().lower()
    out = []
    for a in rows:
        title = a.titles.get(lang, a.titles.get("en", ""))
        summary = a.summaries.get(lang, a.summaries.get("en", ""))
        content = a.contents.get(lang, a.contents.get("en", ""))
        if q_low and q_low not in title.lower() and q_low not in summary.lower() and q_low not in content.lower():
            continue
        out.append(
            {
                "id": a.id,
                "slug": a.slug,
                "category": a.category,
                "title": title,
                "summary": summary,
                "content": content,
                "source_citation": a.source_citation,
            }
        )
    return out


@router.get("/translation-overrides")
def get_public_translation_overrides(db: Session = Depends(get_db)):
    rows = db.query(TranslationOverride).all()
    return {
        r.translation_key: {"en": r.en, "ta": r.ta, "ml": r.ml, "te": r.te, "hi": r.hi}
        for r in rows
    }
