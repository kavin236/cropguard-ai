# Multi-stage production build for CropGuard AI (Frontend + FastAPI Backend)
FROM node:22-alpine AS frontend-builder
WORKDIR /frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim AS runtime
WORKDIR /app

# OpenCV headless libs + Noto Unicode fonts for English, Tamil, Malayalam, Telugu & Hindi PDFs
RUN apt-get update && apt-get install -y --no-install-recommends \
    libglib2.0-0 \
    fonts-noto-core \
    fonts-noto-extra \
    && rm -rf /var/lib/apt/lists/*

COPY backend/requirements.txt ./requirements.txt
RUN sed 's/^opencv-python.*/opencv-python-headless>=4.10.0/' requirements.txt > requirements.docker.txt \
    && pip install --no-cache-dir -r requirements.docker.txt

COPY backend/ ./
COPY --from=frontend-builder /frontend/dist ./static_dist

ENV PORT=8000
ENV ENVIRONMENT=production
ENV DEBUG=false

EXPOSE 8000
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
