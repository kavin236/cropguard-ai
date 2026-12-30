from sqlalchemy.orm import Session

from app.data.agricultural_catalog import CROPS_DATA, DISEASES_DATA, KNOWLEDGE_ARTICLES, PESTS_DATA
from app.models import (
    CommunityPost,
    CropCatalogItem,
    CropRecord,
    DiseaseCatalogItem,
    Farm,
    FarmerProfile,
    Field,
    KnowledgeArticle,
    Notification,
    PestCatalogItem,
    User,
)
from app.security import hash_password


def seed_initial_data(db: Session) -> None:
    """Populate initial multilingual agricultural catalogs and demonstration accounts idempotently."""
    # 1. Crops
    if db.query(CropCatalogItem).count() == 0:
        for c in CROPS_DATA:
            db.add(CropCatalogItem(**c))

    # 2. Diseases
    if db.query(DiseaseCatalogItem).count() == 0:
        for d in DISEASES_DATA:
            db.add(DiseaseCatalogItem(**d))

    # 3. Pests
    if db.query(PestCatalogItem).count() == 0:
        for p in PESTS_DATA:
            db.add(PestCatalogItem(**p))

    # 4. Knowledge Articles
    if db.query(KnowledgeArticle).count() == 0:
        for k in KNOWLEDGE_ARTICLES:
            db.add(KnowledgeArticle(**k))

    db.commit()

    # 5. Demo Farmer & Admin Accounts (idempotent)
    admin = db.query(User).filter(User.email == "admin@cropguard.ai").first()
    if not admin:
        admin = User(
            full_name="Dr. Meenakshi Sundaram (Platform Admin)",
            email="admin@cropguard.ai",
            phone="+91-9876500001",
            password_hash=hash_password("Admin@2026"),
            role="admin",
            preferred_language="en",
        )
        db.add(admin)
        db.commit()
        db.refresh(admin)
        db.add(FarmerProfile(user_id=admin.id, state="Tamil Nadu", district="Coimbatore", primary_crops=["rice", "tomato"]))
        db.commit()

    farmer = db.query(User).filter(User.email == "farmer@cropguard.ai").first()
    if not farmer:
        farmer = User(
            full_name="Arunachalam M. (Demo Farmer)",
            email="farmer@cropguard.ai",
            phone="+91-9876500002",
            password_hash=hash_password("Farmer@2026"),
            role="farmer",
            preferred_language="en",
        )
        db.add(farmer)
        db.commit()
        db.refresh(farmer)
        db.add(
            FarmerProfile(
                user_id=farmer.id,
                state="Tamil Nadu",
                district="Coimbatore",
                village="Pollachi",
                primary_crops=["rice", "tomato", "chili"],
                experience_years=8,
            )
        )
        db.commit()

        demo_farm = Farm(
            owner_id=farmer.id,
            name="Cauvery Green Demonstration Farm",
            location_name="Pollachi, Coimbatore",
            state="Tamil Nadu",
            district="Coimbatore",
            latitude=10.6589,
            longitude=77.0087,
            total_area_acres=4.5,
            soil_type="Red Loam",
            notes="Demonstration farm profile for testing CropGuard AI workflows.",
        )
        db.add(demo_farm)
        db.commit()
        db.refresh(demo_farm)

        field1 = Field(
            farm_id=demo_farm.id,
            owner_id=farmer.id,
            name="North Tomato Plot A",
            crop_type="tomato",
            cultivation_date="2026-11-15",
            growth_stage="Flowering",
            area_acres=1.5,
            soil_condition="Moist",
            current_observations="Slight morning dew observed; monitoring lower leaves.",
        )
        field2 = Field(
            farm_id=demo_farm.id,
            owner_id=farmer.id,
            name="East Paddy Block B",
            crop_type="rice",
            cultivation_date="2026-10-20",
            growth_stage="Tillering",
            area_acres=3.0,
            soil_condition="Moist",
            current_observations="Uniform green canopy; scheduled weekly scouting.",
        )
        db.add_all([field1, field2])
        db.commit()
        db.refresh(field1)
        db.refresh(field2)

        db.add_all([
            CropRecord(
                field_id=field1.id,
                owner_id=farmer.id,
                crop_type="tomato",
                variety="Arka Rakshak",
                planting_date="2026-11-15",
                growth_stage="Flowering",
                status="Active",
            ),
            CropRecord(
                field_id=field2.id,
                owner_id=farmer.id,
                crop_type="rice",
                variety="ADT 45",
                planting_date="2026-10-20",
                growth_stage="Tillering",
                status="Active",
            ),
        ])

        db.add(
            Notification(
                user_id=farmer.id,
                category="advisory",
                title_text="Welcome to CropGuard AI",
                message_text="Your demonstration farm profile is ready. Upload leaf photos in AI Crop Diagnosis or fetch live weather for your fields.",
                link_path="/diagnosis",
            )
        )

        if db.query(CommunityPost).count() == 0:
            db.add_all([
                CommunityPost(
                    author_id=farmer.id,
                    author_display_name="Arunachalam M. (Demo)",
                    region="Coimbatore, Tamil Nadu",
                    crop_type="tomato",
                    title="Demo Post: Early morning W-pattern leaf check saved my nursery border",
                    content="Sharing a demonstration observation: placing yellow sticky traps along the windward border helped spot whiteflies 5 days before leaf curl spread.",
                ),
                CommunityPost(
                    author_id=admin.id,
                    author_display_name="CropGuard Agronomy Team",
                    region="All India Advisory",
                    crop_type="rice",
                    title="Post-rain paddy scouting checklist (Demo Advisory)",
                    content="After heavy rainfall, inspect lower paddy leaves for blast spindle spots and avoid excessive urea top-dressing while humidity remains above 80%.",
                ),
            ])
        db.commit()
