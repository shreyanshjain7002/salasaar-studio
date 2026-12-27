# SALASAR Studio — Neon PostgreSQL Database Schema Specification

**Target Engine:** Neon PostgreSQL 18.7 (`neondb`)  
**Total Tables:** `18`  
**Proposed Migration:** `database/migrations/001_initial_neon_schema.sql` *(schema-only — zero seed data — NOT yet executed)*  
**Proposed Runtime Role Script:** `database/schema/001_neon_runtime_role_salasar_app.sql` *(NOT yet executed)*

All tables reside in the `public` schema, use UTC `timestamptz` timestamps, and automatically refresh `updated_at` via the `public.set_updated_at()` `BEFORE UPDATE` trigger.

---

## 1. Authentication & Authorization Module

### 1.1 `admin_users` *(Private — Admin Only)*
Application-owned allowlist of studio administrators. Replaces Supabase `auth.users` + `admin_users`. No default admin account is seeded.

| Column | Type | Null | Default | Constraints / Notes |
|---|---|---|---|---|
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |
| `email` | `text` | NOT NULL | — | `UNIQUE`, `CHECK (email = lower(btrim(email)) AND length(email) > 3)` |
| `full_name` | `text` | NOT NULL | — | `CHECK (length(btrim(full_name)) > 0)` |
| `password_hash` | `text` | NOT NULL | — | **Argon2id only** (`argon2` package): `CHECK (password_hash LIKE '$argon2id$%' AND length(password_hash) >= 60)` |
| `role` | `text` | NOT NULL | `'studio_admin'` | `CHECK (role IN ('super_admin', 'studio_admin'))` |
| `is_active` | `boolean` | NOT NULL | `true` | Deactivating immediately blocks authorization (fail-closed) |
| `failed_login_attempts` | `integer` | NOT NULL | `0` | `CHECK (failed_login_attempts >= 0)` |
| `locked_until` | `timestamptz` | NULL | `NULL` | Temporary brute-force lockout timestamp |
| `last_login_at` | `timestamptz` | NULL | `NULL` | Updated upon verified login |
| `created_at` | `timestamptz` | NOT NULL | `now()` | Record creation time |
| `updated_at` | `timestamptz` | NOT NULL | `now()` | Auto-updated via trigger |

### 1.2 `admin_sessions` *(Private — Admin Only)*
Server-side opaque session registry enabling instant logout, token rotation, and session revocation.

| Column | Type | Null | Default | Constraints / Notes |
|---|---|---|---|---|
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |
| `admin_user_id` | `uuid` | NOT NULL | — | `REFERENCES admin_users(id) ON DELETE CASCADE` |
| `token_hash` | `text` | NOT NULL | — | `UNIQUE`, `CHECK (token_hash ~ '^[a-f0-9]{64}$')`; SHA-256 hex digest of random token |
| `ip_address` | `inet` | NULL | `NULL` | Client IP recorded at issuance |
| `user_agent` | `text` | NULL | `NULL` | Client User-Agent string |
| `expires_at` | `timestamptz` | NOT NULL | — | `CHECK (expires_at > created_at)` |
| `revoked_at` | `timestamptz` | NULL | `NULL` | Non-null once logged out or revoked |
| `last_seen_at` | `timestamptz` | NOT NULL | `now()` | Updated on authenticated activity |
| `created_at` | `timestamptz` | NOT NULL | `now()` | Session creation time |

---

## 2. Hybrid Media Registry Module

### 2.1 `media_assets` *(Mixed Visibility — Controlled by `visibility` & `status`)*
Unified media registry supporting Cloudflare R2 uploads (`salasar-studio-assets`), official Instagram embeds, and official YouTube embeds.

