# SALASAR Studio — Client Handover Guide

## 1. Project Summary

SALASAR Studio is an interactive 3D shipping-container portfolio presenting the studio's story across seven immersive containers:

1. **01 · The Studio** — Royal Creative Studio 3D palace interior & *Explore Our Story*
2. **02 · Our Services** — Five service categories covering 24 creative & digital growth services
3. **03 · Our Work** — Cargo ship deck showcase with client project containers
4. **04 · Our Process** — Five-zone harbour workflow (`Discovery` → `Growth`)
5. **05 · Our Clients** — Interactive client journey corridor
6. **06 · Studio Hub** — Growth Reels, Performance Dashboard, and Top Achievements
7. **07 · Connect With Us** — Fullscreen 3D sunset-ocean social & contact blocks
- **Studio Admin** — Accessible from the bottom-right **Studio Admin** button for managing portfolio content and media backups.

---

## 2. Running the Project Locally

### Prerequisites
- **Node.js** `v20+` (verified on `v22`) and **npm** `v10+`

### Start the Frontend Portfolio
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

### Start the Backend API Server
```bash
cd backend
npm install
npm run dev
```
Verify API health at `http://localhost:5000/api/health`.

---

## 3. Managing Content & Media Today vs. Cloud Integration

- **Current Standalone Mode:** Edits made in **Studio Admin** save immediately in your browser (`LocalStorage` + `IndexedDB`) and can be exported/imported via **Studio Admin → Local Media & Backup**. Permanent assets live in `frontend/public/assets/` and `frontend/public/media/`. See `docs/LOCAL_ADMIN_GUIDE.md` and `docs/LOCAL_MEDIA_MANAGEMENT.md`.
- **Cloud Database & Storage Upgrade Path:** The `backend/` and `database/` workspaces are pre-configured for **Neon PostgreSQL** and **Cloudflare R2**. Refer to `docs/database/NEON_DATABASE_SETUP.md` and `docs/deployment/CLOUDFLARE_R2_CONFIGURATION.md` when provisioning production cloud accounts.

---

## 4. Account & Credential Ownership Checklist for Handover

- [ ] GitHub repository ownership / collaborator access
- [ ] Domain DNS & Cloudflare account (for hosting + Cloudflare R2 bucket)
- [ ] Neon PostgreSQL project ownership (`DATABASE_URL` stored only in backend secrets)
- [ ] Hosting platform access for `frontend/` and `backend/`
