# SALASAR Studio — Deployment Guide

## 1. Deployment Topology

SALASAR Studio deploys as two independent services backed by managed cloud data and object storage:

1. **Frontend (`frontend/`):** Static SPA bundle (`frontend/dist/`) deployed to Cloudflare Pages, Vercel, or Netlify with SPA fallback routing (`/* -> /index.html`).
2. **Backend (`backend/`):** Node.js 20+ Express service deployed to Render, Railway, Fly.io, or Cloud Run.
3. **Database:** Neon Serverless PostgreSQL (`DATABASE_URL` configured on backend only).
4. **Media Storage:** Cloudflare R2 (`R2_*` secrets configured on backend only; public media served via `R2_PUBLIC_BASE_URL`).

---

## 2. Frontend Production Build & Environment

- **Root Directory:** `frontend`
- **Install Command:** `npm ci`
- **Build Command:** `npm run build`
- **Output Directory:** `frontend/dist`
- **Environment Variables:**
  - `VITE_API_BASE_URL=https://api.<your-domain.com>/api`

---

## 3. Backend Production Deployment & Environment

- **Root Directory:** `backend`
- **Install Command:** `npm ci --omit=dev`
- **Start Command:** `npm start` (`node src/server.js`)
- **Health Check Path:** `/api/health`
- **Required Environment Variables:**
  - `NODE_ENV=production`
  - `PORT=5000` *(or injected automatically by host)*
  - `FRONTEND_URL=https://<your-frontend-domain.com>`
  - `DATABASE_URL=<neon-pooled-ssl-connection-string-for-salasar_app>`
  - `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_ENDPOINT`, `R2_REGION=auto`, `R2_PUBLIC_BASE_URL`
- **Optional Authentication & Session Controls (Safe Defaults Built In):**
  - `ADMIN_SESSION_TTL_HOURS=12`
  - `COOKIE_SECURE=true` *(automatically `true` when `NODE_ENV=production`)*
  - `COOKIE_SAME_SITE=lax` *(use `none` with `COOKIE_SECURE=true` if frontend & backend run on separate domains)*
  - `ACCOUNT_LOCKOUT_THRESHOLD=5`
  - `ACCOUNT_LOCKOUT_MINUTES=15`
  - `LOGIN_RATE_LIMIT_MAX=10`
  - `LOGIN_RATE_LIMIT_WINDOW_MINUTES=15`

---

## 4. Neon Database Migration & First-Admin Execution Sequence (Requires Approval)

Execute these steps in exact order using the **Neon owner / migration connection** (never `salasar_app`) only after schema approval:

1. Run `database/migrations/001_initial_neon_schema.sql` to create all 18 tables, constraints, indexes, and triggers (schema-only; zero seed data).
2. Run `database/schema/001_neon_runtime_role_salasar_app.sql` to create the least-privilege `salasar_app` runtime role with column-level grants on `admin_users`.
3. Set the `salasar_app` role password interactively inside the Neon SQL Editor / Console (`ALTER ROLE salasar_app WITH PASSWORD '...'`) and place only the `salasar_app` connection string in backend `DATABASE_URL`.
4. Bootstrap the first administrator account using a protected owner-role CLI procedure that generates an Argon2id hash via Node.js `argon2` (`$argon2id$...`) and inserts it into `public.admin_users`. Never commit plaintext passwords or seed default admins.

---

## 5. Pre-Launch Checklist

- [ ] `cd frontend && npm run typecheck && npm run lint && npm run test:embeds && npm run test:admin-auth && npm run build` passes with `0` errors.
- [ ] `cd backend && npm run check && npm run test:embeds && npm run test:r2-upload && npm run test:phase4` passes.
- [ ] `GET /api/health` returns `200 OK` on the deployed URL. `/api/health/database` and `/api/health/r2` need a signed-in admin session.
- [ ] `FRONTEND_URL` on the backend matches the exact HTTPS origin of the deployed frontend.
- [ ] Zero `.env` files or secrets exist in Git history (`git status --ignored`).