| Column | Type | Null | Default | Constraints / Notes |
|---|---|---|---|---|
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |
| `source_type` | `text` | NOT NULL | `'r2_upload'` | `CHECK (source_type IN ('r2_upload', 'instagram_embed', 'youtube_embed'))` |
| `provider` | `text` | NOT NULL | `'cloudflare_r2'` | `CHECK (provider IN ('cloudflare_r2', 'instagram', 'youtube'))` |
| `category` | `text` | NOT NULL | — | `CHECK (category IN ('studio', 'founder', 'client-logos', 'client-projects', 'growth-reels', 'achievements', 'thumbnails', 'milestone-media', 'process-stages', 'public-highlights'))` |
| `title` | `text` | NULL | `NULL` | Optional descriptive Media Manager title |
| `source_url` | `text` | NULL | `NULL` | Original Instagram/YouTube URL (required for embeds; `NULL` for `r2_upload`) |
| `embed_url` | `text` | NULL | `NULL` | Backend-validated official Instagram/YouTube embed URL (`NULL` for `r2_upload`) |
| `external_media_id` | `text` | NULL | `NULL` | Extracted Instagram shortcode or 11-char YouTube video ID (`NULL` for `r2_upload`); verified to match `embed_url` |
| `aspect_ratio` | `text` | NULL | `NULL` | Responsive player ratio: `CHECK (aspect_ratio IS NULL OR aspect_ratio IN ('16:9', '9:16', '4:5', '1:1'))` |
| `embed_metadata` | `jsonb` | NOT NULL | `'{}'::jsonb` | Structured non-HTML embed metadata (`embed_type`, `author_name`, `oembed_title`, `availability_status`, `last_checked_at`); must be `'{}'` for `r2_upload` |
| `public_url` | `text` | NULL | `NULL` | Public CDN URL for public R2 uploads (`NULL` for private R2 objects and all embeds) |
| `bucket_name` | `text` | NULL | `NULL` | Required non-empty (`salasar-studio-assets`) for `r2_upload`; `NULL` for embeds |
| `object_key` | `text` | NULL | `NULL` | Required non-empty for `r2_upload`; `NULL` for embeds; partial unique `(bucket_name, object_key)` |
| `original_filename` | `text` | NULL | `NULL` | Required non-empty for `r2_upload` |
| `mime_type` | `text` | NULL | `NULL` | Required non-empty validated MIME type for `r2_upload` |
| `size_bytes` | `bigint` | NULL | `NULL` | `CHECK (size_bytes IS NULL OR size_bytes > 0)`; required for `r2_upload` (10 MB img / 100 MB vid backend limit) |
| `etag` | `text` | NULL | `NULL` | R2 ETag returned by `PutObjectCommand` / `HeadObjectCommand` |
| `checksum_sha256` | `text` | NULL | `NULL` | Optional integrity digest |
| `thumbnail_media_id` | `uuid` | NULL | `NULL` | Self-FK `REFERENCES media_assets(id) ON DELETE SET NULL`; `CHECK (thumbnail_media_id IS NULL OR thumbnail_media_id <> id)` |
| `visibility` | `text` | NOT NULL | `'private'` | `CHECK (visibility IN ('public', 'private'))` |
| `status` | `text` | NOT NULL | `'draft'` | `CHECK (status IN ('draft', 'published'))` |
| `display_order` | `integer` | NOT NULL | `0` | Media Manager ordering |
| `uploaded_by` | `uuid` | NULL | `NULL` | `REFERENCES admin_users(id) ON DELETE SET NULL` |
| `created_at` | `timestamptz` | NOT NULL | `now()` | Creation/upload timestamp |
| `updated_at` | `timestamptz` | NOT NULL | `now()` | Auto-updated via trigger |

**Source-Specific `CHECK` Constraints & Cycle Prevention:**
- `chk_media_assets_no_direct_self_thumb` + `trg_media_assets_prevent_thumbnail_cycle`: Prevents both direct self-reference (`A -> A`) and multi-hop thumbnail cycles (`A -> B -> ... -> A`).
- `chk_media_assets_r2_upload`: Requires `provider = 'cloudflare_r2'`, non-empty `bucket_name`, `object_key`, `original_filename`, `mime_type`, `size_bytes > 0`, and forbids all embed-only fields (`source_url IS NULL`, `embed_url IS NULL`, `external_media_id IS NULL`, `embed_metadata = '{}'::jsonb`).
- `chk_media_assets_instagram_embed`: Requires `provider = 'instagram'`, official HTTPS Instagram `source_url`, official `/embed/` `embed_url`, matching `external_media_id` shortcode, and forbids all 8 R2-specific fields (`public_url`, `bucket_name`, `object_key`, `original_filename`, `mime_type`, `size_bytes`, `etag`, `checksum_sha256` all `NULL`).
- `chk_media_assets_youtube_embed`: Requires `provider = 'youtube'`, official HTTPS YouTube `source_url`, official `/embed/<11-char-id>` `embed_url`, matching 11-char `external_media_id`, and forbids all 8 R2-specific fields (`NULL`).

