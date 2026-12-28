# SALASAR Studio

Official **SALASAR Studio** shipping-container portfolio and full-stack studio platform.

---

## Tech Stack

- **Frontend (`frontend/`):** React 18, TypeScript, Vite 7, Tailwind CSS, Lucide React
- **Backend (`backend/`):** Node.js (ES Modules), Express, Helmet, CORS, Dotenv, `pg` (Neon PostgreSQL ready), `@aws-sdk/client-s3` (Cloudflare R2 ready)
- **Database (`database/`):** Versioned PostgreSQL migrations, schema docs, and seeds

---

## Repository Structure

```text
SALASAR-STUDIO/
├── frontend/             # React 18 + Vite 7 portfolio & Studio Admin
├── backend/              # Node.js + Express REST API server
├── database/             # PostgreSQL migrations, schema documentation, and seeds
├── docs/                 # Architecture, setup, database, R2, API, deployment & handover docs
├── deployment/           # Cloudflare, hosting, and environment deployment configs
├── scripts/              # Project utility scripts
├── .github/workflows/    # CI/CD workflows
├── .env.example          # Shared non-secret port/URL reference
├── .gitignore            # Root secret and build-artifact ignore rules
└── CONTRIBUTING.md       # Contribution and security workflow guidelines
```

---

## Quick Start

### Prerequisites
- **Node.js** `>= 20.0.0` and **npm** `>= 10.0.0`

### Just want to see it?
Double-click `start-windows.bat` or `start-mac.command`. It builds the site and opens the fast version.

### 1. Run Frontend (`http://localhost:5173`)

```bash
cd frontend
npm install
npm run dev
```

Frontend verification commands:
```bash
cd frontend
npm run typecheck
npm run lint
npm run build
```

### 2. Run Backend (`http://localhost:5000`)

```bash
cd backend
npm install
# backend/.env is pre-initialized from backend/.env.example for local development
npm run dev
```

Verify the backend health endpoint:
```bash
curl http://localhost:5000/api/health
```

---

## Opening film and container pictures

`frontend/public/film/` holds stills rendered in Blender, so the browser never draws live 3D. `tools/film/` has the
scripts. To re-render: `pip install bpy pillow numpy` (and `ffmpeg`), then

| Command | Makes |
| --- | --- |
| `python hero.py l all`, `python hero.py p all` | the yard of seven containers, wide and phone |
| `python hero.py land-l all`, `python hero.py land-p all` | container 07 coming down, the clip that plays on arrival |
| `python ship.py l all`, `python ship.py p all` | the client fleet (client names are painted in, see `CLIENTS` in the script) |
| `python svc.py open 1,2,3,4,5 all` | the five service containers opening |
| `python svc.py turn - all` | the container on the crane turning once |
| `python svc.py flat - -` | the gallery arch and the small containers in the charts |
| `python gate.py` | the closed doors of containers 02 to 07, and the clickable areas in the yard |
| `python pack.py` | turns all of it into the web files |

Finished stills are skipped, so delete them from `tools/film/out/` before rendering a change.

---

## Environment Configuration & Security

- **Frontend:** Copy `frontend/.env.example` to `frontend/.env` (`VITE_API_BASE_URL=http://localhost:5000/api`).
- **Backend:** Copy `backend/.env.example` to `backend/.env` (`NODE_ENV`, `PORT`, `FRONTEND_URL`, `DATABASE_URL`, and `R2_*` variables).
- **Security Rule:** Never expose Neon PostgreSQL credentials or Cloudflare R2 secrets via `VITE_*` frontend variables, and never commit real `.env` files to Git.

---

## Documentation Index

- [Project Architecture](docs/architecture/PROJECT_ARCHITECTURE.md)
- [Frontend Setup](docs/architecture/FRONTEND_SETUP.md)
- [Backend Setup](docs/architecture/BACKEND_SETUP.md)
- [Neon Database Setup](docs/database/NEON_DATABASE_SETUP.md)
- [Cloudflare R2 Configuration](docs/deployment/CLOUDFLARE_R2_CONFIGURATION.md)
- [API Documentation](docs/api/API_DOCUMENTATION.md)
- [Deployment Guide](docs/deployment/DEPLOYMENT_GUIDE.md)
- [Client Handover Guide](docs/client-handover/CLIENT_HANDOVER.md)
- Preserved Local-First Guides: [Local Architecture](docs/LOCAL_ONLY_ARCHITECTURE.md) · [Local Admin Guide](docs/LOCAL_ADMIN_GUIDE.md) · [Local Media Management](docs/LOCAL_MEDIA_MANAGEMENT.md) · [Migration Report](docs/MIGRATION_REPORT.md)
