# Campus Twin

Campus Twin integrates the Role A React/Vite campus UI, the Role B
FastAPI/SQLAlchemy/SQLite backend, and the Role C utilization, allocation,
dashboard, and outage-simulation logic.

## Run the full app (Windows PowerShell)

Prerequisites: Python 3.10+ and Node.js/npm.

### 1. Set up and start the backend

In the first PowerShell terminal, from the repository root, create and
activate the backend virtual environment once:

```powershell
Set-Location .\Role-B
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
if (-not (Test-Path .\.env)) { Copy-Item .env.example .env }
```

To reset the database from the canonical root fixtures, first stop any
running backend with `Ctrl+C`. Then run these commands from the repository
root. The reset script refuses to run while port 8000 is in use, restores
Role-B fixture files if invalid or different, deletes the database and
SQLite sidecars, seeds from scratch, and checks the stored rows against the
fixtures. It also checks the API in-process for the room/building counts,
status distribution, average utilization, classroom-105 occupancy, and the
classroom-101 simulation; it does not occupy port 8000:

```powershell
Set-Location .\Role-B
.\.venv\Scripts\Activate.ps1
python .\reset_db.py
```

Database tables and fixture rows are created/seeded automatically each time the
API starts. To run locally:

```powershell
Set-Location .\Role-B
.\.venv\Scripts\Activate.ps1
python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

The backend API runs at `http://127.0.0.1:8000`; its interactive docs are at
`http://127.0.0.1:8000/docs`.

### 2. Configure and start the frontend

In a second PowerShell terminal, from the repository root:

```powershell
Set-Location ".\campus twin"
npm install
Copy-Item .env.example .env
```

Ensure `.env` contains:

```dotenv
VITE_USE_MOCK=false
VITE_API_URL=http://127.0.0.1:8000
```

Then start Vite:

```powershell
npm run dev
```

Open `http://localhost:5173`. Do not commit `.env` or the SQLite database.

## Deploy on Render

Create a PostgreSQL database on Render, then create these two services:

| Setting | FastAPI web service | React static site |
| --- | --- | --- |
| Root Directory | `Role-B` | `campus twin` |
| Build Command | `pip install -r requirements.txt` | `npm ci && npm run build` |
| Start Command | `uvicorn app.main:app --host 0.0.0.0 --port $PORT` | Not applicable |
| Publish Directory | Not applicable | `dist` |

Set these environment variables on the FastAPI service:

- `DATABASE_URL`: the Render PostgreSQL **Internal Database URL**. Both
  `postgres://` and `postgresql://` URLs are normalized to the psycopg driver.
- `CORS_ORIGINS`: the deployed frontend origin, e.g.
  `https://campus-twin.onrender.com` (no trailing slash).

Set these environment variables on the static site:

- `VITE_API_URL`: the deployed FastAPI origin, e.g.
  `https://campus-twin-api.onrender.com` (no trailing slash).
- `VITE_USE_MOCK`: `false`.

The frontend variables are embedded at build time, so redeploy the static site
after changing them. Render supplies `$PORT`; do not set it yourself.

## Tests and demo

Run the backend tests:

```powershell
Set-Location .\Role-B
.\.venv\Scripts\Activate.ps1
python -m pytest -q
```

Run the four Role C outage scenarios:

```powershell
Set-Location .\Role-B
.\.venv\Scripts\Activate.ps1
python run_demo.py
```

## Project layout

- `Role-B/app/` — FastAPI application, SQLAlchemy models, and Role C logic
  under `Role-B/app/logic/`.
- `Role-B/data/` — canonical room and schedule fixtures used by the seeder.
- `Role-B/tests/` — backend and Role C tests.
- `campus twin/` — React/Vite frontend.
- `docs/CONTRACT.md` — Python logic and HTTP API contract, with examples
  captured from the running API.

`Role-B/requirements.txt` is the canonical Python dependency list, including
`pytest` and `httpx`.
