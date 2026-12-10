/*
# SALASAR STUDIO portfolio schema

1. Purpose
This migration creates every table needed by the SALASAR STUDIO 3D container portfolio.
The app is single-tenant: there is no public sign-up, so all tables are readable by
everyone (anon + authenticated) and writable for admin management through the
same roles. RLS is enabled everywhere with explicit per-verb policies.

2. New Tables
- `site_settings` — single-row key/value store: logo URL, contact name/phone/email, social URLs.
- `studio_profile` — studio identity: name, founder, tagline, intro, philosophy, experience years, established date, reach, founder photo URL.
- `clients` — the ten client records: name, slug, logo URL, open/closed container flag, display order. Clients are shared by Container 3 (cargo ship) and Container 5 (corridor).
- `client_profiles` — per-client journey data (Container 5): onboarding date, first project video URL, video thumbnail, project timeline (rows), social dashboard stats (JSON), last social sync timestamp.
- `project_timelines` — ordered milestone rows for each client's journey.
- `service_categories` — the five approved service categories with display order.
- `services` — all 24 services with name, description, category FK, display order.
- `process_stages` — the five workflow islands (Container 4): number, title, description.
- `studio_reels` — Container 6 Growth block: thumbnail URL, video URL, title, description, sort order.
- `studio_metrics` — Container 6 Dashboard block: label, value, optional description, sort order.
- `achievement_videos` — Container 6 Achievements: title, thumbnail, video URL, platform, total views (bigint, zero default), is_published flag. Top three displayed sorted by views.
- `social_links` — platform key (instagram, whatsapp, facebook, youtube), display label, URL.

3. Security
- RLS enabled on every table.
- Public read: SELECT policies TO anon, authenticated USING (true) — the portfolio is public content.
- Writes: INSERT / UPDATE / DELETE granted TO anon, authenticated for the admin dashboard (single-tenant, no auth flow requested).
- Only `achievement_videos.is_published`, `clients.name/slug/display_order/is_open` are treated as protected-by-convention; all writes are admin-side.
- Explicit GRANTs for every table so the Data API never fails with 42501.

4. Notes
- No destructive operations. Fresh, empty tables — content is seeded by the app/admin.
- `updated_at` defaults to now() on mutable tables.
*/

