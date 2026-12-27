-- ============================================================================
-- SALASAR STUDIO — Rollback Plan for Migration 003
-- Restores static-container tables (`studio_profile`, `service_categories`,
-- `services`, `process_stages`) and drops the additive columns from 003.
-- Run ONLY via DATABASE_MIGRATION_URL if rolling back Migration 003.
-- ============================================================================

BEGIN;

-- 1. Remove additive indexes and columns from 003
DROP INDEX IF EXISTS public.idx_achievement_videos_published_rank_order;
ALTER TABLE public.achievement_videos
  DROP COLUMN IF EXISTS display_order;

DROP INDEX IF EXISTS public.idx_studio_reels_project_id;
ALTER TABLE public.studio_reels
  DROP CONSTRAINT IF EXISTS studio_reels_project_id_fkey,
  DROP COLUMN IF EXISTS project_id;

DROP INDEX IF EXISTS public.idx_client_projects_client_display_order;
ALTER TABLE public.client_projects
  DROP COLUMN IF EXISTS display_order;

-- 2. Recreate dropped static-container tables
CREATE TABLE IF NOT EXISTS public.studio_profile (
  id                     INTEGER     PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  studio_name            TEXT        NOT NULL DEFAULT 'SALASAR STUDIO',
  founder_name           TEXT        NOT NULL DEFAULT 'Hardik Sharda',
  tagline                TEXT        NOT NULL DEFAULT '',
  intro                  TEXT        NOT NULL DEFAULT '',
  philosophy             TEXT        NOT NULL DEFAULT '',
  experience             TEXT        NOT NULL DEFAULT '',
  established            TEXT        NOT NULL DEFAULT '',
  reach                  TEXT        NOT NULL DEFAULT '',
  about_content          TEXT,
  story                  TEXT,
  vision                 TEXT,
  mission                TEXT,
  approach_difference    TEXT,
  growth_commitment      TEXT,
  contact_email          TEXT,
  contact_phone          TEXT,
  founder_photo_url      TEXT,
  founder_photo_media_id UUID        REFERENCES public.media_assets(id) ON DELETE SET NULL,
  logo_url               TEXT,
  logo_media_id          UUID        REFERENCES public.media_assets(id) ON DELETE SET NULL,
  updated_by             UUID        REFERENCES public.admin_users(id) ON DELETE SET NULL,
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.service_categories (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  name          TEXT        NOT NULL UNIQUE,
  display_order INTEGER     NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.services (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id   UUID        NOT NULL REFERENCES public.service_categories(id) ON DELETE RESTRICT,
  name          TEXT        NOT NULL,
  description   TEXT,
  icon          TEXT,
  display_order INTEGER     NOT NULL DEFAULT 0,
  is_active     BOOLEAN     NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_services_category_name UNIQUE (category_id, name)
);

CREATE TABLE IF NOT EXISTS public.process_stages (
  id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  stage_number   INTEGER     NOT NULL UNIQUE CHECK (stage_number > 0),
  title          TEXT        NOT NULL,
  description    TEXT,
  image_url      TEXT,
  image_media_id UUID        REFERENCES public.media_assets(id) ON DELETE SET NULL,
  display_order  INTEGER     NOT NULL DEFAULT 0,
  is_active      BOOLEAN     NOT NULL DEFAULT TRUE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Restore nullable process_stages foreign-key columns
ALTER TABLE public.client_projects
  ADD COLUMN IF NOT EXISTS current_stage_id UUID REFERENCES public.process_stages(id) ON DELETE SET NULL;

ALTER TABLE public.client_public_highlights
  ADD COLUMN IF NOT EXISTS process_stage_id UUID REFERENCES public.process_stages(id) ON DELETE SET NULL;

ALTER TABLE public.project_timelines
  ADD COLUMN IF NOT EXISTS stage_id UUID REFERENCES public.process_stages(id) ON DELETE SET NULL;

-- 4. Restore runtime grants if `salasar_app` exists
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'salasar_app') THEN
    GRANT SELECT, INSERT, UPDATE ON TABLE public.studio_profile TO salasar_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
      public.service_categories,
      public.services,
      public.process_stages
    TO salasar_app;
  END IF;
END
$$;

COMMIT;
