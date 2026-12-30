# Production Deployment Guide

## Environment Hardening Checklist
1. Generate a strong `SECRET_KEY` (at least 64 random hex characters).
2. Set `ENVIRONMENT="production"` and `DEBUG=false`.
3. Configure `DATABASE_URL` to a managed PostgreSQL instance with automated daily snapshots.
4. Set `FRONTEND_ORIGIN` to your HTTPS domain (`https://cropguard.example.com`).
5. Never expose `OPENWEATHER_API_KEY`, `OPENAI_API_KEY`, or `SMTP_PASSWORD` in frontend code or git commits.

## Building Frontend Static Assets
```bash
cd frontend
npm ci
npm run build
```
Serve `frontend/dist/` behind Nginx, Caddy, or a CDN, proxying `/api/` requests to the FastAPI Uvicorn/Gunicorn service on port `8000`.

## Running Backend with Gunicorn/Uvicorn
```bash
cd backend
uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 2
```
