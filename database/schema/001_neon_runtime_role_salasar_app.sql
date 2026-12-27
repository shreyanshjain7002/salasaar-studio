-- ============================================================================
-- SALASAR STUDIO — PROPOSED LEAST-PRIVILEGE NEON RUNTIME ROLE SETUP
-- File: database/schema/001_neon_runtime_role_salasar_app.sql
--
-- STATUS: PROPOSED ROLE SETUP PROCEDURE — DO NOT EXECUTE WITHOUT APPROVAL.
--
-- Execution Rules:
--   1. Run ONLY under the Neon owner / migration role (DATABASE_MIGRATION_URL),
--      AFTER `database/migrations/001_initial_neon_schema.sql` has been applied.
--   2. NEVER embed a password in this file or commit passwords to Git.
--   3. Create `salasar_app` via this script (or Neon Console Roles UI without
--      elevated memberships) and assign a high-entropy password securely in
--      Neon Console or interactively in Neon SQL Editor:
--        ALTER ROLE salasar_app WITH PASSWORD '<generated-high-entropy-password>';
--   4. Store ONLY the pooled `salasar_app` connection string in `backend/.env`
--      (or production secret manager) under `DATABASE_URL`.
--   5. Keep the Neon owner/migration connection separate (`DATABASE_MIGRATION_URL`)
--      and NEVER use it for runtime Express traffic.
--   6. Security Boundary Note: `salasar_app` is shared by public and admin
--      Express operations and is NOT a public/private RLS boundary. Public vs.
--      private data isolation is enforced strictly in Express routes, filtered
--      queries, and fail-closed `requireStudioAdmin` middleware.
--   7. Secure First-Administrator Bootstrap Workflow (Out-of-Band — Owner Role Only):
--      a) NEVER seed default admin credentials and NEVER grant INSERT on
--         `public.admin_users` to `salasar_app`.
--      b) After applying `001_initial_neon_schema.sql` and this role script,
--         provision the initial `super_admin` exclusively via a protected local
--         CLI procedure connected with `DATABASE_MIGRATION_URL` (Neon owner role).
--      c) Prompt interactively with masked terminal input (never pass plaintext
--         passwords as CLI flags, shell environment strings, or SQL literals in
--         command history) and NEVER log, print, or store plaintext passwords.
--      d) Generate the encoded PHC hash using Node.js `argon2` (`argon2id` only:
--         `memoryCost: 65536`, `timeCost: 3`, `parallelism: 1`), abort if an
--         active `super_admin` already exists, and insert via parameterized SQL.
-- ============================================================================

BEGIN;

-- 1. Idempotently create/harden the least-privilege runtime role (no password embedded)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'salasar_app') THEN
    CREATE ROLE salasar_app
      WITH LOGIN
      NOSUPERUSER
      NOCREATEDB
      NOCREATEROLE
      NOINHERIT
      NOREPLICATION
      NOBYPASSRLS;
  ELSE
    ALTER ROLE salasar_app
      WITH LOGIN
      NOSUPERUSER
      NOCREATEDB
      NOCREATEROLE
      NOINHERIT
      NOREPLICATION
      NOBYPASSRLS;
  END IF;
END $$;

-- 2. Database & schema privileges: revoke ALL first, then grant ONLY CONNECT and USAGE
REVOKE ALL PRIVILEGES ON DATABASE neondb FROM salasar_app;
GRANT CONNECT ON DATABASE neondb TO salasar_app;

REVOKE ALL PRIVILEGES ON SCHEMA public FROM salasar_app;
GRANT USAGE ON SCHEMA public TO salasar_app;

-- 3. Clear any prior table/sequence/function grants before applying least-privilege grants
REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM salasar_app;
REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public FROM salasar_app;

-- 4. Least-privilege table & column DML grants (NO DDL, TRUNCATE, TRIGGER, or REFERENCES)

-- 4a. `admin_users` — STRICT COLUMN-LEVEL PRIVILEGES ONLY:
--     - SELECT granted ONLY on columns required for Phase 4 Argon2id login verification
--       (`findAdminByEmail`), lockout evaluation, and `requireStudioAdmin` session
--       authorization (`lookupActiveAdminSession`).
--     - UPDATE granted ONLY on login-state tracking columns (`failed_login_attempts`,
--       `locked_until`, `last_login_at`) used by `recordFailedLoginAttempt` and
--       `completeLoginAndCreateSession` (`trg_admin_users_updated_at` refreshes
--       `updated_at` inside the BEFORE UPDATE trigger without extra column grants).
--     - Password changes (`password_hash`), admin creation (INSERT), deletion (DELETE),
--       role changes (`role`), email/name edits, and activation/deactivation (`is_active`)
--       remain strictly outside ordinary runtime permissions (owner/CLI bootstrap only).
GRANT SELECT (
  id,
  email,
  full_name,
  password_hash,
  role,
  is_active,
  failed_login_attempts,
  locked_until,
  last_login_at
) ON public.admin_users TO salasar_app;

GRANT UPDATE (
  failed_login_attempts,
  locked_until,
  last_login_at
) ON public.admin_users TO salasar_app;

-- 4b. `admin_sessions` — Full session lifecycle (create, validate, revoke, prune):
GRANT SELECT, INSERT, UPDATE, DELETE ON public.admin_sessions TO salasar_app;

