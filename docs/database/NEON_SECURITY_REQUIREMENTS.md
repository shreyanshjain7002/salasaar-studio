# SALASAR Studio — Database Security Requirements for Neon + Express

This document preserves the exact security, privacy, and access-control requirements originally authored in the obsolete Supabase migration `20261213223000_final_portfolio_init_strict_admin_rls.sql`, updated with all five confirmed architectural decisions for **Neon PostgreSQL 18.7 + Node.js/Express + Hybrid Cloudflare R2 / Official Embeds**.

---

## 1. Why the Legacy Supabase Migration Is Incompatible with Neon

`20261213223000_final_portfolio_init_strict_admin_rls.sql` cannot be executed directly on Neon PostgreSQL because it relies on five Supabase-managed primitives:

1. **`auth.users(id)` foreign key** — `admin_users.user_id REFERENCES auth.users(id)` requires Supabase's managed `auth` schema.
2. **`auth.uid()` JWT helper** — Used in `public.is_studio_admin()` and `admin_users` RLS policies; relies on PostgREST/Supabase Auth session claims.
3. **Supabase PostgREST roles (`anon`, `authenticated`)** — `GRANT` / `REVOKE` statements and RLS policies target Supabase-managed roles that do not exist in Neon.
4. **Supabase Storage schema (`storage.buckets`, `storage.objects`)** — Provisions 5 Supabase storage buckets and bucket RLS policies, now superseded by the hybrid `media_assets` registry backed by Cloudflare R2 (`salasar-studio-assets`) + official Instagram/YouTube embeds.
5. **Direct browser-to-database RLS model** — Replaced by server-side Express API controllers, Argon2id session authentication, fail-closed `requireStudioAdmin` middleware, and parameterized queries executed under the least-privilege `salasar_app` role.

---

## 2. Confirmed Security Requirements for Neon + Express

### A. Admin Authentication (Argon2id Only)
- Application-owned **`admin_users`** and **`admin_sessions`** tables in Neon PostgreSQL (`001_initial_neon_schema.sql`).
- **Argon2id only** via the Node.js `argon2` package (`password_hash LIKE '$argon2id$%'` enforced by `CHECK` constraint). Do **not** implement `bcrypt` or `bcryptjs`.
- Opaque server-side sessions stored exclusively as 64-character SHA-256 hashes in `admin_sessions.token_hash`, delivered via `HttpOnly`, `Secure`, `SameSite` cookies.
- Brute-force protection via `failed_login_attempts`, `locked_until`, login rate limiting, and generic `401` errors.
- **No seeded admin account:** First `super_admin` is created exclusively via a protected local CLI bootstrap workflow using Argon2id hashing.

### B. Admin Authorization (Fail-Closed)
- Preserve the **strict fail-closed** rule: an empty `admin_users` table or missing/revoked/inactive session grants **zero** administrative access.
- Every mutation route (`POST`, `PUT`, `PATCH`, `DELETE`), every private data read, and every Cloudflare R2 / Media Manager write route must pass `requireStudioAdmin`.

### C. Client Data Privacy vs. Curated Container 05 Public Highlights
- **Strictly Private (Admin-Only — Never Exposed on Public APIs):**
  - **`client_profiles`** — Internal onboarding dates, private social metrics, internal media links.
  - **`project_timelines`** — Internal milestone schedules and delivery history.
  - **`admin_users`** & **`admin_sessions`** — Never exposed publicly; never return `password_hash` or `token_hash`.
- **Curated Public Showcase (`client_public_highlights` — Container 05):**
  - Separate opt-in table for deliberately administrator-approved public client highlights.
  - Never auto-populated from `client_profiles` or `project_timelines`.
  - Public Container 05 queries must require `is_public = true`, `is_published = true`, active parent `clients.is_active = true`, published same-client `client_projects` (if linked), and public/published `media_assets` (if linked).

### D. Project & Content Visibility Gates
Public `GET` endpoints (Containers `01`–`07`) must strictly enforce:
- **`client_projects`:** `is_published = true` **AND** parent `clients.is_active = true` (`is_published` defaults to `false`).
- **`client_public_highlights`:** `is_public = true` **AND** `is_published = true` **AND** active parent client (`is_public` and `is_published` both default to `false`).
- **`clients`, `services`, `process_stages`, `studio_reels`, `social_links`:** `is_active = true`.
- **`studio_metrics`, `site_settings`:** `is_public = true`.
- **`achievement_videos`:** `is_published = true` (`is_published` defaults to `false`, ordered by `total_views DESC`).
- **`studio_profile`, `service_categories`, `contact_details`:** Publicly readable via curated safe projections; admin-only writes.

### E. Least-Privilege Database Role & Hybrid Media Controls
- **Separate `salasar_app` Runtime Role (`database/schema/001_neon_runtime_role_salasar_app.sql`):**
  - Non-owner, `NOSUPERUSER NOCREATEDB NOCREATEROLE`, `CREATE` revoked on schema `public`, zero DDL or `TRUNCATE` privileges.
  - Explicit table-level DML grants only (`SELECT, UPDATE` on `admin_users`; `SELECT, INSERT, UPDATE` on singletons; `SELECT, INSERT, UPDATE, DELETE` on application content/session/media tables).
  - Password never embedded in source code; set via Neon Console / SQL Editor and stored exclusively in backend secrets (`DATABASE_URL`), separate from the owner migration URL (`DATABASE_MIGRATION_URL`).
- **Parameterized Queries & Enforced TLS:** `$1, $2, ...` placeholders only; `ssl: { rejectUnauthorized: true }` in `backend/src/config/database.js`.
- **Hybrid Media Validation (`media_assets`):**
  - `r2_upload`: backend-only R2 credentials (`salasar-studio-assets`), MIME/prefix validation, `10 MB` image and `100 MB` video caps, default `visibility = 'private'`.
  - `instagram_embed` & `youtube_embed`: backend-validated official HTTPS source and embed URLs only; zero scraping, zero direct MP4 extraction, zero arbitrary `<iframe>` HTML.
- **Schema-Only Initial Migration:** Zero seed data in `001_initial_neon_schema.sql`; database starts empty until deliberately populated via approved admin workflows.
