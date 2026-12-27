# SALASAR Studio — Neon PostgreSQL Database Architecture

**Target Database:** Neon Serverless PostgreSQL (`PostgreSQL 18.7`, database `neondb`)  
**Application Backend:** Node.js + Express (`backend/`, `pg.Pool` with enforced TLS via least-privilege `salasar_app` role)  
**Media Architecture:** Hybrid — Cloudflare R2 (`salasar-studio-assets` via `@aws-sdk/client-s3`) + Official Instagram Embeds + Official YouTube Embeds  
**Status:** Phase 1 Updated Architecture Proposal *(Schema-only migration prepared, NOT yet executed)*

---

## 1. Architectural Overview

SALASAR Studio transitions from legacy Supabase PostgREST/RLS and browser-local storage (`salasar_studio_db_v1` + IndexedDB `salasar_studio_media_v1`) to a clean, three-tier architecture:

```text
React 18 + Vite Frontend (7 Containers + Studio Admin)
        │  HTTPS JSON API (Public GET + Authenticated /api/admin/*)
        ▼
Node.js + Express Backend (backend/)
   ├── Argon2id Auth & Fail-Closed Admin Middleware (admin_users + admin_sessions)
   ├── Parameterized PostgreSQL Queries (salasar_app role + TLS) ──► Neon PostgreSQL (neondb)
   └── Hybrid Media Service
         ├── S3 API Uploads (@aws-sdk/client-s3)                 ──► Cloudflare R2 (salasar-studio-assets)
         ├── Official Instagram Embed Validator                  ──► Instagram Official Embed URLs
         └── Official YouTube Embed Validator                    ──► YouTube Official Embed URLs
```

### Confirmed Core Architecture Principles
1. **Zero Supabase Lock-In:** Pure PostgreSQL 18.7 SQL. Zero `auth.users`, `auth.uid()`, `anon`/`authenticated` roles, or `storage.buckets`/`storage.objects` tables.
2. **Curated Public Highlights for Container 05 (`client_public_highlights`):**
   - `client_profiles` and `project_timelines` remain strictly **private / admin-only** (never exposed or joined by public APIs).
   - Container 05 public showcases read exclusively from `client_public_highlights` (plus active `clients` and published `client_projects`), where every highlight must be explicitly approved by an administrator (`is_public = true` AND `is_published = true`).
3. **Argon2id-Only Authentication:** All administrator password hashing and verification standardize exclusively on **Argon2id** using the Node.js `argon2` package (`$argon2id$...` enforced at the database level). Neither `bcrypt` nor `bcryptjs` is used.
4. **Hybrid Media Registry (`media_assets`):** One unified table manages Cloudflare R2 uploads (`r2_upload`), official Instagram embeds (`instagram_embed`), and official YouTube embeds (`youtube_embed`) with strict source-specific `CHECK` constraints, draft/published workflow, and visibility controls.
5. **Least-Privilege Runtime Role (`salasar_app`):** Schema migrations execute under the Neon owner/migration role (`DATABASE_MIGRATION_URL`), whereas the Express backend runtime connects exclusively as `salasar_app` (`DATABASE_URL`) with zero DDL privileges.
6. **Schema-Only Initial Migration (No Seed Data):** `001_initial_neon_schema.sql` creates only schema objects (tables, constraints, indexes, triggers) — zero seed `INSERT` rows and zero default admin accounts.

---

## 2. Database Domain Modules (18 Tables)

| Domain Module | Tables | Primary Consumers | Data Classification |
|---|---|---|---|
| **1. Admin Auth & Sessions** | `admin_users`, `admin_sessions` | Express Argon2id Auth & `requireStudioAdmin` | **Private (Admin-only)** |
| **2. Hybrid Media Registry** | `media_assets` | Express Media Manager, R2 Uploads, Instagram/YouTube Embeds | **Mixed (`public` / `private`, `draft` / `published`)** |
| **3. Studio Core & Settings** | `studio_profile`, `contact_details`, `site_settings` | Container `01` (The Studio), Container `07` (Connect), Admin Tab 1 | **Public Read / Admin Write** *(where `is_public = true`)* |
| **4. Studio Services** | `service_categories`, `services` | Container `02` (Our Services), Admin Tab 2 | **Public Read (`is_active = true`) / Admin Write** |
| **5. Process / Project Stages** | `process_stages` | Container `04` (Our Process), Admin Tab 5 | **Public Read (`is_active = true`) / Admin Write** |
| **6. Client Directory & Projects** | `clients`, `client_projects` | Container `03` (Our Work), Container `05` (Our Clients), Admin Tabs 3–4 | **Public Read (`is_active` & `is_published`) / Admin Write** |
| **7. Private Client Operations** | `client_profiles`, `project_timelines` | Studio Admin Tab 3 (Internal Onboarding & Schedules) | **Strictly Private (Admin-only — NEVER public)** |
| **8. Curated Client Highlights** | `client_public_highlights` | Container `05` (Our Clients public corridor), Admin Tab 3/Highlights | **Public Read (`is_public = true AND is_published = true`) / Admin Write** |
| **9. Studio Hub (Growth, Metrics, Achievements)** | `studio_reels`, `studio_metrics`, `achievement_videos` | Container `06` (Studio Hub), Admin Tabs 6–8 | **Public Read (`is_active` / `is_public` / `is_published`) / Admin Write** |
| **10. Social Links** | `social_links` | Container `07` (Connect With Us), Admin Tab 9 | **Public Read (`is_active = true`) / Admin Write** |

