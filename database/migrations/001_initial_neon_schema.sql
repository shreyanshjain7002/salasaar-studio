-- ============================================================================
-- SALASAR STUDIO — PROPOSED INITIAL NEON POSTGRESQL 18.7 SCHEMA MIGRATION
-- File: database/migrations/001_initial_neon_schema.sql
--
-- STATUS: PROPOSED SCHEMA-ONLY MIGRATION — DO NOT EXECUTE WITHOUT APPROVAL.
--
-- Confirmed Architecture Decisions Implemented:
--   1. Container 05 Curated Public Showcase: separate `client_public_highlights`
--      table; `client_profiles` and `project_timelines` remain strictly private.
--   2. Authentication: Argon2id only (`$argon2id$...` enforced on `admin_users`).
--   3. Schema-Only: ZERO seed INSERT statements, ZERO default admin records.
--   4. Least-Privilege Runtime Role: run this migration under the Neon owner /
--      migration role, then apply `database/schema/001_neon_runtime_role_salasar_app.sql`
--      so the Express runtime uses `salasar_app` without DDL privileges.
--   5. Hybrid Media Registry: `media_assets` supports `r2_upload` (Cloudflare R2
--      bucket `salasar-studio-assets`), `instagram_embed`, and `youtube_embed`
--      with source-specific CHECK constraints.
--
-- Compatibility:
--   - Target Engine: Neon Serverless PostgreSQL 18.7 (neondb)
--   - Uses native PostgreSQL gen_random_uuid() (no superuser extensions needed)
--   - Zero Supabase dependencies (no auth.*, storage.*, anon, or authenticated)
-- ============================================================================

BEGIN;