---

## 3. Studio Identity, Contact & Settings Module

### 3.1 `studio_profile` *(Public Read / Admin Write — Singleton Row)*
Powers Container `01` (The Studio & Explore Our Story) and Admin Tab 1.

| Column | Type | Null | Default | Constraints / Notes |
|---|---|---|---|---|
| `id` | `integer` | NOT NULL | `1` | `PRIMARY KEY`, `CHECK (id = 1)` |
| `studio_name` | `text` | NOT NULL | `'SALASAR STUDIO'` | Official brand name |
| `founder_name` | `text` | NOT NULL | `'Hardik Sharda'` | Founder name |
| `tagline` | `text` | NOT NULL | `''` | Hero tagline |
| `intro` | `text` | NOT NULL | `''` | Studio intro copy |
| `philosophy` | `text` | NOT NULL | `''` | Studio philosophy statement |
| `experience` | `text` | NOT NULL | `''` | Experience label |
| `established` | `text` | NOT NULL | `''` | Establishment date label |
| `reach` | `text` | NOT NULL | `''` | Geographic reach label |
| `about_content` | `text` | NULL | `NULL` | Extended narrative copy |
| `story` | `text` | NULL | `NULL` | Explore Our Story narrative |
| `vision` | `text` | NULL | `NULL` | Studio vision statement |
| `mission` | `text` | NULL | `NULL` | Studio mission statement |
| `approach_difference` | `text` | NULL | `NULL` | Differentiator statement |
| `growth_commitment` | `text` | NULL | `NULL` | Client growth commitment |
| `contact_email` | `text` | NULL | `NULL` | Optional public contact email mirror |
| `contact_phone` | `text` | NULL | `NULL` | Optional public contact phone mirror |
| `founder_photo_url` | `text` | NULL | `NULL` | Legacy/compatibility URL projection |
| `founder_photo_media_id` | `uuid` | NULL | `NULL` | Canonical FK `REFERENCES media_assets(id) ON DELETE SET NULL` |
| `logo_url` | `text` | NULL | `NULL` | Legacy/compatibility URL projection |
| `logo_media_id` | `uuid` | NULL | `NULL` | Canonical FK `REFERENCES media_assets(id) ON DELETE SET NULL` |
| `updated_by` | `uuid` | NULL | `NULL` | `REFERENCES admin_users(id) ON DELETE SET NULL` |
| `updated_at` | `timestamptz` | NOT NULL | `now()` | Auto-updated via trigger |

### 3.2 `contact_details` *(Public Read / Admin Write — Singleton Row)*
Powers Container `07` (Connect With Us) and Admin Tab 1.

| Column | Type | Null | Default | Constraints / Notes |
|---|---|---|---|---|
| `id` | `integer` | NOT NULL | `1` | `PRIMARY KEY`, `CHECK (id = 1)` |
| `contact_name` | `text` | NOT NULL | `'Hardik Sharda'` | Primary contact name |
| `phone` | `text` | NOT NULL | `''` | Public phone number |
| `email` | `text` | NOT NULL | `''` | Public email |
| `whatsapp_url` | `text` | NULL | `NULL` | Optional WhatsApp direct URL |
| `updated_by` | `uuid` | NULL | `NULL` | `REFERENCES admin_users(id) ON DELETE SET NULL` |
| `updated_at` | `timestamptz` | NOT NULL | `now()` | Auto-updated via trigger |

