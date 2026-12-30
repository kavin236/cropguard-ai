# CropGuard AI — Intelligent Agriculture Platform

**Live Website:** [https://cropguard-ai-ngae.onrender.com](https://cropguard-ai-ngae.onrender.com)  
**API Health Check:** [https://cropguard-ai-ngae.onrender.com/api/v1/health](https://cropguard-ai-ngae.onrender.com/api/v1/health)  
*(Hosted via Docker + managed PostgreSQL on Render; free-tier instances may sleep after 15 minutes of inactivity and wake automatically on request.)*

**Team Neural Nexus** | **Smart India Hackathon Problem Statement 26131**  
*Problem Statement:* Early detection and management of crop diseases and pest infestations.  
*Theme:* Agriculture, Food Tech & Rural Development  
*Mission:* Detect Early. Protect Crops. Empower Farmers.

---

## Core Capabilities

1. **Five-Language Accessibility (Unicode + Localized PDFs)**
   - **English** (`en`), **Tamil** (`ta` – தமிழ்), **Malayalam** (`ml` – മലയാളം), **Telugu** (`te` – తెలుగు), and **Hindi** (`hi` – हिन्दी).
   - Preserves user preference in browser storage and database profile, uses `Intl.DateTimeFormat` / `Intl.NumberFormat` locale formatting, and renders properly shaped Indic scripts in downloadable PDF reports via `fpdf2` + `uharfbuzz`.
2. **AI Crop Disease Diagnosis (Multi-Image + Camera)**
   - Upload 1–5 leaf images or capture live via device camera.
   - OpenCV image quality gate checks resolution, Laplacian sharpness, lighting, and leaf subject coverage; requests clearer photos instead of fabricating results.
   - Supports trained TensorFlow/Keras `.keras` / `.h5` weights (`CROPGUARD_MODEL_PATH`) and clearly flags **Demo / Research Analysis Mode** when weights are absent.
   - Flags low-confidence predictions (< 65%) as **Uncertain** and enables one-click **Expert Review** requests.
3. **Smart Pest Identification (IPM-First)**
   - Identifies common agricultural pests and prioritizes cultural, mechanical, and biological Integrated Pest Management (IPM) steps without prescribing unverified chemical dosages.
4. **Smart Field Monitoring & Optional ESP32 IoT**
   - Multi-farm & multi-field profiles, live weather via Open-Meteo (or optional OpenWeatherMap), manual field observation logging, offline-first sync queue, and ESP32 sensor ingestion (`POST /api/v1/iot/readings` + `iot/esp32_cropguard_sensor/esp32_cropguard_sensor.ino`).
5. **Intelligent Risk Assessment**
   - Multi-factor 5-level risk engine (`Normal`, `Low Risk`, `Moderate Risk`, `High Risk`, `Critical Risk`) explicitly separated from confirmed disease detection.
6. **CropGuard AI Assistant, Knowledge Centre, Community & Admin Console**
   - Multilingual Q&A assistant (supports browser Speech-to-Text & Text-to-Speech where available), verified crop/disease/pest libraries, privacy-safe community posts, and RBAC-protected Admin Console with translation overrides and model telemetry.

---

## Local Development Setup

### 1. Backend (FastAPI + Python 3.12)
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate  |  Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
# Optional for training/running .keras models: pip install tensorflow>=2.16.0
uvicorn app.main:app --reload --port 8000
```
API docs will be available at `http://127.0.0.1:8000/docs`.

### 2. Frontend (React + TypeScript + Tailwind CSS)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

### 3. Evaluation Demo Accounts (Seeded Automatically on Empty DB)
- **Farmer Account:** `farmer@cropguard.ai` / `Farmer@2026`
- **Administrator Account:** `admin@cropguard.ai` / `Admin@2026`

*(Quick-fill buttons are also available on `/login` for demonstration purposes.)*

---

## Verification & Automated Tests
Run backend API, RBAC, isolation, OpenCV quality gate, and 5-language PDF tests:
```bash
cd backend
.venv\Scripts\python.exe -m pytest -v
```
Build frontend production bundle:
```bash
cd frontend
npm run build
```

See also:
- [docs/DATABASE_SETUP.md](docs/DATABASE_SETUP.md)
- [docs/AI_MODEL_SETUP.md](docs/AI_MODEL_SETUP.md)
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)