---

## 3. Hybrid Media & Media Manager Architecture

### 3.1 Supported Source Types (`media_assets.source_type`)

| `source_type` | `provider` | Storage / Playback Model | Required Fields | Disallowed Fields |
|---|---|---|---|---|
| `r2_upload` | `cloudflare_r2` | Uploaded via backend `@aws-sdk/client-s3` to bucket `salasar-studio-assets` | `bucket_name`, `object_key`, `original_filename`, `mime_type`, `size_bytes` | `source_url`, `embed_url`, `external_media_id` (`NULL`); `embed_metadata = '{}'` |
| `instagram_embed` | `instagram` | Official Instagram embedded Reel/Post player (never scraped, never copied to R2) | Validated HTTPS `source_url`, official `embed_url` (`.../embed/`), matching `external_media_id` (shortcode) | `public_url`, `bucket_name`, `object_key`, `original_filename`, `mime_type`, `size_bytes`, `etag`, `checksum_sha256` (`NULL`) |
| `youtube_embed` | `youtube` | Official YouTube embedded IFrame player (`youtube-nocookie.com/embed/<id>` / `youtube.com/embed/<id>`, never copied to R2) | Validated HTTPS `source_url`, official `/embed/<11-char-id>` `embed_url`, matching `external_media_id` | `public_url`, `bucket_name`, `object_key`, `original_filename`, `mime_type`, `size_bytes`, `etag`, `checksum_sha256` (`NULL`) |

### 3.2 Cloudflare R2 Prefix & Size Validation (`salasar-studio-assets`)

| `media_assets.category` | R2 Key Prefix | Allowed MIME Types | Max File Size | Default Visibility |
|---|---|---|---|---|
| `studio` | `studio/` | `image/png`, `image/jpeg`, `image/webp`, `image/svg+xml` | `10 MB` | `private` until published |
| `founder` | `founder/` | `image/png`, `image/jpeg`, `image/webp` | `10 MB` | `private` until published |
| `client-logos` | `client-logos/` | `image/png`, `image/jpeg`, `image/webp`, `image/svg+xml` | `10 MB` | `private` until published |
| `thumbnails` | `thumbnails/` | `image/png`, `image/jpeg`, `image/webp` | `10 MB` | `private` until published |
| `process-stages` | `process-stages/` | `image/png`, `image/jpeg`, `image/webp` | `10 MB` | `private` until published |
| `public-highlights` | `public-highlights/` | `video/mp4`, `video/webm`, `video/quicktime`, images | `10 MB` (img) / `100 MB` (vid) | `private` until approved |
| `growth-reels` | `growth-reels/` | `video/mp4`, `video/webm`, `video/quicktime` | `100 MB` | `private` until published |
| `client-projects` | `client-projects/` | `video/mp4`, `video/webm`, `video/quicktime`, images | `10 MB` (img) / `100 MB` (vid) | `private` until `is_published = true` |
| `achievements` | `achievements/` | `video/mp4`, `video/webm`, `video/quicktime` | `100 MB` | `private` until `is_published = true` |
| `milestone-media` | `milestone-media/` | `video/mp4`, `video/webm`, `video/quicktime`, images | `10 MB` (img) / `100 MB` (vid) | `private` (internal milestones) |

### 3.3 Canonical Media Pointer vs. Legacy `*_url` Compatibility Columns
- **Canonical Source of Truth:** Foreign key references (`*_media_id` / `media_asset_id` → `media_assets.id`) are canonical for all backend-managed uploads and embeds.
- **Backward Compatibility (`*_url` columns):** Existing portfolio tables (`studio_profile`, `clients`, `client_profiles`, `client_projects`, `process_stages`, `studio_reels`, `achievement_videos`) preserve their `*_url` columns so existing frontend hooks (`frontend/src/lib/data.ts`) and static `/assets/...` paths continue working without component rewrites.
- **Transition Maintenance Rule:** Whenever an admin assigns or updates a `*_media_id` on an entity via the backend API, the backend service synchronizes the corresponding `*_url` projection (`public_url` for public R2 uploads, or `embed_url`/`source_url` for embeds, or `NULL` if private) while also returning a rich nested `media` object (`{ id, sourceType, provider, publicUrl, embedUrl, sourceUrl, thumbnailUrl }`) for future frontend adoption.