### 3.3 `site_settings` *(Public Read where `is_public = true` / Admin Write)*
Key/value metadata store.

| Column | Type | Null | Default | Constraints / Notes |
|---|---|---|---|---|
| `key` | `text` | NOT NULL | — | `PRIMARY KEY`, `CHECK (length(btrim(key)) > 0)` |
| `value` | `text` | NULL | `NULL` | Setting value |
| `is_public` | `boolean` | NOT NULL | `true` | Controls public API exposure |
| `updated_by` | `uuid` | NULL | `NULL` | `REFERENCES admin_users(id) ON DELETE SET NULL` |
| `updated_at` | `timestamptz` | NOT NULL | `now()` | Auto-updated via trigger |

---

## 4. Studio Services Module

### 4.1 `service_categories` *(Public Read / Admin Write)*
| Column | Type | Null | Default | Constraints / Notes |
|---|---|---|---|---|
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |
| `name` | `text` | NOT NULL | — | `UNIQUE`, `CHECK (length(btrim(name)) > 0)` |
| `display_order` | `integer` | NOT NULL | `0` | Ascending display sort |
| `created_at` | `timestamptz` | NOT NULL | `now()` | — |
| `updated_at` | `timestamptz` | NOT NULL | `now()` | Auto-updated via trigger |

### 4.2 `services` *(Public Read where `is_active = true` / Admin Write)*
| Column | Type | Null | Default | Constraints / Notes |
|---|---|---|---|---|
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |
| `category_id` | `uuid` | NOT NULL | — | `REFERENCES service_categories(id) ON DELETE RESTRICT` |
| `name` | `text` | NOT NULL | — | `UNIQUE (category_id, name)`, `CHECK (length(btrim(name)) > 0)` |
| `description` | `text` | NULL | `NULL` | Optional service detail copy |
| `icon` | `text` | NULL | `NULL` | Lucide icon identifier |
| `display_order` | `integer` | NOT NULL | `0` | Sort order within category |
| `is_active` | `boolean` | NOT NULL | `true` | Public visibility gate |
| `created_at` | `timestamptz` | NOT NULL | `now()` | — |
| `updated_at` | `timestamptz` | NOT NULL | `now()` | Auto-updated via trigger |

---

## 5. Project / Process Stages Module

### 5.1 `process_stages` *(Public Read where `is_active = true` / Admin Write)*
| Column | Type | Null | Default | Constraints / Notes |
|---|---|---|---|---|
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |
| `stage_number` | `integer` | NOT NULL | — | `UNIQUE`, `CHECK (stage_number > 0)` |
| `title` | `text` | NOT NULL | — | `CHECK (length(btrim(title)) > 0)` |
| `description` | `text` | NULL | `NULL` | Stage narrative |
| `image_url` | `text` | NULL | `NULL` | Legacy/compatibility URL projection |
| `image_media_id` | `uuid` | NULL | `NULL` | Canonical FK `REFERENCES media_assets(id) ON DELETE SET NULL` |
| `display_order` | `integer` | NOT NULL | `0` | Ascending order |
| `is_active` | `boolean` | NOT NULL | `true` | Public visibility gate |
| `created_at` | `timestamptz` | NOT NULL | `now()` | — |
| `updated_at` | `timestamptz` | NOT NULL | `now()` | Auto-updated via trigger |

---

## 6. Clients, Private Profiles/Timelines, Projects & Public Highlights Module

### 6.1 `clients` *(Public Read where `is_active = true` / Admin Write)*
| Column | Type | Null | Default | Constraints / Notes |
|---|---|---|---|---|
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |
| `name` | `text` | NOT NULL | — | `CHECK (length(btrim(name)) > 0)` |
| `slug` | `text` | NOT NULL | — | `UNIQUE`, `CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$')` |
| `logo_url` | `text` | NULL | `NULL` | Legacy/compatibility URL projection |
| `logo_media_id` | `uuid` | NULL | `NULL` | Canonical FK `REFERENCES media_assets(id) ON DELETE SET NULL` |
| `industry` | `text` | NULL | `NULL` | Optional industry label |
| `start_date` | `date` | NULL | `NULL` | Optional public partnership start date |
| `description` | `text` | NULL | `NULL` | Optional client summary |
| `is_open` | `boolean` | NOT NULL | `true` | Controls whether 3D deck container opens |
| `display_order` | `integer` | NOT NULL | `0` | Display slot order |
| `is_active` | `boolean` | NOT NULL | `true` | Public visibility gate |
| `created_at` | `timestamptz` | NOT NULL | `now()` | — |
| `updated_at` | `timestamptz` | NOT NULL | `now()` | Auto-updated via trigger |

