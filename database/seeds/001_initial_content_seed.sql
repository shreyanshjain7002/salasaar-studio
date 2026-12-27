-- ============================================================================
-- SALASAR STUDIO — INITIAL CONTENT SEED (PREPARED FOR REVIEW — NOT EXECUTED)
-- File: database/seeds/001_initial_content_seed.sql
--
-- EXECUTION BOUNDARY:
--   - Execute ONLY under the Neon owner/migration role (`DATABASE_MIGRATION_URL`).
--   - NEVER execute as the restricted runtime role (`salasar_app`).
--   - Idempotent (`ON CONFLICT DO NOTHING`): never overwrites or deletes existing rows.
--   - Single atomic transaction (`BEGIN ... COMMIT`): rolls back cleanly on any error.
--
-- TARGET TABLES (15 TOTAL RECORDS — DYNAMIC CONTAINERS 03 & 07):
--   1. public.clients         (10 official client records)
--   2. public.social_links    (4 approved social platforms)
--   3. public.contact_details (1 Container 07 singleton contact record)
--
-- STATIC FRONTEND CONTAINERS (01, 02, 04) ARE NOT STORED IN NEON:
--   studio_profile, service_categories, services, process_stages (removed in Migration 003).
--
-- EXPLICITLY UNTOUCHED DYNAMIC TABLES (ZERO INSERTS / ZERO MODIFICATIONS):
--   site_settings, client_profiles, client_projects, client_public_highlights,
--   project_timelines, studio_reels, studio_metrics, achievement_videos,
--   media_assets, r2_cleanup_queue, admin_users, admin_sessions, main_page_appearance.
-- ============================================================================

BEGIN;

-- 1. OFFICIAL TEN CLIENTS (public.clients)
-- Preserves schema defaults for id (gen_random_uuid()), is_open (true), created_at, updated_at.
-- Leaves unknown optional columns (logo_url, logo_media_id, industry, start_date, description) NULL.
INSERT INTO public.clients (name, slug, display_order, is_active)
VALUES
  ('Kalyan Medicare',       'kalyan-medicare',       1,  true),
  ('Gupta Industries',      'gupta-industries',      2,  true),
  ('Diya Enterprises',      'diya-enterprises',      3,  true),
  ('Argha Designers',       'argha-designers',       4,  true),
  ('Shree Duggar',          'shree-duggar',          5,  true),
  ('Osiya by Bafna''s',     'osiya-by-bafnas',       6,  true),
  ('Rajgharana',            'rajgharana',            7,  true),
  ('Salasar Wedding Decor', 'salasar-wedding-decor', 8,  true),
  ('Nakhrali Restaurant',   'nakhrali-restaurant',   9,  true),
  ('15 AD',                 '15-ad',                 10, true)
ON CONFLICT (slug) DO NOTHING;

-- 2. FOUR APPROVED SOCIAL PLATFORMS (public.social_links)
-- Exact approved URLs from frontend/src/containers/connect/connectConfig.ts.
INSERT INTO public.social_links (platform, label, url, icon, display_order, is_active)
VALUES
  (
    'instagram',
    'Instagram',
    'https://www.instagram.com/salasar.studio?lqvp=ZWl0Y3U2OTBybjJr&utm_source=qr',
    'instagram',
    1,
    true
  ),
  (
    'facebook',
    'Facebook',
    'https://www.facebook.com/share/1Ctav3Aenj/',
    'facebook',
    2,
    true
  ),
  (
    'youtube',
    'YouTube',
    'https://youtube.com/@salasar.studio?si=_furqwtXGEWlOSlo',
    'youtube',
    3,
    true
  ),
  (
    'whatsapp',
    'WhatsApp',
    'https://wa.me/qr/ZU5ATZKH4ZBCA1?s=p',
    'whatsapp',
    4,
    true
  )
ON CONFLICT (platform) DO NOTHING;

-- 3. CONTAINER 07 CONTACT DETAILS SINGLETON (public.contact_details)
INSERT INTO public.contact_details (id, contact_name, phone, email, whatsapp_url)
VALUES (
  1,
  'Hardik Sharda',
  '+91 9636166041',
  'salasar.studioo@gmail.com',
  'https://wa.me/qr/ZU5ATZKH4ZBCA1?s=p'
)
ON CONFLICT (id) DO NOTHING;

COMMIT;
