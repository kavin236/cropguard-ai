# Database Setup Instructions (PostgreSQL & SQLite)

CropGuard AI uses **SQLAlchemy 2.0** with portable relational schemas supporting **PostgreSQL** in production and **SQLite** for zero-configuration local development.

## Relational Tables Created Automatically
- `users`, `farmer_profiles`, `password_reset_tokens`
- `farms`, `fields`, `crop_records`
- `diagnosis_history`, `uploaded_images`, `pest_detections`
- `weather_observations`, `risk_assessments`
- `notifications`, `inspection_reminders`, `chat_history`, `reports`
- `crop_catalog_items`, `disease_catalog_items`, `pest_catalog_items`, `knowledge_articles`, `translation_overrides`
- `community_posts`, `community_comments`, `inference_logs`, `contact_messages`

## Switching to PostgreSQL
1. Start PostgreSQL (or run `docker compose up -d db`).
2. Create the database & user:
   ```sql
   CREATE USER cropguard WITH PASSWORD 'cropguard_password';
   CREATE DATABASE cropguard_db OWNER cropguard;
   ```
3. Set `DATABASE_URL` in `.env`:
   ```env
   DATABASE_URL="postgresql+psycopg://cropguard:cropguard_password@localhost:5432/cropguard_db"
   ```
4. Start FastAPI (`uvicorn app.main:app --port 8000`). Tables and initial multilingual agronomy catalogs will be initialized automatically on startup.

## Database Backups (PostgreSQL)
```bash
pg_dump -U cropguard -h localhost -F c cropguard_db > cropguard_backup_$(date +%Y%m%d).dump
```
