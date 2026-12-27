# SALASAR Studio — Full-Stack Project Architecture

## 1. Overview

SALASAR Studio is an interactive 3D shipping-container portfolio and studio management platform organized as a clean, decoupled full-stack repository:

- **`frontend/`** — React 18 + TypeScript + Vite 7 + Three.js / React Three Fiber + Framer Motion + Tailwind CSS single-page application delivering the 3D harbour depot, overhead gantry crane, seven interactive container interiors, and Studio Admin dashboard.
- **`backend/`** — Independent Node.js (ES Modules) + Express REST API server prepared for Neon PostgreSQL (`pg`) and Cloudflare R2 (`@aws-sdk/client-s3`) integration.
- **`database/`** — Dedicated home for versioned PostgreSQL migrations (`migrations/`), schema documentation (`schema/`), and seed scripts (`seeds/`).
- **`deployment/`** — Infrastructure and hosting configuration references (`cloudflare/`, `hosting/`, `environment/`).
- **`docs/`** — Categorized architectural, database, API, deployment, project-progress, and client-handover documentation.
- **`scripts/`** — Operational and maintenance utilities.

---

## 2. Repository Folder Structure

```text
SALASAR-STUDIO/
├── frontend/             # Vite + React 18 + TypeScript + Three.js / R3F client
├── backend/              # Node.js + Express ESM API server
├── database/             # PostgreSQL migrations, schema docs, and seeds
├── docs/                 # Project, database, API, deployment, and handover docs
├── deployment/           # Cloudflare, hosting, and environment deployment configs
├── scripts/              # Project utility scripts
├── .github/workflows/    # CI/CD workflow definitions
├── .gitignore            # Root secret and build-artifact ignore rules
├── .env.example          # Shared non-secret port/URL reference
├── README.md             # Main setup and quick-start guide
└── CONTRIBUTING.md       # Engineering and contribution guidelines
```

---

## 3. Architectural Principles & Security Boundaries

1. **Strict Client/Server Separation:**
   - `frontend/` has its own `package.json`, `tsconfig.json`, `vite.config.ts`, and `node_modules/`.
   - `backend/` has its own `package.json` (`"type": "module"`), `src/server.js`, `.env`, and `node_modules/`.
   - Each workspace builds, runs, and deploys independently without cross-importing code or sharing a single monolithic `node_modules/`.

2. **Zero Secrets in Frontend:**
   - Vite embeds `VITE_*` variables into public browser bundles. Only public API endpoints (`VITE_API_BASE_URL`) belong in `frontend/.env`.
   - `DATABASE_URL` (Neon PostgreSQL) and `R2_*` credentials (Cloudflare R2) reside strictly inside `backend/.env` (or production secret managers) and must never be exposed to `frontend/`.

3. **Non-Blocking Incremental Backend Adoption:**
   - Currently, the frontend runs standalone using canonical seed data (`frontend/src/lib/fallbackData.ts`), browser LocalStorage (`salasar_studio_db_v1`), and IndexedDB (`salasar_studio_media_v1`).
   - `backend/src/config/database.js` and `backend/src/config/r2.js` provide lazy connection factories so the Express server boots and serves `/api/health` cleanly before external Neon or Cloudflare R2 credentials are provisioned.

---

## 4. Preserved Legacy Local-First Documentation

Four pre-existing documentation files in `docs/` were preserved in place without overwriting:
- `docs/LOCAL_ONLY_ARCHITECTURE.md` *(proposed subfolder if reorganized later: `docs/architecture/`)*
- `docs/LOCAL_ADMIN_GUIDE.md` *(proposed subfolder if reorganized later: `docs/client-handover/`)*
- `docs/LOCAL_MEDIA_MANAGEMENT.md` *(proposed subfolder if reorganized later: `docs/client-handover/`)*
- `docs/MIGRATION_REPORT.md` *(proposed subfolder if reorganized later: `docs/project-progress/`)*
