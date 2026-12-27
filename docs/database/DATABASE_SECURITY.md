# SALASAR Studio — Database & Backend Security Architecture

This specification operationalizes all confirmed security decisions and `docs/database/NEON_SECURITY_REQUIREMENTS.md` for **Neon PostgreSQL 18.7 + Node.js/Express + Hybrid Cloudflare R2 / Official Embeds**.

---

## 1. Admin Authentication (Argon2id Only)

### Password Hashing (`argon2` Package Only)
- Standardize **exclusively** on **Argon2id** via the official Node.js `argon2` package:
  ```js
  import argon2 from 'argon2';
  const hash = await argon2.hash(plainPassword, {
    type: argon2.argon2id,
    memoryCost: 65536, // 64 MiB
    timeCost: 3,
    parallelism: 1,
  });
  ```
- **Do NOT install or use `bcrypt` or `bcryptjs`.**
- Database defense-in-depth constraint on `admin_users.password_hash`:
  `CHECK (password_hash LIKE '$argon2id$%' AND length(password_hash) >= 60)` — physically rejects plaintext passwords or non-Argon2id hashes.
- Plaintext passwords are never logged, cached, or returned in any response or error object.

### First-Admin Bootstrap Procedure (No Seeded Admin Accounts)
- `001_initial_neon_schema.sql` inserts **zero** admin accounts. An empty `admin_users` table grants **zero** admin access (fail-closed).
- `salasar_app` is **never** granted `INSERT`, `DELETE`, or credential/role `UPDATE` privileges on `public.admin_users`.
- To provision the first `super_admin` after both SQL files are approved and executed:
  1. Connect exclusively via the Neon **owner / migration connection** (`DATABASE_MIGRATION_URL`) in a protected local terminal — never expose a public HTTP signup/bootstrap endpoint and never use `salasar_app`.
  2. Verify `SELECT COUNT(*) FROM public.admin_users WHERE role = 'super_admin' AND is_active = true;` and abort if an active `super_admin` already exists unless an explicit maintenance override is supplied.
  3. Prompt interactively with **masked terminal input** for `email`, `full_name`, and a strong password (≥ 14 characters) — never pass the plaintext password as a CLI flag/argument (prevents shell history and process-list leaks) and **never log, print, or echo the plaintext password** to stdout, stderr, or SQL history.
  4. Generate the Argon2id hash via Node.js `argon2` (`type: argon2.argon2id`, `memoryCost: 65536`, `timeCost: 3`, `parallelism: 1`) and insert into `public.admin_users (email, full_name, password_hash, role, is_active)` using parameterized SQL.

### Login Protection & Server-Side Sessions (`admin_sessions`)
- Apply IP + normalized-email rate limiting on `POST /api/auth/login`.
- Track `failed_login_attempts` and `locked_until` (e.g., 15-minute lockout after 5 consecutive failures); reset to `0` / `NULL` on successful login.
- Always return a generic `401 Invalid credentials` message to prevent email enumeration.
- Issue cryptographically random 32-byte opaque session tokens (`crypto.randomBytes(32).toString('base64url')`).
- Store **only** the 64-character lowercase hex `SHA-256(token)` digest in `admin_sessions.token_hash`.
- Send the raw token strictly via an `HttpOnly`, `Secure` (in production), `SameSite=Lax` (or `Strict`) cookie.
- Support single-session logout (`revoked_at = now()`) and full revocation upon password change or admin deactivation.

---

## 2. Fail-Closed Admin Authorization Middleware (`requireStudioAdmin`)

Every private read and every mutation or media upload/delete route (`/api/admin/*`) must execute `requireStudioAdmin`:

```sql
SELECT u.id, u.email, u.full_name, u.role, s.id AS session_id
FROM public.admin_sessions s
INNER JOIN public.admin_users u ON u.id = s.admin_user_id
WHERE s.token_hash = $1
  AND s.revoked_at IS NULL
  AND s.expires_at > now()
  AND u.is_active = true
  AND (u.locked_until IS NULL OR u.locked_until <= now())
LIMIT 1;
```

- **Fail-Closed Rule:** If `admin_users` is empty, the cookie is absent, the session is expired/revoked, or `u.is_active = false`, return `401 Unauthorized` immediately.

---

## 3. Public vs. Private API Security Boundary & Data Classification