-- ============================================================================
-- 0. Shared updated_at trigger function
-- ============================================================================
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- 1. Admin Authentication & Session Management (PRIVATE — ADMIN ONLY)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.admin_users (
  id                    uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  email                 text        NOT NULL UNIQUE
                                    CHECK (email = lower(btrim(email)) AND length(email) > 3),
  full_name             text        NOT NULL
                                    CHECK (length(btrim(full_name)) > 0),
  -- Argon2id encoded PHC hash only (generated via Node.js `argon2` package)
  password_hash         text        NOT NULL
                                    CHECK (
                                      password_hash LIKE '$argon2id$%'
                                      AND length(password_hash) >= 60
                                    ),
  role                  text        NOT NULL DEFAULT 'studio_admin'
                                    CHECK (role IN ('super_admin', 'studio_admin')),
  is_active             boolean     NOT NULL DEFAULT true,
  failed_login_attempts integer     NOT NULL DEFAULT 0
                                    CHECK (failed_login_attempts >= 0),
  locked_until          timestamptz,
  last_login_at         timestamptz,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.admin_sessions (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id uuid        NOT NULL REFERENCES public.admin_users(id) ON DELETE CASCADE,
  -- SHA-256 hex digest of cryptographically random opaque session token
  token_hash    text        NOT NULL UNIQUE
                            CHECK (token_hash ~ '^[a-f0-9]{64}$'),
  ip_address    inet,
  user_agent    text,
  expires_at    timestamptz NOT NULL,
  revoked_at    timestamptz,
  last_seen_at  timestamptz NOT NULL DEFAULT now(),
  created_at    timestamptz NOT NULL DEFAULT now(),
  CHECK (expires_at > created_at)
);

-- ============================================================================
-- 2. Hybrid Media Asset Registry (Cloudflare R2 + Instagram/YouTube Embeds)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.media_assets (
  id                 uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  source_type        text        NOT NULL DEFAULT 'r2_upload'
                                 CHECK (
                                   source_type IN (
                                     'r2_upload',
                                     'instagram_embed',
                                     'youtube_embed'
                                   )
                                 ),
  provider           text        NOT NULL DEFAULT 'cloudflare_r2'
                                 CHECK (
                                   provider IN (
                                     'cloudflare_r2',
                                     'instagram',
                                     'youtube'
                                   )
                                 ),
  category           text        NOT NULL
                                 CHECK (
                                   category IN (
                                     'studio',
                                     'founder',
                                     'client-logos',
                                     'client-projects',
                                     'growth-reels',
                                     'achievements',
                                     'thumbnails',
                                     'milestone-media',
                                     'process-stages',
                                     'public-highlights'
                                   )
                                 ),
  title              text,
  source_url         text,
  embed_url          text,
  external_media_id  text,
  aspect_ratio       text        CHECK (
                                   aspect_ratio IS NULL
                                   OR aspect_ratio IN ('16:9', '9:16', '4:5', '1:1')
                                 ),
  embed_metadata     jsonb       NOT NULL DEFAULT '{}'::jsonb
                                 CHECK (jsonb_typeof(embed_metadata) = 'object'),
  public_url         text,
  bucket_name        text,
  object_key         text,
  original_filename  text,
  mime_type          text,
  size_bytes         bigint      CHECK (size_bytes IS NULL OR size_bytes > 0),
  etag               text,
  checksum_sha256    text,
  thumbnail_media_id uuid        REFERENCES public.media_assets(id) ON DELETE SET NULL,
  visibility         text        NOT NULL DEFAULT 'private'
                                 CHECK (visibility IN ('public', 'private')),
  status             text        NOT NULL DEFAULT 'draft'
                                 CHECK (status IN ('draft', 'published')),
  display_order      integer     NOT NULL DEFAULT 0,
  uploaded_by        uuid        REFERENCES public.admin_users(id) ON DELETE SET NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),

  -- Prevent direct self-reference (A -> A); multi-hop cycles (A -> B -> ... -> A)
  -- are additionally guarded by BEFORE INSERT OR UPDATE trigger trg_media_assets_prevent_thumbnail_cycle.
  CONSTRAINT chk_media_assets_no_direct_self_thumb
    CHECK (thumbnail_media_id IS NULL OR thumbnail_media_id <> id),

  -- R2 uploads: require R2 object metadata; forbid embed-only fields (source_url, embed_url, external_media_id, embed_metadata)
  CONSTRAINT chk_media_assets_r2_upload
    CHECK (
      source_type <> 'r2_upload'
      OR (
        provider = 'cloudflare_r2'
        AND bucket_name IS NOT NULL AND length(btrim(bucket_name)) > 0
        AND object_key IS NOT NULL AND length(btrim(object_key)) > 0
        AND original_filename IS NOT NULL AND length(btrim(original_filename)) > 0
        AND mime_type IS NOT NULL AND length(btrim(mime_type)) > 0
        AND size_bytes IS NOT NULL AND size_bytes > 0
        AND source_url IS NULL
        AND embed_url IS NULL
        AND external_media_id IS NULL
        AND embed_metadata = '{}'::jsonb
      )
    ),

  -- Instagram embeds: require official HTTPS Instagram source_url, embed_url & matching shortcode; forbid all R2-specific fields
  CONSTRAINT chk_media_assets_instagram_embed
    CHECK (
      source_type <> 'instagram_embed'
      OR (
        provider = 'instagram'
        AND source_url IS NOT NULL
        AND source_url ~* '^https://(www\.)?instagram\.com/([A-Za-z0-9._]+/)?(reel|reels|p|tv)/[A-Za-z0-9_-]+/?(\?.*)?$'
        AND embed_url IS NOT NULL
        AND embed_url ~* '^https://(www\.)?instagram\.com/(reel|p|tv)/[A-Za-z0-9_-]+/embed(/captioned)?/?(\?.*)?$'
        AND external_media_id IS NOT NULL
        AND external_media_id ~ '^[A-Za-z0-9_-]+$'
        AND split_part(split_part(embed_url, '/embed', 1), '/', 5) = external_media_id
        AND public_url IS NULL
        AND bucket_name IS NULL
        AND object_key IS NULL
        AND original_filename IS NULL
        AND mime_type IS NULL
        AND size_bytes IS NULL
        AND etag IS NULL
        AND checksum_sha256 IS NULL
      )
    ),

  -- YouTube embeds: require official HTTPS YouTube video URL (watch, shorts, live, embed, or youtu.be)
  -- with strict 11-char video ID extraction and exact equality across source_url, external_media_id,
  -- and embed_url; forbid duplicate `v=` query parameters, arbitrary YouTube paths, and all R2 fields.
  -- Compatible with backend/src/utils/embedParser.js canonicalization
  -- (`https://www.youtube.com/watch?v=<id>` and `https://www.youtube.com/shorts/<id>`).
  CONSTRAINT chk_media_assets_youtube_embed
    CHECK (
      source_type <> 'youtube_embed'
      OR (
        provider = 'youtube'
        AND source_url IS NOT NULL
        AND embed_url IS NOT NULL
        AND external_media_id IS NOT NULL
        AND external_media_id ~ '^[A-Za-z0-9_-]{11}$'
        AND source_url !~* '[?&]v=[^&]*&(?:[^#]*&)?v='
        AND COALESCE(
          substring(source_url FROM '(?i)^https://(?:www\.|m\.)?youtube\.com/watch\?(?:[^[:space:]<>"''#]*?&)?v=([A-Za-z0-9_-]{11})(?:&[^[:space:]<>"''#]*)?$'),
          substring(source_url FROM '(?i)^https://(?:www\.|m\.)?youtube\.com/(?:shorts|live)/([A-Za-z0-9_-]{11})/?(?:\?[^[:space:]<>"''#]*)?$'),
          substring(source_url FROM '(?i)^https://(?:www\.|m\.)?(?:youtube\.com|youtube-nocookie\.com)/embed/([A-Za-z0-9_-]{11})/?(?:\?[^[:space:]<>"''#]*)?$'),
          substring(source_url FROM '(?i)^https://(?:www\.)?youtu\.be/([A-Za-z0-9_-]{11})/?(?:\?[^[:space:]<>"''#]*)?$'),
          ''
        ) = external_media_id
        AND COALESCE(
          substring(embed_url FROM '(?i)^https://(?:www\.)?(?:youtube\.com|youtube-nocookie\.com)/embed/([A-Za-z0-9_-]{11})(?:\?[^[:space:]<>"''#]*)?$'),
          ''
        ) = external_media_id
        AND public_url IS NULL
        AND bucket_name IS NULL
        AND object_key IS NULL
        AND original_filename IS NULL
        AND mime_type IS NULL
        AND size_bytes IS NULL
        AND etag IS NULL
        AND checksum_sha256 IS NULL
      )
    )
);