### 6.2 `client_profiles` *(Strictly Private — Admin Only)*
Internal onboarding dates, private social metrics, and first-project reference. **Never joined or exposed by public APIs.**

| Column | Type | Null | Default | Constraints / Notes |
|---|---|---|---|---|
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |
| `client_id` | `uuid` | NOT NULL | — | `UNIQUE`, `REFERENCES clients(id) ON DELETE CASCADE` |
| `onboarding_date` | `date` | NULL | `NULL` | Internal onboarding date (private) |
| `first_project_video_url` | `text` | NULL | `NULL` | Legacy/compatibility URL |
| `first_project_video_media_id` | `uuid` | NULL | `NULL` | Canonical FK `REFERENCES media_assets(id) ON DELETE SET NULL` |
| `video_thumbnail_url` | `text` | NULL | `NULL` | Legacy/compatibility URL |
| `video_thumbnail_media_id` | `uuid` | NULL | `NULL` | Canonical FK `REFERENCES media_assets(id) ON DELETE SET NULL` |
| `social_stats` | `jsonb` | NOT NULL | `'{}'::jsonb` | Private internal social stats; `CHECK (jsonb_typeof(social_stats) = 'object')` |
| `social_stats_updated_at` | `timestamptz` | NULL | `NULL` | Last refresh timestamp |
| `created_at` | `timestamptz` | NOT NULL | `now()` | — |
| `updated_at` | `timestamptz` | NOT NULL | `now()` | Auto-updated via trigger |