> **Critical Architectural Security Boundary:**
> - **Public endpoints (`GET /api/*`) must strictly use filtered queries** enforcing active/published/public visibility gates and curated column projections.
> - **Private client tables (`client_profiles`, `project_timelines`) and auth tables (`admin_users`, `admin_sessions`) must NEVER be exposed, queried, or joined by public endpoints.**
> - **All admin endpoints (`/api/admin/*` and private reads/mutations/uploads) strictly require `requireStudioAdmin` middleware** (fail-closed).
> - **The `salasar_app` runtime database role is shared by both public and admin Express backend operations and is NOT itself a public/private row-level security (RLS) boundary.** Isolation between public visitors and studio administrators is enforced strictly by the Express routing, `requireStudioAdmin` middleware, and parameterized query filters — while `salasar_app` limits blast radius by preventing DDL execution, privilege escalation, admin credential/role tampering, and singleton row deletion.

| Table | Public API (`GET /api/*`) | Admin API (`/api/admin/*`) | Mandatory Public Filter / Privacy Rule |
|---|---|---|---|
| `admin_users` | **FORBIDDEN** | Safe self-projection only (never `password_hash`) | Strictly private |
| `admin_sessions` | **FORBIDDEN** | Own session metadata only (never `token_hash`) | Strictly private |
| `client_profiles` | **FORBIDDEN** | Full CRUD | **Strictly private** (internal onboarding dates & social stats) |
| `project_timelines` | **FORBIDDEN** | Full CRUD | **Strictly private** (internal milestone schedules) |
| `client_public_highlights` | Curated public GET (Container 05) | Full CRUD | **All 5 conditions required** (see Section 3.1 below) |
| `client_projects` | Curated public GET | Full CRUD | `p.is_published = true AND c.is_active = true` |
| `clients` | Curated public GET | Full CRUD | `is_active = true` |
| `services` | Curated public GET | Full CRUD | `is_active = true` |
| `service_categories` | Public GET | Full CRUD | Public read |
| `process_stages` | Public GET | Full CRUD | `is_active = true` |
| `studio_reels` | Public GET | Full CRUD | `is_active = true` |
| `studio_metrics` | Public GET | Full CRUD | `is_public = true` |
| `achievement_videos` | Public GET | Full CRUD | `is_published = true` (`ORDER BY total_views DESC`) |
| `social_links` | Public GET | Full CRUD | `is_active = true` |
| `studio_profile` | Public GET | Update | Curated safe public fields |
| `contact_details` | Public GET | Update | Curated public contact fields |
| `site_settings` | Public GET | Upsert | `is_public = true` |
| `media_assets` | Never directly listed publicly | Full CRUD | Public joins expose only rows where `visibility = 'public' AND status = 'published'` |

### 3.1 Mandatory Container 05 Public Highlights Query Guard
Public Container 05 API queries **must never** join `client_profiles` or `project_timelines`, and **must** enforce all five eligibility gates:
1. `h.is_public = true`
2. `h.is_published = true`
3. `c.is_active = true` (parent client active)
4. If `h.client_project_id IS NOT NULL`, the joined project `p` must satisfy `p.is_published = true AND p.client_id = h.client_id` (same-client ownership is also guaranteed at the DB level by `fk_client_public_highlights_project_same_client`).
5. Any joined `media_assets` row (`m` or thumbnail `tm`) is included **only** when `visibility = 'public' AND status = 'published'`.

```sql
SELECT
  h.id,
  h.client_id,
  h.client_project_id,
  h.process_stage_id,
  h.title,
  h.description,
  h.highlight_type,
  h.display_date,
  h.display_order,
  m.source_type   AS media_source_type,
  m.provider      AS media_provider,
  m.public_url    AS media_public_url,
  m.embed_url     AS media_embed_url,
  tm.public_url   AS thumbnail_public_url
FROM public.client_public_highlights h
INNER JOIN public.clients c
  ON c.id = h.client_id AND c.is_active = true
LEFT JOIN public.client_projects p
  ON p.id = h.client_project_id AND p.client_id = h.client_id
LEFT JOIN public.media_assets m
  ON m.id = h.media_asset_id AND m.visibility = 'public' AND m.status = 'published'
LEFT JOIN public.media_assets tm
  ON tm.id = h.thumbnail_media_id AND tm.visibility = 'public' AND tm.status = 'published'
WHERE h.client_id = $1
  AND h.is_public = true
  AND h.is_published = true
  AND (h.client_project_id IS NULL OR (p.id IS NOT NULL AND p.is_published = true))
  AND (h.media_asset_id IS NULL OR m.id IS NOT NULL)
ORDER BY h.display_order ASC, h.created_at DESC;
```