-- Guard against multi-hop thumbnail reference cycles (A -> B -> ... -> A) on media_assets.
-- Runs as SECURITY INVOKER using caller's SELECT privilege on public.media_assets.
-- Bounded to depth < 32 and performs read-only traversal (no recursive trigger writes).
--
-- CONCURRENCY LIMITATION (PostgreSQL MVCC):
-- Under default READ COMMITTED (or REPEATABLE READ) isolation, two concurrent transactions
-- cross-updating different rows before commit (e.g., Tx1 sets A.thumbnail_media_id = B while
-- Tx2 sets B.thumbnail_media_id = A) evaluate snapshots that cannot yet observe each other's
-- uncommitted writes. To eliminate cross-link cycles without introducing blocking table locks
-- or unsafe recursive triggers, the Express backend additionally enforces leaf-only thumbnail
-- references: `thumbnail_media_id` may ONLY reference an uploaded image asset with
-- `source_type = 'r2_upload'`, `category = 'thumbnails'`, `mime_type LIKE 'image/%'`, and
-- `thumbnail_media_id IS NULL`, and thumbnail assets themselves cannot reference thumbnails.
CREATE OR REPLACE FUNCTION public.prevent_media_thumbnail_cycle()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  cycle_found boolean;
BEGIN
  IF NEW.thumbnail_media_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.thumbnail_media_id = NEW.id THEN
    RAISE EXCEPTION 'media_assets.thumbnail_media_id cannot reference the same row (%).', NEW.id
      USING ERRCODE = '23514';
  END IF;

  WITH RECURSIVE chain(node_id, depth) AS (
    SELECT m.thumbnail_media_id, 1
    FROM public.media_assets m
    WHERE m.id = NEW.thumbnail_media_id
    UNION ALL
    SELECT m.thumbnail_media_id, c.depth + 1
    FROM public.media_assets m
    INNER JOIN chain c ON m.id = c.node_id
    WHERE c.node_id IS NOT NULL
      AND c.node_id <> NEW.id
      AND c.depth < 32
  )
  SELECT EXISTS (
    SELECT 1 FROM chain WHERE node_id = NEW.id
  ) INTO cycle_found;

  IF cycle_found THEN
    RAISE EXCEPTION 'Circular thumbnail_media_id reference detected for media_assets row %.', NEW.id
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_media_assets_prevent_thumbnail_cycle ON public.media_assets;
CREATE TRIGGER trg_media_assets_prevent_thumbnail_cycle
  BEFORE INSERT OR UPDATE OF thumbnail_media_id
  ON public.media_assets
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_media_thumbnail_cycle();

