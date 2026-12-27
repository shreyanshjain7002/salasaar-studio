-- ============================================================================
-- SALASAR STUDIO — Rollback Plan for Migration 004
-- Removes `public.studio_platform_metrics`, `public.studio_metric_history`,
-- and the `metric_key` column/constraints added to `public.studio_metrics`.
-- Execute ONLY via DATABASE_MIGRATION_URL if rolling back Migration 004.
-- ============================================================================

BEGIN;

DROP TABLE IF EXISTS public.studio_platform_metrics;
DROP TABLE IF EXISTS public.studio_metric_history;

ALTER TABLE public.studio_metrics
  DROP CONSTRAINT IF EXISTS uq_studio_metrics_metric_key,
  DROP CONSTRAINT IF EXISTS chk_studio_metrics_metric_key,
  DROP COLUMN IF EXISTS metric_key;

COMMIT;