### 6.3 `client_projects` *(Public Read ONLY where `is_published = true` AND parent `clients.is_active = true`)*
| Column | Type | Null | Default | Constraints / Notes |
|---|---|---|---|---|
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY`; `UNIQUE (id, client_id)` for composite FK integrity |
| `client_id` | `uuid` | NOT NULL | — | `REFERENCES clients(id) ON DELETE CASCADE` |
| `current_stage_id` | `uuid` | NULL | `NULL` | `REFERENCES process_stages(id) ON DELETE SET NULL` |
| `project_name` | `text` | NOT NULL | — | `CHECK (length(btrim(project_name)) > 0)` |
| `project_description` | `text` | NULL | `NULL` | Project overview |
| `first_video_url` | `text` | NULL | `NULL` | Legacy/compatibility URL projection |
| `video_media_id` | `uuid` | NULL | `NULL` | Canonical FK `REFERENCES media_assets(id) ON DELETE SET NULL` |
| `thumbnail_url` | `text` | NULL | `NULL` | Legacy/compatibility URL projection |
| `thumbnail_media_id` | `uuid` | NULL | `NULL` | Canonical FK `REFERENCES media_assets(id) ON DELETE SET NULL` |
| `platform` | `text` | NULL | `NULL` | Distribution platform |
| `published_at` | `date` | NULL | `NULL` | Publication date |
| `is_published` | `boolean` | NOT NULL | `false` | **Fail-closed default (`false`)** |
| `created_at` | `timestamptz` | NOT NULL | `now()` | — |
| `updated_at` | `timestamptz` | NOT NULL | `now()` | Auto-updated via trigger |

### 6.4 `project_timelines` *(Strictly Private — Admin Only)*
Internal delivery milestones. **Never joined or exposed by public APIs.**

| Column | Type | Null | Default | Constraints / Notes |
|---|---|---|---|---|
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |
| `client_id` | `uuid` | NOT NULL | — | `REFERENCES clients(id) ON DELETE CASCADE` |
| `project_id` | `uuid` | NULL | `NULL` | `REFERENCES client_projects(id) ON DELETE SET NULL` |
| `stage_id` | `uuid` | NULL | `NULL` | `REFERENCES process_stages(id) ON DELETE SET NULL` |
| `milestone_date` | `date` | NULL | `NULL` | Internal milestone date (private) |
| `title` | `text` | NOT NULL | — | `CHECK (length(btrim(title)) > 0)` |
| `description` | `text` | NULL | `NULL` | Internal milestone notes |
| `display_order` | `integer` | NOT NULL | `0` | Sort order per client |
| `created_at` | `timestamptz` | NOT NULL | `now()` | — |
| `updated_at` | `timestamptz` | NOT NULL | `now()` | Auto-updated via trigger |

### 6.5 `client_public_highlights` *(Curated Public Showcase — Container 05)*
Explicitly administrator-approved public showcase items for Container 05. Never auto-copied from `client_profiles` or `project_timelines`.

| Column | Type | Null | Default | Constraints / Notes |
|---|---|---|---|---|
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |
| `client_id` | `uuid` | NOT NULL | — | `REFERENCES clients(id) ON DELETE CASCADE` |
| `client_project_id` | `uuid` | NULL | `NULL` | Composite FK `(client_project_id, client_id) REFERENCES client_projects(id, client_id) ON DELETE SET NULL (client_project_id)` — enforces same-client ownership |
| `process_stage_id` | `uuid` | NULL | `NULL` | `REFERENCES process_stages(id) ON DELETE SET NULL` |
| `title` | `text` | NOT NULL | — | `CHECK (length(btrim(title)) > 0)` |
| `description` | `text` | NULL | `NULL` | Curated public highlight copy |
| `highlight_type` | `text` | NOT NULL | `'milestone'` | `CHECK (highlight_type IN ('milestone', 'campaign', 'reel', 'case_study', 'launch', 'award', 'other'))` |
| `display_date` | `date` | NULL | `NULL` | Optional public-facing showcase date (never private onboarding date) |
| `media_asset_id` | `uuid` | NULL | `NULL` | `REFERENCES media_assets(id) ON DELETE SET NULL` |
| `thumbnail_media_id` | `uuid` | NULL | `NULL` | `REFERENCES media_assets(id) ON DELETE SET NULL` |
| `display_order` | `integer` | NOT NULL | `0` | Display sort order per client |
| `is_public` | `boolean` | NOT NULL | `false` | **Fail-closed default (`false`)**; must be `true` for public API |
| `is_published` | `boolean` | NOT NULL | `false` | **Fail-closed default (`false`)**; must be `true` for public API |
| `created_by` | `uuid` | NULL | `NULL` | `REFERENCES admin_users(id) ON DELETE SET NULL` |
| `created_at` | `timestamptz` | NOT NULL | `now()` | — |
| `updated_at` | `timestamptz` | NOT NULL | `now()` | Auto-updated via trigger |

---

## 7. Studio Hub Module (Growth Reels, Analytics Metrics & Achievements)

### 7.1 `studio_reels` *(Public Read where `is_active = true` / Admin Write)*
| Column | Type | Null | Default | Constraints / Notes |
|---|---|---|---|---|
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |
| `title` | `text` | NOT NULL | — | `CHECK (length(btrim(title)) > 0)` |
| `description` | `text` | NULL | `NULL` | Reel description |
| `project_reference` | `text` | NULL | `NULL` | Associated project label |
| `thumbnail_url` | `text` | NULL | `NULL` | Legacy/compatibility URL projection |
| `thumbnail_media_id` | `uuid` | NULL | `NULL` | Canonical FK `REFERENCES media_assets(id) ON DELETE SET NULL` |
| `video_url` | `text` | NULL | `NULL` | Legacy/compatibility URL projection |
| `video_media_id` | `uuid` | NULL | `NULL` | Canonical FK `REFERENCES media_assets(id) ON DELETE SET NULL` |
| `display_order` | `integer` | NOT NULL | `0` | Ascending order |
| `is_active` | `boolean` | NOT NULL | `true` | Public visibility gate |
| `created_at` | `timestamptz` | NOT NULL | `now()` | — |
| `updated_at` | `timestamptz` | NOT NULL | `now()` | Auto-updated via trigger |

### 7.2 `studio_metrics` *(Public Read where `is_public = true` / Admin Write)*
| Column | Type | Null | Default | Constraints / Notes |
|---|---|---|---|---|
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |
| `label` | `text` | NOT NULL | — | `CHECK (length(btrim(label)) > 0)` |
| `value` | `text` | NOT NULL | — | `CHECK (length(btrim(value)) > 0)` |
| `unit` | `text` | NULL | `NULL` | Optional unit |
| `period` | `text` | NULL | `NULL` | Optional reporting period |
| `description` | `text` | NULL | `NULL` | Supporting context |
| `display_order` | `integer` | NOT NULL | `0` | Ascending display order |
| `is_public` | `boolean` | NOT NULL | `true` | Internal KPIs (`false`) remain admin-only |
| `created_at` | `timestamptz` | NOT NULL | `now()` | — |
| `updated_at` | `timestamptz` | NOT NULL | `now()` | Auto-updated via trigger |

### 7.3 `achievement_videos` *(Public Read where `is_published = true` / Admin Write)*
| Column | Type | Null | Default | Constraints / Notes |
|---|---|---|---|---|
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |
| `client_id` | `uuid` | NULL | `NULL` | `REFERENCES clients(id) ON DELETE SET NULL` |
| `project_id` | `uuid` | NULL | `NULL` | `REFERENCES client_projects(id) ON DELETE SET NULL` + composite FK `(project_id, client_id) REFERENCES client_projects(id, client_id) ON DELETE SET NULL (project_id)` enforcing same-client integrity when both are non-null |
| `campaign_name` | `text` | NULL | `NULL` | Optional campaign label |
| `title` | `text` | NOT NULL | — | `CHECK (length(btrim(title)) > 0)` |
| `thumbnail_url` | `text` | NULL | `NULL` | Legacy/compatibility URL projection |
| `thumbnail_media_id` | `uuid` | NULL | `NULL` | Canonical FK `REFERENCES media_assets(id) ON DELETE SET NULL` |
| `video_url` | `text` | NULL | `NULL` | Legacy/compatibility URL projection |
| `video_media_id` | `uuid` | NULL | `NULL` | Canonical FK `REFERENCES media_assets(id) ON DELETE SET NULL` |
| `platform` | `text` | NULL | `NULL` | Platform |
| `total_views` | `bigint` | NOT NULL | `0` | `CHECK (total_views >= 0)`; drives Top-3 ranking |
| `reach` | `bigint` | NULL | `NULL` | `CHECK (reach IS NULL OR reach >= 0)` |
| `is_published` | `boolean` | NOT NULL | `false` | **Fail-closed default (`false`)** |
| `created_at` | `timestamptz` | NOT NULL | `now()` | — |
| `updated_at` | `timestamptz` | NOT NULL | `now()` | Auto-updated via trigger |

---

## 8. Social Links Module

### 8.1 `social_links` *(Public Read where `is_active = true` / Admin Write)*
| Column | Type | Null | Default | Constraints / Notes |
|---|---|---|---|---|
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |
| `platform` | `text` | NOT NULL | — | `UNIQUE`, `CHECK (platform = lower(btrim(platform)) AND length(platform) > 0)` |
| `label` | `text` | NOT NULL | — | `CHECK (length(btrim(label)) > 0)` |
| `url` | `text` | NULL | `NULL` | External profile URL (nullable when pending) |
| `icon` | `text` | NULL | `NULL` | Icon identifier |
| `display_order` | `integer` | NOT NULL | `0` | Ascending order |
| `is_active` | `boolean` | NOT NULL | `true` | Public visibility gate |
| `created_at` | `timestamptz` | NOT NULL | `now()` | — |
| `updated_at` | `timestamptz` | NOT NULL | `now()` | Auto-updated via trigger |