-- ============================================================================
-- 3. Studio Identity, Contact Details & Site Settings (Containers 01 & 07)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.studio_profile (
  id                     integer     PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  studio_name            text        NOT NULL DEFAULT 'SALASAR STUDIO',
  founder_name           text        NOT NULL DEFAULT 'Hardik Sharda',
  tagline                text        NOT NULL DEFAULT '',
  intro                  text        NOT NULL DEFAULT '',
  philosophy             text        NOT NULL DEFAULT '',
  experience             text        NOT NULL DEFAULT '',
  established            text        NOT NULL DEFAULT '',
  reach                  text        NOT NULL DEFAULT '',
  about_content          text,
  story                  text,
  vision                 text,
  mission                text,
  approach_difference    text,
  growth_commitment      text,
  contact_email          text,
  contact_phone          text,
  founder_photo_url      text,
  founder_photo_media_id uuid        REFERENCES public.media_assets(id) ON DELETE SET NULL,
  logo_url               text,
  logo_media_id          uuid        REFERENCES public.media_assets(id) ON DELETE SET NULL,
  updated_by             uuid        REFERENCES public.admin_users(id) ON DELETE SET NULL,
  updated_at             timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.contact_details (
  id           integer     PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  contact_name text        NOT NULL DEFAULT 'Hardik Sharda',
  phone        text        NOT NULL DEFAULT '',
  email        text        NOT NULL DEFAULT '',
  whatsapp_url text,
  updated_by   uuid        REFERENCES public.admin_users(id) ON DELETE SET NULL,
  updated_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.site_settings (
  key        text        PRIMARY KEY CHECK (length(btrim(key)) > 0),
  value      text,
  is_public  boolean     NOT NULL DEFAULT true,
  updated_by uuid        REFERENCES public.admin_users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- 4. Studio Services (Container 02 — 5 Categories / 24 Services)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.service_categories (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  name          text        NOT NULL UNIQUE
                            CHECK (length(btrim(name)) > 0),
  display_order integer     NOT NULL DEFAULT 0,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.services (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id   uuid        NOT NULL REFERENCES public.service_categories(id) ON DELETE RESTRICT,
  name          text        NOT NULL
                            CHECK (length(btrim(name)) > 0),
  description   text,
  icon          text,
  display_order integer     NOT NULL DEFAULT 0,
  is_active     boolean     NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (category_id, name)
);

-- ============================================================================
-- 5. Process / Project Stages (Container 04 — 5 Workflow Islands)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.process_stages (
  id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  stage_number   integer     NOT NULL UNIQUE CHECK (stage_number > 0),
  title          text        NOT NULL CHECK (length(btrim(title)) > 0),
  description    text,
  image_url      text,
  image_media_id uuid        REFERENCES public.media_assets(id) ON DELETE SET NULL,
  display_order  integer     NOT NULL DEFAULT 0,
  is_active      boolean     NOT NULL DEFAULT true,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- 6. Clients, Private Profiles/Timelines, Projects & Curated Public Highlights
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.clients (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  name          text        NOT NULL CHECK (length(btrim(name)) > 0),
  slug          text        NOT NULL UNIQUE
                            CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  logo_url      text,
  logo_media_id uuid        REFERENCES public.media_assets(id) ON DELETE SET NULL,
  industry      text,
  start_date    date,
  description   text,
  is_open       boolean     NOT NULL DEFAULT true,
  display_order integer     NOT NULL DEFAULT 0,
  is_active     boolean     NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

-- PRIVATE (ADMIN-ONLY): Internal client onboarding & social metrics
CREATE TABLE IF NOT EXISTS public.client_profiles (
  id                           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id                    uuid        NOT NULL UNIQUE
                                           REFERENCES public.clients(id) ON DELETE CASCADE,
  onboarding_date              date,
  first_project_video_url      text,
  first_project_video_media_id uuid        REFERENCES public.media_assets(id) ON DELETE SET NULL,
  video_thumbnail_url          text,
  video_thumbnail_media_id     uuid        REFERENCES public.media_assets(id) ON DELETE SET NULL,
  social_stats                 jsonb       NOT NULL DEFAULT '{}'::jsonb
                                           CHECK (jsonb_typeof(social_stats) = 'object'),
  social_stats_updated_at      timestamptz,
  created_at                   timestamptz NOT NULL DEFAULT now(),
  updated_at                   timestamptz NOT NULL DEFAULT now()
);

-- Publicly visible ONLY when is_published = true AND parent client is_active = true
CREATE TABLE IF NOT EXISTS public.client_projects (
  id                  uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id           uuid        NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  current_stage_id    uuid        REFERENCES public.process_stages(id) ON DELETE SET NULL,
  project_name        text        NOT NULL CHECK (length(btrim(project_name)) > 0),
  project_description text,
  first_video_url     text,
  video_media_id      uuid        REFERENCES public.media_assets(id) ON DELETE SET NULL,
  thumbnail_url       text,
  thumbnail_media_id  uuid        REFERENCES public.media_assets(id) ON DELETE SET NULL,
  platform            text,
  published_at        date,
  is_published        boolean     NOT NULL DEFAULT false,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  -- Supports same-client composite FK enforcement from client_public_highlights and achievement_videos
  UNIQUE (id, client_id)
);

-- PRIVATE (ADMIN-ONLY): Internal client/project delivery milestones
CREATE TABLE IF NOT EXISTS public.project_timelines (
  id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id      uuid        NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  project_id     uuid        REFERENCES public.client_projects(id) ON DELETE SET NULL,
  stage_id       uuid        REFERENCES public.process_stages(id) ON DELETE SET NULL,
  milestone_date date,
  title          text        NOT NULL CHECK (length(btrim(title)) > 0),
  description    text,
  display_order  integer     NOT NULL DEFAULT 0,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

-- CURATED PUBLIC SHOWCASE (Container 05): Admin-approved public client highlights only.
-- Never auto-populated from private `client_profiles` or `project_timelines`.
CREATE TABLE IF NOT EXISTS public.client_public_highlights (
  id                 uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id          uuid        NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  client_project_id  uuid,
  process_stage_id   uuid        REFERENCES public.process_stages(id) ON DELETE SET NULL,
  title              text        NOT NULL CHECK (length(btrim(title)) > 0),
  description        text,
  highlight_type     text        NOT NULL DEFAULT 'milestone'
                                 CHECK (
                                   highlight_type IN (
                                     'milestone',
                                     'campaign',
                                     'reel',
                                     'case_study',
                                     'launch',
                                     'award',
                                     'other'
                                   )
                                 ),
  display_date       date,
  media_asset_id     uuid        REFERENCES public.media_assets(id) ON DELETE SET NULL,
  thumbnail_media_id uuid        REFERENCES public.media_assets(id) ON DELETE SET NULL,
  display_order      integer     NOT NULL DEFAULT 0,
  is_public          boolean     NOT NULL DEFAULT false,
  is_published       boolean     NOT NULL DEFAULT false,
  created_by         uuid        REFERENCES public.admin_users(id) ON DELETE SET NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),

  -- Enforces that any linked client_project_id belongs to the exact same client_id
  CONSTRAINT fk_client_public_highlights_project_same_client
    FOREIGN KEY (client_project_id, client_id)
    REFERENCES public.client_projects (id, client_id)
    ON DELETE SET NULL (client_project_id)
);

-- ============================================================================
-- 7. Studio Hub: Growth Reels, Analytics Metrics & Achievements (Container 06)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.studio_reels (
  id                 uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  title              text        NOT NULL CHECK (length(btrim(title)) > 0),
  description        text,
  project_reference  text,
  thumbnail_url      text,
  thumbnail_media_id uuid        REFERENCES public.media_assets(id) ON DELETE SET NULL,
  video_url          text,
  video_media_id     uuid        REFERENCES public.media_assets(id) ON DELETE SET NULL,
  display_order      integer     NOT NULL DEFAULT 0,
  is_active          boolean     NOT NULL DEFAULT true,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.studio_metrics (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  label         text        NOT NULL CHECK (length(btrim(label)) > 0),
  value         text        NOT NULL CHECK (length(btrim(value)) > 0),
  unit          text,
  period        text,
  description   text,
  display_order integer     NOT NULL DEFAULT 0,
  is_public     boolean     NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.achievement_videos (
  id                 uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id          uuid        REFERENCES public.clients(id) ON DELETE SET NULL,
  project_id         uuid        REFERENCES public.client_projects(id) ON DELETE SET NULL,
  campaign_name      text,
  title              text        NOT NULL CHECK (length(btrim(title)) > 0),
  thumbnail_url      text,
  thumbnail_media_id uuid        REFERENCES public.media_assets(id) ON DELETE SET NULL,
  video_url          text,
  video_media_id     uuid        REFERENCES public.media_assets(id) ON DELETE SET NULL,
  platform           text,
  total_views        bigint      NOT NULL DEFAULT 0 CHECK (total_views >= 0),
  reach              bigint      CHECK (reach IS NULL OR reach >= 0),
  is_published       boolean     NOT NULL DEFAULT false,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),

  -- Enforces same-client project ownership whenever BOTH client_id and project_id are non-null,
  -- while preserving valid records where client_id and/or project_id is intentionally NULL
  -- (PostgreSQL MATCH SIMPLE + column-scoped ON DELETE SET NULL).
  CONSTRAINT fk_achievement_videos_project_same_client
    FOREIGN KEY (project_id, client_id)
    REFERENCES public.client_projects (id, client_id)
    ON DELETE SET NULL (project_id)
);

-- ============================================================================
-- 8. Social Links (Container 07 — Connect With Us)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.social_links (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  platform      text        NOT NULL UNIQUE
                            CHECK (platform = lower(btrim(platform)) AND length(platform) > 0),
  label         text        NOT NULL CHECK (length(btrim(label)) > 0),
  url           text,
  icon          text,
  display_order integer     NOT NULL DEFAULT 0,
  is_active     boolean     NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- 9. Performance & Access Indexes
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_admin_sessions_user_active
  ON public.admin_sessions (admin_user_id, expires_at)
  WHERE revoked_at IS NULL;

-- Partial unique index for R2 object keys (embeds leave bucket_name/object_key NULL)
CREATE UNIQUE INDEX IF NOT EXISTS uq_media_assets_r2_bucket_key
  ON public.media_assets (bucket_name, object_key)
  WHERE source_type = 'r2_upload';

CREATE INDEX IF NOT EXISTS idx_media_assets_category_visibility
  ON public.media_assets (category, visibility, status, display_order, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_media_assets_source_type
  ON public.media_assets (source_type, provider);

CREATE INDEX IF NOT EXISTS idx_media_assets_external_id
  ON public.media_assets (provider, external_media_id)
  WHERE external_media_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_services_category_order
  ON public.services (category_id, display_order);

CREATE INDEX IF NOT EXISTS idx_services_active_order
  ON public.services (display_order)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_process_stages_active_order
  ON public.process_stages (stage_number)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_clients_active_order
  ON public.clients (display_order)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_client_projects_client_published
  ON public.client_projects (client_id, published_at DESC)
  WHERE is_published = true;

CREATE INDEX IF NOT EXISTS idx_client_projects_stage_id
  ON public.client_projects (current_stage_id)
  WHERE current_stage_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_project_timelines_client_order
  ON public.project_timelines (client_id, display_order);

CREATE INDEX IF NOT EXISTS idx_project_timelines_project_id
  ON public.project_timelines (project_id)
  WHERE project_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_client_public_highlights_public_order
  ON public.client_public_highlights (client_id, display_order)
  WHERE is_public = true AND is_published = true;

CREATE INDEX IF NOT EXISTS idx_client_public_highlights_project_id
  ON public.client_public_highlights (client_project_id)
  WHERE client_project_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_client_public_highlights_media_id
  ON public.client_public_highlights (media_asset_id)
  WHERE media_asset_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_studio_reels_active_order
  ON public.studio_reels (display_order)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_studio_metrics_public_order
  ON public.studio_metrics (display_order)
  WHERE is_public = true;

CREATE INDEX IF NOT EXISTS idx_achievement_videos_published_views
  ON public.achievement_videos (total_views DESC)
  WHERE is_published = true;

CREATE INDEX IF NOT EXISTS idx_achievement_videos_client_id
  ON public.achievement_videos (client_id)
  WHERE client_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_social_links_active_order
  ON public.social_links (display_order)
  WHERE is_active = true;

-- ============================================================================
-- 10. Automatic updated_at Triggers
-- ============================================================================
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'admin_users',
    'media_assets',
    'studio_profile',
    'contact_details',
    'site_settings',
    'service_categories',
    'services',
    'process_stages',
    'clients',
    'client_profiles',
    'client_projects',
    'project_timelines',
    'client_public_highlights',
    'studio_reels',
    'studio_metrics',
    'achievement_videos',
    'social_links'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%s_updated_at ON public.%I', tbl, tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_%s_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()',
      tbl,
      tbl
    );
  END LOOP;
END $$;

COMMIT;