-- ============ site settings (single-row key/value) ============
CREATE TABLE IF NOT EXISTS site_settings (
  key text PRIMARY KEY,
  value text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============ studio profile (single row) ============
CREATE TABLE IF NOT EXISTS studio_profile (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  studio_name text NOT NULL DEFAULT 'SALASAR STUDIO',
  founder_name text NOT NULL DEFAULT 'Hardik Sharda',
  tagline text NOT NULL DEFAULT 'We Are Your Creative & Digital Growth Partner.',
  intro text NOT NULL DEFAULT 'A creative and digital growth partner helping businesses build their digital presence, connect with audiences and grow.',
  philosophy text NOT NULL DEFAULT 'Combining creativity, innovation and business intelligence.',
  experience text NOT NULL DEFAULT '5+ Years Experience',
  established text NOT NULL DEFAULT '17 July 2026',
  reach text NOT NULL DEFAULT 'PAN-India',
  founder_photo_url text,
  logo_url text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============ clients (shared by Container 3 + 5) ============
CREATE TABLE IF NOT EXISTS clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  logo_url text,
  is_open boolean NOT NULL DEFAULT true,
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============ client journey profile ============
CREATE TABLE IF NOT EXISTS client_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  onboarding_date date,
  first_project_video_url text,
  video_thumbnail_url text,
  social_stats jsonb NOT NULL DEFAULT '{}'::jsonb,
  social_stats_updated_at timestamptz,
  UNIQUE (client_id)
);

-- ============ client project timeline ============
CREATE TABLE IF NOT EXISTS project_timelines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  milestone_date date,
  title text NOT NULL,
  description text,
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============ services ============
CREATE TABLE IF NOT EXISTS service_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  display_order integer NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES service_categories(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============ workflow islands ============
CREATE TABLE IF NOT EXISTS process_stages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stage_number integer NOT NULL,
  title text NOT NULL,
  description text,
  display_order integer NOT NULL DEFAULT 0
);

-- ============ studio reels (Growth block) ============
CREATE TABLE IF NOT EXISTS studio_reels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  thumbnail_url text,
  video_url text,
  display_order integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============ studio metrics (Dashboard block) ============
CREATE TABLE IF NOT EXISTS studio_metrics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL,
  value text NOT NULL,
  description text,
  display_order integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============ achievement videos (top 3 by views) ============
CREATE TABLE IF NOT EXISTS achievement_videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  thumbnail_url text,
  video_url text,
  platform text,
  total_views bigint NOT NULL DEFAULT 0,
  is_published boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============ social links ============
CREATE TABLE IF NOT EXISTS social_links (
  platform text PRIMARY KEY,
  label text NOT NULL,
  url text,
  display_order integer NOT NULL DEFAULT 0
);

-- ============ RLS ============
ALTER TABLE site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE studio_profile ENABLE ROW LEVEL SECURITY;
ALTER TABLE clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE client_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_timelines ENABLE ROW LEVEL SECURITY;
ALTER TABLE service_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE services ENABLE ROW LEVEL SECURITY;
ALTER TABLE process_stages ENABLE ROW LEVEL SECURITY;
ALTER TABLE studio_reels ENABLE ROW LEVEL SECURITY;
ALTER TABLE studio_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE achievement_videos ENABLE ROW LEVEL SECURITY;
ALTER TABLE social_links ENABLE ROW LEVEL SECURITY;

-- Public read (portfolio content), public write (admin-managed, single tenant)
DROP POLICY IF EXISTS "public_read_site_settings" ON site_settings;
CREATE POLICY "public_read_site_settings" ON site_settings FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "public_write_site_settings" ON site_settings;
CREATE POLICY "public_write_site_settings" ON site_settings FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "public_update_site_settings" ON site_settings;
CREATE POLICY "public_update_site_settings" ON site_settings FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "public_delete_site_settings" ON site_settings;
CREATE POLICY "public_delete_site_settings" ON site_settings FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "public_read_studio_profile" ON studio_profile;
CREATE POLICY "public_read_studio_profile" ON studio_profile FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "public_write_studio_profile" ON studio_profile;
CREATE POLICY "public_write_studio_profile" ON studio_profile FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "public_update_studio_profile" ON studio_profile;
CREATE POLICY "public_update_studio_profile" ON studio_profile FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "public_delete_studio_profile" ON studio_profile;
CREATE POLICY "public_delete_studio_profile" ON studio_profile FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "public_read_clients" ON clients;
CREATE POLICY "public_read_clients" ON clients FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "public_write_clients" ON clients;
CREATE POLICY "public_write_clients" ON clients FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "public_update_clients" ON clients;
CREATE POLICY "public_update_clients" ON clients FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "public_delete_clients" ON clients;
CREATE POLICY "public_delete_clients" ON clients FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "public_read_client_profiles" ON client_profiles;
CREATE POLICY "public_read_client_profiles" ON client_profiles FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "public_write_client_profiles" ON client_profiles;
CREATE POLICY "public_write_client_profiles" ON client_profiles FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "public_update_client_profiles" ON client_profiles;
CREATE POLICY "public_update_client_profiles" ON client_profiles FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "public_delete_client_profiles" ON client_profiles;
CREATE POLICY "public_delete_client_profiles" ON client_profiles FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "public_read_project_timelines" ON project_timelines;
CREATE POLICY "public_read_project_timelines" ON project_timelines FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "public_write_project_timelines" ON project_timelines;
CREATE POLICY "public_write_project_timelines" ON project_timelines FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "public_update_project_timelines" ON project_timelines;
CREATE POLICY "public_update_project_timelines" ON project_timelines FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "public_delete_project_timelines" ON project_timelines;
CREATE POLICY "public_delete_project_timelines" ON project_timelines FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "public_read_service_categories" ON service_categories;
CREATE POLICY "public_read_service_categories" ON service_categories FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "public_write_service_categories" ON service_categories;
CREATE POLICY "public_write_service_categories" ON service_categories FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "public_update_service_categories" ON service_categories;
CREATE POLICY "public_update_service_categories" ON service_categories FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "public_delete_service_categories" ON service_categories;
CREATE POLICY "public_delete_service_categories" ON service_categories FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "public_read_services" ON services;
CREATE POLICY "public_read_services" ON services FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "public_write_services" ON services;
CREATE POLICY "public_write_services" ON services FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "public_update_services" ON services;
CREATE POLICY "public_update_services" ON services FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "public_delete_services" ON services;
CREATE POLICY "public_delete_services" ON services FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "public_read_process_stages" ON process_stages;
CREATE POLICY "public_read_process_stages" ON process_stages FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "public_write_process_stages" ON process_stages;
CREATE POLICY "public_write_process_stages" ON process_stages FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "public_update_process_stages" ON process_stages;
CREATE POLICY "public_update_process_stages" ON process_stages FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "public_delete_process_stages" ON process_stages;
CREATE POLICY "public_delete_process_stages" ON process_stages FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "public_read_studio_reels" ON studio_reels;
CREATE POLICY "public_read_studio_reels" ON studio_reels FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "public_write_studio_reels" ON studio_reels;
CREATE POLICY "public_write_studio_reels" ON studio_reels FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "public_update_studio_reels" ON studio_reels;
CREATE POLICY "public_update_studio_reels" ON studio_reels FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "public_delete_studio_reels" ON studio_reels;
CREATE POLICY "public_delete_studio_reels" ON studio_reels FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "public_read_studio_metrics" ON studio_metrics;
CREATE POLICY "public_read_studio_metrics" ON studio_metrics FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "public_write_studio_metrics" ON studio_metrics;
CREATE POLICY "public_write_studio_metrics" ON studio_metrics FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "public_update_studio_metrics" ON studio_metrics;
CREATE POLICY "public_update_studio_metrics" ON studio_metrics FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "public_delete_studio_metrics" ON studio_metrics;
CREATE POLICY "public_delete_studio_metrics" ON studio_metrics FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "public_read_achievement_videos" ON achievement_videos;
CREATE POLICY "public_read_achievement_videos" ON achievement_videos FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "public_write_achievement_videos" ON achievement_videos;
CREATE POLICY "public_write_achievement_videos" ON achievement_videos FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "public_update_achievement_videos" ON achievement_videos;
CREATE POLICY "public_update_achievement_videos" ON achievement_videos FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "public_delete_achievement_videos" ON achievement_videos;
CREATE POLICY "public_delete_achievement_videos" ON achievement_videos FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "public_read_social_links" ON social_links;
CREATE POLICY "public_read_social_links" ON social_links FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "public_write_social_links" ON social_links;
CREATE POLICY "public_write_social_links" ON social_links FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "public_update_social_links" ON social_links;
CREATE POLICY "public_update_social_links" ON social_links FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "public_delete_social_links" ON social_links;
CREATE POLICY "public_delete_social_links" ON social_links FOR DELETE TO anon, authenticated USING (true);

-- ============ Grants ============
GRANT SELECT ON site_settings TO anon, authenticated;
GRANT SELECT ON studio_profile TO anon, authenticated;
GRANT SELECT ON clients TO anon, authenticated;
GRANT SELECT ON client_profiles TO anon, authenticated;
GRANT SELECT ON project_timelines TO anon, authenticated;
GRANT SELECT ON service_categories TO anon, authenticated;
GRANT SELECT ON services TO anon, authenticated;
GRANT SELECT ON process_stages TO anon, authenticated;
GRANT SELECT ON studio_reels TO anon, authenticated;
GRANT SELECT ON studio_metrics TO anon, authenticated;
GRANT SELECT ON achievement_videos TO anon, authenticated;
GRANT SELECT ON social_links TO anon, authenticated;

GRANT INSERT, UPDATE, DELETE ON site_settings TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON studio_profile TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON clients TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON client_profiles TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON project_timelines TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON service_categories TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON services TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON process_stages TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON studio_reels TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON studio_metrics TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON achievement_videos TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON social_links TO anon, authenticated;