- **Deliberate Admin Approval Policy:** Public highlights must be deliberately authored and approved by an administrator in Studio Admin before flipping `is_public = true` and `is_published = true`. No automated trigger or background job may copy rows from `client_profiles` or `project_timelines` into `client_public_highlights`.

---

## 4. Least-Privilege Neon Runtime Role (`salasar_app`)

Defined in `database/schema/001_neon_runtime_role_salasar_app.sql` *(proposed — not yet executed)*:

| Connection | Role | Env Variable | Privileges |
|---|---|---|---|
| **Migrations & Role Setup** | Neon owner role (`neondb_owner`) | `DATABASE_MIGRATION_URL` *(CLI/manual only)* | Schema DDL (`CREATE/ALTER`), index creation, role grants, first-admin CLI bootstrap, password resets, role/activation changes |
| **Express Backend Runtime** | `salasar_app` | `DATABASE_URL` *(pooled Neon URL)* | **Database:** `ALL` revoked first, ONLY `CONNECT` granted on `neondb`. **Schema:** `ALL` revoked first, ONLY `USAGE` granted on `public` (`CREATE` revoked). **`admin_users` (column-level only):** `SELECT (id, email, full_name, password_hash, role, is_active, failed_login_attempts, locked_until, last_login_at)` and `UPDATE (failed_login_attempts, locked_until, last_login_at)` — zero runtime `INSERT`, `DELETE`, or `UPDATE` on `password_hash`, `role`, `is_active`, `email`, or `full_name`. **Singletons (`studio_profile`, `contact_details`):** `SELECT, INSERT, UPDATE` (no `DELETE`). **Remaining 15 tables (`admin_sessions`, content, client, media):** `SELECT, INSERT, UPDATE, DELETE`. **Zero `SUPERUSER`, `CREATEDB`, `CREATEROLE`, `TRUNCATE`, `TRIGGER`, `REFERENCES`, DDL, parent role memberships, or object ownership.** |

### 4.1 Auth Query Compatibility Under `admin_users` Column-Level Grants
All runtime Express Phase 4 authentication and authorization queries (`backend/src/models/adminAuth.model.js`) operate strictly within `salasar_app`'s column-level grants:
- **Login lookup (`findAdminByEmail`):** `SELECT id, email, full_name, password_hash, role, is_active, failed_login_attempts, locked_until, last_login_at FROM public.admin_users WHERE email = $1 LIMIT 1;` → every column is in `GRANT SELECT (...)`.
- **Failed login lockout (`recordFailedLoginAttempt`):** `UPDATE public.admin_users SET failed_login_attempts = $2, locked_until = $3 WHERE id = $1;` → touches only granted `UPDATE` columns (`id` read via `SELECT`; `trg_admin_users_updated_at` refreshes `updated_at` inside the `BEFORE UPDATE` trigger without requiring caller `UPDATE` privilege on `updated_at`).
- **Successful login (`completeLoginAndCreateSession`):** `UPDATE public.admin_users SET failed_login_attempts = 0, locked_until = NULL, last_login_at = now() WHERE id = $1;` + `INSERT INTO public.admin_sessions (...)` → uses only granted `UPDATE` columns on `admin_users` and `INSERT` on `admin_sessions`.
- **Session authorization (`lookupActiveAdminSession` / `requireStudioAdmin`):** Joins `admin_sessions` with `admin_users` reading `id`, `email`, `full_name`, `role`, `last_login_at`, `is_active`, and `locked_until` — all explicitly granted — and updates `admin_sessions.last_seen_at`.
- **Logout (`revokeSessionByTokenHash`):** Updates `admin_sessions.revoked_at = now()` — explicitly granted.
- **Out-of-Band Admin Lifecycle:** Admin creation, password rotation, role elevation/demotion, and account activation/deactivation remain outside `salasar_app` privileges and execute exclusively via protected owner/CLI procedures.

