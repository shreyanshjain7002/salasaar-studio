-- ============================================================================
-- SALASAR STUDIO — NEON POSTGRESQL MIGRATION 002
-- File: database/migrations/002_main_page_appearance.sql
--
-- Purpose:
--   1. Extend `public.media_assets` with image pixel dimension metadata
--      (`width`, `height`) and allow category `'main-background'` so high-res
--      main-page background uploads reuse the canonical hybrid media registry
--      (no duplicate media table).
--   2. Create singleton table `public.main_page_appearance` (id = 1) to store:
--      - Exactly ONE active published main-page background (`active_background_media_id`)
--      - Separate unpublished draft/preview background (`draft_background_media_id`)
--      - Deliberate aspect-ratio fit mode (`cover` | `contain`)
--      - Full-spectrum 3D "PORTFOLIO" heading hex colour (`#RRGGBB`, default `#F5E6C3`)
--   3. Create `public.r2_cleanup_queue` to guarantee safe, retryable automatic
--      Cloudflare R2 cleanup of replaced/removed background objects if an R2
--      delete encounters a transient network error after Neon DB activation.
--   4. Grant least-privilege runtime permissions to `salasar_app`.
--
-- Idempotent: Safe to re-run under `DATABASE_MIGRATION_URL` (Neon owner role).
-- Schema-only: Does not seed sample media or alter existing portfolio rows.
-- ============================================================================

BEGIN;

-- 1. Extend `public.media_assets` with pixel dimensions and `'main-background'` category
ALTER TABLE public.media_assets
  ADD COLUMN IF NOT EXISTS width  integer,
  ADD COLUMN IF NOT EXISTS height integer;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.media_assets'::regclass
      AND conname = 'chk_media_assets_width_positive'
  ) THEN
    ALTER TABLE public.media_assets
      ADD CONSTRAINT chk_media_assets_width_positive
      CHECK (width IS NULL OR width > 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.media_assets'::regclass
      AND conname = 'chk_media_assets_height_positive'
  ) THEN
    ALTER TABLE public.media_assets
      ADD CONSTRAINT chk_media_assets_height_positive
      CHECK (height IS NULL OR height > 0);
  END IF;
END $$;

-- Replace the original category check constraint with one that includes 'main-background'
DO $$
DECLARE
  cat_conname text;
BEGIN
  FOR cat_conname IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.media_assets'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%category%'
      AND pg_get_constraintdef(oid) LIKE '%public-highlights%'
  LOOP
    EXECUTE format('ALTER TABLE public.media_assets DROP CONSTRAINT %I', cat_conname);
  END LOOP;

  ALTER TABLE public.media_assets
    ADD CONSTRAINT chk_media_assets_category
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
        'public-highlights',
        'main-background'
      )
    );
END $$;

-- 2. Singleton Main Page Appearance settings table (enforces at most ONE active background)
CREATE TABLE IF NOT EXISTS public.main_page_appearance (
  id                         integer     PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  active_background_media_id uuid        REFERENCES public.media_assets(id) ON DELETE SET NULL,
  draft_background_media_id  uuid        REFERENCES public.media_assets(id) ON DELETE SET NULL,
  background_fit             text        NOT NULL DEFAULT 'cover'
                                         CHECK (background_fit IN ('cover', 'contain')),
  portfolio_heading_color    text        NOT NULL DEFAULT '#F5E6C3'
                                         CHECK (portfolio_heading_color ~ '^#[0-9A-Fa-f]{6}$'),
  updated_by                 uuid        REFERENCES public.admin_users(id) ON DELETE SET NULL,
  updated_at                 timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_main_page_appearance_updated_at ON public.main_page_appearance;
CREATE TRIGGER trg_main_page_appearance_updated_at
  BEFORE UPDATE ON public.main_page_appearance
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_main_page_appearance_active_bg
  ON public.main_page_appearance (active_background_media_id)
  WHERE active_background_media_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_main_page_appearance_draft_bg
  ON public.main_page_appearance (draft_background_media_id)
  WHERE draft_background_media_id IS NOT NULL;

-- 3. Retryable Cloudflare R2 compensating cleanup queue (prevents orphaned objects)
CREATE TABLE IF NOT EXISTS public.r2_cleanup_queue (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  bucket_name     text        NOT NULL CHECK (length(btrim(bucket_name)) > 0),
  object_key      text        NOT NULL UNIQUE CHECK (length(btrim(object_key)) > 0),
  media_asset_id  uuid,
  attempts        integer     NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_error      text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  last_attempt_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_r2_cleanup_queue_created_at
  ON public.r2_cleanup_queue (created_at ASC);

-- 4. Least-privilege runtime grants for `salasar_app` (if role exists)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'salasar_app') THEN
    GRANT SELECT, INSERT, UPDATE ON public.main_page_appearance TO salasar_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.r2_cleanup_queue TO salasar_app;
  END IF;
END $$;

COMMIT;
