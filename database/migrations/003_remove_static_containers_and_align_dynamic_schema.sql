-- ============================================================================
-- SALASAR STUDIO — Migration 003: Remove Static-Container Tables & Align Dynamic Schema
-- Target: Neon PostgreSQL 18.x (database: neondb)
-- Execution: Owner / migration role ONLY via DATABASE_MIGRATION_URL.
--            NEVER run as the restricted runtime role `salasar_app`.
--
-- Summary of changes:
--   1. Containers 01 (The Studio), 02 (Work & Services), and 04 (Our Process)
--      are finalized as static frontend content and must not depend on Neon.
--      - Drop obsolete foreign-key columns referencing `public.process_stages`:
--          * public.client_projects.current_stage_id
--          * public.client_public_highlights.process_stage_id
--          * public.project_timelines.stage_id
--      - Drop obsolete static-container tables:
--          * public.services
--          * public.service_categories
--          * public.process_stages
--          * public.studio_profile
--   2. Align dynamic tables for Containers 03, 05, 06, and 07 (reusing all
--      existing tables, UUIDs, slugs, constraints, and records):
--      - public.client_projects:    add `display_order INTEGER NOT NULL DEFAULT 0` + index
--      - public.studio_reels:       add optional `project_id UUID REFERENCES public.client_projects(id) ON DELETE SET NULL` + index
--      - public.achievement_videos: add `display_order INTEGER NOT NULL DEFAULT 0` + index
--   3. Preserve least-privilege `salasar_app` runtime permissions and all
--      existing dynamic records (`clients`, `achievement_videos`, `media_assets`,
--      `contact_details`, `social_links`, `main_page_appearance`, `admin_users`,
--      `admin_sessions`).
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Remove obsolete process_stages foreign-key columns on dynamic tables
-- ----------------------------------------------------------------------------

DROP INDEX IF EXISTS public.idx_client_projects_current_stage_id;
ALTER TABLE public.client_projects
  DROP CONSTRAINT IF EXISTS client_projects_current_stage_id_fkey,
  DROP COLUMN IF EXISTS current_stage_id;

DROP INDEX IF EXISTS public.idx_client_public_highlights_process_stage;
ALTER TABLE public.client_public_highlights
  DROP CONSTRAINT IF EXISTS client_public_highlights_process_stage_id_fkey,
  DROP COLUMN IF EXISTS process_stage_id;

DROP INDEX IF EXISTS public.idx_project_timelines_stage_id;
ALTER TABLE public.project_timelines
  DROP CONSTRAINT IF EXISTS project_timelines_stage_id_fkey,
  DROP COLUMN IF EXISTS stage_id;

-- ----------------------------------------------------------------------------
-- 2. Drop obsolete static-container tables (Containers 01, 02, 04)
-- ----------------------------------------------------------------------------

DROP TABLE IF EXISTS public.services;
DROP TABLE IF EXISTS public.service_categories;
DROP TABLE IF EXISTS public.process_stages;
DROP TABLE IF EXISTS public.studio_profile;

-- ----------------------------------------------------------------------------
-- 3. Align dynamic tables for Containers 03 & 06 (additive, non-destructive)
-- ----------------------------------------------------------------------------

-- Container 03: client_projects display ordering
ALTER TABLE public.client_projects
  ADD COLUMN IF NOT EXISTS display_order INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_client_projects_client_display_order
  ON public.client_projects (client_id, display_order ASC, published_at DESC NULLS LAST);

-- Container 06 (Growth): optional project linkage on studio_reels
ALTER TABLE public.studio_reels
  ADD COLUMN IF NOT EXISTS project_id UUID
    REFERENCES public.client_projects(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_studio_reels_project_id
  ON public.studio_reels (project_id)
  WHERE project_id IS NOT NULL;

-- Container 06 (Achievements): display ordering alongside verified view ranking
ALTER TABLE public.achievement_videos
  ADD COLUMN IF NOT EXISTS display_order INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_achievement_videos_published_rank_order
  ON public.achievement_videos (total_views DESC, display_order ASC, created_at DESC)
  WHERE is_published = true;

-- ----------------------------------------------------------------------------
-- 4. Re-affirm least-privilege runtime grants for `salasar_app` (when role exists)
-- ----------------------------------------------------------------------------

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'salasar_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
      public.clients,
      public.client_profiles,
      public.client_projects,
      public.project_timelines,
      public.client_public_highlights,
      public.studio_reels,
      public.studio_metrics,
      public.achievement_videos,
      public.social_links,
      public.media_assets,
      public.site_settings,
      public.r2_cleanup_queue
    TO salasar_app;

    GRANT SELECT, INSERT, UPDATE ON TABLE
      public.contact_details,
      public.main_page_appearance
    TO salasar_app;
  END IF;
END
$$;

COMMIT;