-- 4c. Singleton Core Tables (NO DELETE — prevents accidental removal of singleton rows):
GRANT SELECT, INSERT, UPDATE ON public.studio_profile TO salasar_app;
GRANT SELECT, INSERT, UPDATE ON public.contact_details TO salasar_app;
DO $$
BEGIN
  IF to_regclass('public.main_page_appearance') IS NOT NULL THEN
    GRANT SELECT, INSERT, UPDATE ON public.main_page_appearance TO salasar_app;
  END IF;
  IF to_regclass('public.r2_cleanup_queue') IS NOT NULL THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.r2_cleanup_queue TO salasar_app;
  END IF;
END $$;

-- 4d. Application Content, Portfolio, Client Operations & Hybrid Media Tables:
--     (Private tables `client_profiles` and `project_timelines` are strictly gated
--      behind Express `requireStudioAdmin` middleware and never queried by public routes.)
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.media_assets,
  public.site_settings,
  public.service_categories,
  public.services,
  public.process_stages,
  public.clients,
  public.client_profiles,
  public.client_projects,
  public.project_timelines,
  public.client_public_highlights,
  public.studio_reels,
  public.studio_metrics,
  public.achievement_videos,
  public.social_links
TO salasar_app;

-- 5. Sequence privileges:
--    Current schema uses UUID (`gen_random_uuid()`) and singleton integer keys,
--    so no sequences exist. If future migrations add SERIAL/IDENTITY columns,
--    grant USAGE, SELECT explicitly on only those named sequences.

-- 6. Automated Least-Privilege Guard (Role Membership & Ownership Audit)
--    Aborts transaction if `salasar_app` inherits/holds ANY parent role membership
--    (e.g., `neon_superuser`, `neondb_owner`, `pg_read_all_data`, `pg_write_all_data`)
--    or owns `neondb`, schema `public`, or any table in `public`.
DO $$
DECLARE
  app_oid          oid;
  parent_roles     text;
  owned_objects    text;
BEGIN
  SELECT oid INTO app_oid FROM pg_roles WHERE rolname = 'salasar_app';

  -- Check role memberships that could undermine least privilege (even with NOINHERIT,
  -- membership allows `SET ROLE <parent>` unless revoked).
  SELECT string_agg(r.rolname, ', ')
    INTO parent_roles
  FROM pg_auth_members m
  INNER JOIN pg_roles r ON r.oid = m.roleid
  WHERE m.member = app_oid;

  IF parent_roles IS NOT NULL THEN
    RAISE EXCEPTION
      'Least-privilege violation: salasar_app is a member of role(s): %. Revoke these memberships before granting runtime access.',
      parent_roles;
  END IF;

  -- Check ownership of database neondb
  IF EXISTS (SELECT 1 FROM pg_database WHERE datname = 'neondb' AND datdba = app_oid) THEN
    RAISE EXCEPTION 'Least-privilege violation: salasar_app must not own database neondb.';
  END IF;

  -- Check ownership of schema public
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'public' AND nspowner = app_oid) THEN
    RAISE EXCEPTION 'Least-privilege violation: salasar_app must not own schema public.';
  END IF;

  -- Check ownership of any table/view/sequence in schema public
  SELECT string_agg(c.relname, ', ')
    INTO owned_objects
  FROM pg_class c
  INNER JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relowner = app_oid;

  IF owned_objects IS NOT NULL THEN
    RAISE EXCEPTION
      'Least-privilege violation: salasar_app must not own public schema object(s): %.',
      owned_objects;
  END IF;
END $$;

COMMIT;

-- ============================================================================
-- Optional Post-Execution Verification Queries (Read-Only — Run Manually)
-- ============================================================================
-- 1) Confirm role flags & zero parent role memberships:
--    SELECT rolname, rolsuper, rolcreatedb, rolcreaterole, rolinherit, rolbypassrls
--    FROM pg_roles WHERE rolname = 'salasar_app';
--
--    SELECT r.rolname AS granted_parent_role
--    FROM pg_auth_members m
--    JOIN pg_roles r ON r.oid = m.roleid
--    JOIN pg_roles u ON u.oid = m.member
--    WHERE u.rolname = 'salasar_app';
--
-- 2) Confirm database-level privileges (should allow CONNECT only, no CREATE/TEMP):
--    SELECT
--      has_database_privilege('salasar_app', 'neondb', 'CONNECT') AS can_connect,
--      has_database_privilege('salasar_app', 'neondb', 'CREATE')  AS can_create_db_objects,
--      has_database_privilege('salasar_app', 'neondb', 'TEMP')    AS can_create_temp;
--    -- Note: If `can_create_temp` is true due to default PUBLIC grants on neondb,
--    -- evaluate `REVOKE TEMP ON DATABASE neondb FROM PUBLIC;` if strict temp-table
--    -- restriction is desired.
--
-- 3) Confirm column-level privileges on public.admin_users:
--    SELECT column_name, privilege_type
--    FROM information_schema.column_privileges
--    WHERE grantee = 'salasar_app' AND table_schema = 'public' AND table_name = 'admin_users'
--    ORDER BY privilege_type, column_name;
