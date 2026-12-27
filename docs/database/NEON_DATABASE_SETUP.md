# SALASAR Studio — Neon PostgreSQL Database Setup

## 1. Overview

SALASAR Studio connects to **Neon Serverless PostgreSQL 18.7** (`neondb`) via the `pg` driver in `backend/src/config/database.js` (`ssl: { rejectUnauthorized: true }`).

---

## 2. Database Directory Structure (`database/`)

```text
database/
├── migrations/
│   └── 001_initial_neon_schema.sql              # Proposed schema-only migration (18 tables, zero seed data)
├── schema/
│   └── 001_neon_runtime_role_salasar_app.sql    # Proposed idempotent least-privilege runtime role setup
└── seeds/                                       # Intentionally empty — no initial seed data
```

---

## 3. Separate Owner vs. Runtime Role Workflow (When Approved to Apply)

1. **Migration / Owner Connection (`DATABASE_MIGRATION_URL`):**
   - Uses the Neon owner role (e.g., `neondb_owner`) strictly during controlled manual execution of `database/migrations/001_initial_neon_schema.sql` and `database/schema/001_neon_runtime_role_salasar_app.sql`.
   - Never used by the running Express backend server.
2. **Least-Privilege Runtime Role (`salasar_app` via `DATABASE_URL`):**
   - Created without an embedded password in `001_neon_runtime_role_salasar_app.sql` (`NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS`, `CREATE` revoked on schema `public`).
   - Set its strong password securely in the Neon Console (Roles UI) or interactively in Neon SQL Editor:
     ```sql
     ALTER ROLE salasar_app WITH PASSWORD '<generated-high-entropy-password>';
     ```
   - Store the pooled `salasar_app` connection string solely in `backend/.env` (or hosting secret manager) under `DATABASE_URL`:
     ```text
     postgresql://salasar_app:<password>@<endpoint>-pooler.<region>.aws.neon.tech/neondb?sslmode=verify-full
     ```

---

## 4. Security & Operational Rules

- **Enforced TLS:** Keep `sslmode=verify-full` (or `sslmode=require`) and `ssl: { rejectUnauthorized: true }`.
- **Backend-Only Credentials:** Never expose `DATABASE_URL` or `DATABASE_MIGRATION_URL` to `frontend/` or `VITE_*` variables.
- **Parameterized Queries Only:** Always use `$1, $2, ...` placeholders with `pg.Pool`.
- **No Initial Seed Data:** The initial migration creates schema only; populate records deliberately via approved admin workflows after bootstrapping the first Argon2id `super_admin` via protected CLI.
