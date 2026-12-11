# DisasterShield-AI Deployment Guide

## 1. Architecture Overview

- **Frontend**: Next.js 16 (App Router + Tailwind CSS v4) running on port `3000`
- **Backend**: FastAPI + Uvicorn running on port `8000`
- **Database**: Local SQLite (`backend/disastershield.db` by default)
- **External Free Feeds** (no paid API keys required):
  - **Open-Meteo** (hourly forecasts & live weather telemetry)
  - **USGS Earthquakes** (`2.5_day.geojson` seismic feed)
  - **NASA EONET v3** (open natural hazard events)
- **AI/ML Engine**: Local Python `numpy` + `pandas` Logistic Regression classifiers (`Flood`, `Cyclone`, `Wildfire`, `Seismic & Landslide`)

---

## 2. Environment Variables

Configure these before running in production:

### Backend (`backend`)
- `DISASTERSHIELD_DB_PATH`: Absolute path to SQLite file (defaults to `backend/disastershield.db`).
- `DISASTERSHIELD_JWT_SECRET`: Strong random secret (`>= 32` characters) for HS256 JWT signing. If unset, `backend/.jwt_secret` is generated automatically.
- `DISASTERSHIELD_ADMIN_EMAIL`: Initial `ADMIN` email seeded if no `ADMIN` exists (default: `admin@disastershield.ai`).
- `DISASTERSHIELD_ADMIN_PASSWORD`: Initial `ADMIN` password seeded if no `ADMIN` exists (change immediately in production).

### Frontend (`frontend`)
- `BACKEND_INTERNAL_URL`: Server-side Next.js rewrite destination for `/api/:path*` (default: `http://127.0.0.1:8000`).
- `NEXT_PUBLIC_API_URL`: Optional explicit API base URL (leave unset to proxy cleanly through `/api/*` on the same origin).

---

## 3. Backend Setup & Production Start

```powershell
cd backend
pip install -r requirements.txt
# Ensure numpy and pandas are installed for the AI Risk Prediction engine
pip install numpy pandas
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 1
```

> **Note on SQLite Concurrency**: Keep `--workers 1` with SQLite, or place an async/external DB if scaling to multiple worker processes.

Verify backend health:
- `GET http://127.0.0.1:8000/health` -> `{"status":"ok","database":"sqlite"}`
- Swagger API Docs: `http://127.0.0.1:8000/docs`

---

## 4. Frontend Build & Production Start

```powershell
cd frontend
npm ci
npm run lint
npm run build
npm run start -- -H 0.0.0.0 -p 3000
```

> `frontend/next.config.mjs` uses Webpack mode (`next build --webpack`) and automatically proxies `/api/*` requests to `BACKEND_INTERNAL_URL`.

---

## 5. Reverse Proxy (Production HTTPS)

When deploying behind Nginx or Caddy:
1. Terminate TLS (HTTPS) at the reverse proxy.
2. Forward `/` to Next.js (`http://127.0.0.1:3000`).
3. Forward `/api/` either through Next.js rewrites or directly to FastAPI (`http://127.0.0.1:8000`).
4. If serving frontend on a separate domain, add that origin to `allow_origins` in `backend/app/main.py`.

---

## 6. SQLite Persistence & Backups

All users, role assignments, alerts, acknowledgements, services (`ambulances`, `hospitals`, `fire_rescue_teams`, `emergency_resources`), rescue requests/missions, monitoring feeds, and ML risk predictions live in `DISASTERSHIELD_DB_PATH`.

Create a safe online SQLite backup:

```powershell
python -c "import sqlite3; src=sqlite3.connect('backend/disastershield.db'); dst=sqlite3.connect('backend/disastershield.backup.db'); src.backup(dst); dst.close(); src.close()"
```

---

## 7. Verification Commands

```powershell
# Backend test suite
python -m pytest backend/tests -v

# Frontend lint and production build
cd frontend
npm run lint
npm run build
```