### 3.4 Media Manager Backend Capabilities & Portfolio Embed Display Contract

When an administrator pastes an Instagram Reel URL or YouTube video URL into Studio Admin (or uploads a file to R2), the system enforces the following end-to-end contract (Phase 2 backend + frontend implementation):

1. **Automatic Platform Detection & Validation:**
   - Backend parser identifies `instagram_embed` vs. `youtube_embed` from the pasted URL, validates allowed HTTPS formats (Instagram `/reel/`, `/reels/`, `/p/`, `/tv/` including optional profile prefix; YouTube `watch?v=`, `youtu.be/`, `/shorts/`, `/embed/`), extracts `external_media_id`, derives the official `embed_url`, infers default `aspect_ratio` (`9:16` for Instagram Reels & YouTube Shorts, `16:9` for standard YouTube videos, `4:5` / `1:1` for posts), and rejects invalid URLs or raw `<iframe>` HTML.
2. **Embedded Player Display (Never Raw URL as Main Content):**
   - Portfolio containers (`Work`, `Clients`, `Studio Hub — Growth & Achievements`, and `client_public_highlights`) render the **actual interactive official embedded player** directly inside the portfolio experience rather than showing raw URLs as plain text or link-only cards.
   - Instagram Reels render via Instagram's official embed method (`https://www.instagram.com/{reel|p|tv}/{shortcode}/embed/`).
   - YouTube videos render via the official YouTube embedded IFrame player (`https://www.youtube-nocookie.com/embed/{videoId}` or `https://www.youtube.com/embed/{videoId}`).
3. **Responsive Framing Across Desktop, Tablet & Mobile:**
   - Embedded players wrap in responsive CSS aspect-ratio containers driven by `media_assets.aspect_ratio` (`9:16`, `16:9`, `4:5`, `1:1`) with viewport-safe max-width/max-height bounds so vertical Reels/Shorts and horizontal YouTube videos fit cleanly across desktop (`1440px`, `1024px`), tablet (`768px`), and mobile (`390px`) without clipping or horizontal scroll.
4. **Graceful Unavailable / Private / Deleted / Invalid Link Fallback:**
   - If an embed fails to load, is blocked by owner embed/privacy settings, is deleted/private, or fails URL validation, the player renders a clean, branded fallback state explaining the media is currently unavailable (with a safe outbound link only when the validated `source_url` exists) — never an empty broken frame or raw URL dump.
5. **Neon Persistence & Zero R2 Duplication:**
   - Neon stores `source_url`, `embed_url`, `external_media_id`, `aspect_ratio`, and structured `embed_metadata` (`jsonb`, e.g., `embed_type`, `author_name`, `oembed_title`, `availability_status`, `last_checked_at`).
   - **Never download, mirror, or copy Instagram/YouTube videos into Cloudflare R2** (`salasar-studio-assets` stores only original studio-uploaded files).
6. **Admin Media Manager Lifecycle:**
   - Supports pasting an Instagram Reel URL, pasting a YouTube URL, uploading an original file to R2, previewing supported media, assigning media via `*_media_id` to any portfolio container or Studio Hub section, setting `display_order`, and toggling `draft`/`published` (`status`) and `public`/`private` (`visibility`).

---

## 4. Schema-Only Migration & Role Separation Strategy

- **Schema-Only Initial Migration:** `database/migrations/001_initial_neon_schema.sql` contains pure PostgreSQL 18.7 DDL (18 tables, constraints, 21 indexes, `updated_at` triggers, and thumbnail cycle guard trigger). No seed rows, no default admin user, no `fallbackData.ts` import, and no seed SQL file are included. The database remains empty after migration until data is intentionally entered through the approved admin workflow.
- **Owner vs. Runtime Role Separation:**
  1. Neon owner / migration connection (`DATABASE_MIGRATION_URL`): runs `database/migrations/001_initial_neon_schema.sql` and `database/schema/001_neon_runtime_role_salasar_app.sql`.
  2. Runtime Express role (`salasar_app` via `DATABASE_URL`): least-privilege DML only (`SELECT`, `INSERT`, `UPDATE`, `DELETE` where required), zero DDL, zero database/schema ownership.
