# Contributing to SALASAR Studio

Thank you for contributing to the **SALASAR Studio** platform. Follow the guidelines below to keep the 3D portfolio experience, API backend, and environment security reliable.

---

## 1. Workspace Isolation

- **`frontend/`** and **`backend/`** maintain independent `package.json` manifests and `node_modules/` directories.
- Run `npm` commands inside the target workspace (`cd frontend` or `cd backend`) rather than installing dependencies at the repository root.

---

## 2. Preserving Portfolio Experience & Design Integrity

- Do not alter approved container concepts (`01` through `07`), Three.js crane/vessel mechanics, camera framing, or official SALASAR Studio brand assets unless explicitly scoped.
- Use the `@/` path alias inside `frontend/src/` (e.g., `@/components/Nav`) rather than deep relative paths.

---

## 3. Security & Environment Secrets

- **Never commit `.env` files.** Only `.env.example` templates with blank or angle-bracket placeholder values may be committed.
- **Never place secrets in `frontend/`.** `DATABASE_URL` (Neon PostgreSQL) and `R2_*` keys (Cloudflare R2) belong exclusively in `backend/.env` or server-side secret managers.
- Verify secret ignore status before committing:
  ```bash
  git check-ignore -v backend/.env frontend/.env .env
  ```

---

## 4. Pre-Pull-Request Validation Checklist

Before opening a pull request or deploying:

1. **Frontend Checks:**
   ```bash
   cd frontend
   npm run typecheck
   npm run lint
   npm run build
   ```
2. **Backend Checks:**
   ```bash
   cd backend
   npm run check
   npm start
   # Confirm GET http://localhost:5000/api/health returns 200 OK
   ```
