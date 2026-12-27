-- ============================================================================
-- SALASAR STUDIO — Migration 004: Container 06 Dashboard Analytics System
-- Target: Neon PostgreSQL 18.x (database: neondb)
-- Execution: Owner / migration role ONLY via DATABASE_MIGRATION_URL.
--            NEVER run as the restricted runtime role `salasar_app`.
--
-- Summary of changes:
--   1. Extend existing `public.studio_metrics` with nullable unique `metric_key`
--      supporting the 6 canonical KPI cards:
--        - total_projects_completed
--        - total_clients
--        - content_pieces_produced
--        - combined_social_media_reach
--        - total_views_generated
--        - social_media_platforms_covered
--      Preserves all existing rows (never deletes or overwrites data); marks
--      ambiguous legacy unmapped rows (`metric_key IS NULL`) unpublished until
--      reviewed and confirmed by an administrator.
--   2. Create `public.studio_metric_history` for monthly historical Reach &
--      Views analytics across multiple months and years, with non-negative
--      value check, valid date range check, and duplicate-period prevention.
--   3. Create `public.studio_platform_metrics` for platform-wise Views & Reach
--      analytics across reporting periods, with case-insensitive duplicate
--      prevention, non-negative value check, ordering, and publication control.
--   4. Grant least-privilege runtime access to `salasar_app` on both new tables.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. TABLE 1: Extend existing `public.studio_metrics` (Headline KPI Cards)
-- ----------------------------------------------------------------------------

ALTER TABLE public.studio_metrics
  ADD COLUMN IF NOT EXISTS metric_key TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_studio_metrics_metric_key'
      AND conrelid = 'public.studio_metrics'::regclass
  ) THEN
    ALTER TABLE public.studio_metrics
      ADD CONSTRAINT chk_studio_metrics_metric_key
      CHECK (
        metric_key IS NULL OR metric_key IN (
          'total_projects_completed',
          'total_clients',
          'content_pieces_produced',
          'combined_social_media_reach',
          'total_views_generated',
          'social_media_platforms_covered'
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'uq_studio_metrics_metric_key'
      AND conrelid = 'public.studio_metrics'::regclass
  ) THEN
    ALTER TABLE public.studio_metrics
      ADD CONSTRAINT uq_studio_metrics_metric_key UNIQUE (metric_key);
  END IF;
END
$$;

-- Keep ambiguous legacy unmapped rows preserved in Neon, but unpublished until
-- an administrator confirms their metric_key and values in Studio Admin.
UPDATE public.studio_metrics
SET is_public = false
WHERE metric_key IS NULL
  AND is_public = true;

-- ----------------------------------------------------------------------------
-- 2. TABLE 2: `public.studio_metric_history` (Monthly Reach & Views History)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.studio_metric_history (
  id                 UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  metric_type        TEXT        NOT NULL
    CONSTRAINT chk_studio_metric_history_metric_type CHECK (metric_type IN ('reach', 'views')),
  period_start       DATE        NOT NULL,
  period_end         DATE        NOT NULL,
  value              NUMERIC     NOT NULL
    CONSTRAINT chk_studio_metric_history_non_negative CHECK (value >= 0),
  unit               TEXT,
  source             TEXT,
  verification_notes TEXT,
  is_public          BOOLEAN     NOT NULL DEFAULT false,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_studio_metric_history_period_range CHECK (period_end >= period_start),
  CONSTRAINT uq_studio_metric_history_metric_period UNIQUE (metric_type, period_start, period_end)
);

CREATE INDEX IF NOT EXISTS idx_studio_metric_history_public_chrono
  ON public.studio_metric_history (period_start ASC, period_end ASC, metric_type)
  WHERE is_public = true;

CREATE INDEX IF NOT EXISTS idx_studio_metric_history_admin_chrono
  ON public.studio_metric_history (period_start DESC, period_end DESC, metric_type);

DROP TRIGGER IF EXISTS trg_studio_metric_history_updated_at ON public.studio_metric_history;
CREATE TRIGGER trg_studio_metric_history_updated_at
  BEFORE UPDATE ON public.studio_metric_history
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. TABLE 3: `public.studio_platform_metrics` (Platform-Wise Analytics)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.studio_platform_metrics (
  id                 UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  platform           TEXT        NOT NULL
    CONSTRAINT chk_studio_platform_metrics_platform_non_empty CHECK (length(btrim(platform)) > 0),
  metric_type        TEXT        NOT NULL
    CONSTRAINT chk_studio_platform_metrics_metric_type CHECK (metric_type IN ('views', 'reach')),
  value              NUMERIC     NOT NULL
    CONSTRAINT chk_studio_platform_metrics_non_negative CHECK (value >= 0),
  unit               TEXT,
  period_start       DATE,
  period_end         DATE,
  source             TEXT,
  verification_notes TEXT,
  display_order      INTEGER     NOT NULL DEFAULT 0,
  is_public          BOOLEAN     NOT NULL DEFAULT false,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_studio_platform_metrics_period_range CHECK (
    (period_start IS NULL AND period_end IS NULL)
    OR (period_start IS NOT NULL AND period_end IS NOT NULL AND period_end >= period_start)
  )
);

-- Prevents duplicate records for the same platform (case-insensitive), metric type,
-- and reporting period (including NULL period records).
CREATE UNIQUE INDEX IF NOT EXISTS uq_studio_platform_metrics_identity
  ON public.studio_platform_metrics (
    lower(btrim(platform)),
    metric_type,
    COALESCE(period_start, DATE '1900-01-01'),
    COALESCE(period_end, DATE '1900-01-01')
  );

CREATE INDEX IF NOT EXISTS idx_studio_platform_metrics_public_order
  ON public.studio_platform_metrics (display_order ASC, lower(btrim(platform)), metric_type)
  WHERE is_public = true;

DROP TRIGGER IF EXISTS trg_studio_platform_metrics_updated_at ON public.studio_platform_metrics;
CREATE TRIGGER trg_studio_platform_metrics_updated_at
  BEFORE UPDATE ON public.studio_platform_metrics
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. Least-privilege runtime role grants for `salasar_app`
-- ----------------------------------------------------------------------------

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'salasar_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
      public.studio_metrics,
      public.studio_metric_history,
      public.studio_platform_metrics
    TO salasar_app;
  END IF;
END
$$;

COMMIT;