- **Role Membership & Ownership Guard:** `001_neon_runtime_role_salasar_app.sql` includes an automated catalog verification block checking `pg_auth_members`, `pg_database`, `pg_namespace`, and `pg_class` to abort setup if `salasar_app` belongs to any parent role (such as `neon_superuser` or `neondb_owner`) or owns `neondb`, schema `public`, or any public object.
- **Password Handling:** No password is ever embedded in SQL files or source control. Set `salasar_app`'s password directly in the Neon Console (Roles UI) or interactively via `ALTER ROLE` in Neon SQL Editor, and store the resulting connection string only in `backend/.env` / hosting secret manager. Never expose either `DATABASE_URL` or `DATABASE_MIGRATION_URL` to `frontend/`.

---

## 5. Hybrid Media Validation & Security Rules

- **Cloudflare R2 (`r2_upload`):**
  - Credentials (`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`) remain strictly in `backend/.env`.
  - Backend validates MIME type, filename sanitization, allowed category prefix, and byte caps (`10 MB` images, `100 MB` videos) before calling `PutObjectCommand` on `salasar-studio-assets`.
  - Default `visibility = 'private'` and `status = 'draft'`. Private media is never served over open public URLs; admins preview via short-lived backend-signed R2 URLs after passing `requireStudioAdmin`.
- **Instagram Embeds (`instagram_embed`):**
  - Backend validates HTTPS `instagram.com` post/reel URLs, extracts `external_media_id` (shortcode), derives the official `/embed/` URL, and stores `source_url`, `embed_url`, `external_media_id`, `aspect_ratio`, and non-HTML `embed_metadata` in Neon.
  - Portfolio renders the official embedded Instagram player inside a responsive frame (never raw URLs as primary content) and displays a clean fallback message if a Reel is private, deleted, embedding-disabled, or unavailable.
  - **Prohibited:** No scraping, no private media extraction, no downloading or copying Instagram videos into Cloudflare R2, no converting Instagram Reel URLs into direct `.mp4` streams, and no storing raw `<iframe>` HTML.
- **YouTube Embeds (`youtube_embed`):**
  - Backend validates accepted HTTPS `youtube.com` / `youtu.be` / `youtube-nocookie.com` video URL formats (`watch?v=`, `shorts/`, `live/`, `embed/`, `youtu.be/`), extracts the exact 11-character `external_media_id`, derives the normalized official `https://www.youtube-nocookie.com/embed/<id>` URL, and stores `source_url`, `embed_url`, `external_media_id`, `aspect_ratio`, and `embed_metadata` in Neon.
  - Database `chk_media_assets_youtube_embed` enforces the exact supported official YouTube video URL formats (rejecting arbitrary paths like `https://youtube.com/about` or `https://youtube.com/channel/...`), verifies `position(external_media_id in source_url) > 0`, and verifies `embed_url` matches `external_media_id`.
  - Portfolio renders the official responsive YouTube embedded player (never raw URLs as primary content) with graceful fallback UI for deleted/private/embed-restricted videos.
  - **Prohibited:** No downloading or copying YouTube videos into Cloudflare R2; rejects arbitrary `<iframe>` HTML, `javascript:` URIs, or unverified embed domains.
- **Thumbnail Reference Integrity & Concurrency Boundary:**
  - `chk_media_assets_no_direct_self_thumb` prevents direct self-references (`A -> A`) and `trg_media_assets_prevent_thumbnail_cycle` (`BEFORE INSERT OR UPDATE OF thumbnail_media_id`, read-only traversal bounded to depth `< 32`) blocks multi-hop cycles (`A -> B -> ... -> A`) within serial or committed snapshots.
  - **Concurrent Transaction Limitation:** Under PostgreSQL's default `READ COMMITTED` / `REPEATABLE READ` MVCC isolation, two concurrent transactions simultaneously cross-linking `A -> B` and `B -> A` before either commits cannot see each other's uncommitted writes inside the trigger.
  - **Backend Leaf-Thumbnail Guard (`backend/src/utils/thumbnailGuard.js`):** To prevent chained or concurrent cycles without unsafe recursive triggers or table locks, the Express backend restricts every `thumbnail_media_id` / `video_thumbnail_media_id` reference strictly to an existing `r2_upload` `image/*` asset in `category = 'thumbnails'` with `thumbnail_media_id IS NULL`, and forbids assigning a thumbnail to any asset in the `thumbnails` category.
- **Frontend Frame CSP Allowlist (Phase 2):** Restrict `frame-src` exclusively to `https://www.instagram.com https://www.youtube.com https://www.youtube-nocookie.com`.
