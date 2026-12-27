# SALASAR Studio — Database Relationships, Constraints & Indexes

This document defines all entity relationships, foreign-key delete rules (`CASCADE`, `RESTRICT`, `SET NULL`, and column-scoped `SET NULL`), uniqueness constraints, and query indexes across all **18 tables** in `database/migrations/001_initial_neon_schema.sql`.

---

## 1. Entity Relationship Diagram

```mermaid
erDiagram
    admin_users ||--o{ admin_sessions : "owns sessions"
    admin_users ||--o{ media_assets : "uploads"
    admin_users ||--o{ client_public_highlights : "created by"
    admin_users ||--o{ studio_profile : "last updated by"
    admin_users ||--o{ contact_details : "last updated by"
    admin_users ||--o{ site_settings : "last updated by"

    service_categories ||--o{ services : "categorizes"

    clients ||--o| client_profiles : "has private profile (1:1)"
    clients ||--o{ client_projects : "owns projects"
    clients ||--o{ project_timelines : "has private milestones"
    clients ||--o{ client_public_highlights : "has curated public highlights"
    clients ||--o{ achievement_videos : "featured in"

    client_projects ||--o{ project_timelines : "optional project link"
    client_projects ||--o{ client_public_highlights : "same-client highlight link"
    client_projects ||--o{ achievement_videos : "optional achievement link"

    process_stages ||--o{ client_projects : "current stage"
    process_stages ||--o{ project_timelines : "milestone stage"
    process_stages ||--o{ client_public_highlights : "optional stage tag"

    media_assets ||--o{ media_assets : "optional thumbnail (self-FK)"
    media_assets ||--o{ studio_profile : "logo & founder photo"
    media_assets ||--o{ clients : "client logo"
    media_assets ||--o{ client_profiles : "private video & thumb"
    media_assets ||--o{ client_projects : "video & thumb"
    media_assets ||--o{ client_public_highlights : "highlight media & thumb"
    media_assets ||--o{ process_stages : "stage artwork"
    media_assets ||--o{ studio_reels : "video & thumb"
    media_assets ||--o{ achievement_videos : "video & thumb"
```

---

## 2. Foreign Keys & Referential Delete Rules

| Child Table | Foreign Key Column(s) | Referenced Parent | Cardinality | On Delete Rule | Architectural Rationale |
|---|---|---|---|---|---|
| `admin_sessions` | `admin_user_id` | `admin_users(id)` | `N:1` | `ON DELETE CASCADE` | Deleting an admin immediately invalidates all sessions. |
| `media_assets` | `uploaded_by` | `admin_users(id)` | `N:1` | `ON DELETE SET NULL` | Preserves studio media catalog if an admin is removed. |
| `media_assets` | `thumbnail_media_id` | `media_assets(id)` | `N:1` | `ON DELETE SET NULL` | Deleting a custom thumbnail clears the pointer without deleting the parent video/embed; direct self-reference is blocked by `chk_media_assets_no_direct_self_thumb` and multi-hop cycles by `trg_media_assets_prevent_thumbnail_cycle`. |
| `studio_profile` | `updated_by` | `admin_users(id)` | `N:1` | `ON DELETE SET NULL` | Audit attribution clears safely. |
| `contact_details` | `updated_by` | `admin_users(id)` | `N:1` | `ON DELETE SET NULL` | Audit attribution clears safely. |
| `site_settings` | `updated_by` | `admin_users(id)` | `N:1` | `ON DELETE SET NULL` | Audit attribution clears safely. |
| `services` | `category_id` | `service_categories(id)` | `N:1` | `ON DELETE RESTRICT` | Prevents accidental mass deletion of services when removing a category. |
| `client_profiles` | `client_id` | `clients(id)` | `1:1` | `ON DELETE CASCADE` | Private profile belongs strictly to its parent client. |
| `client_projects` | `client_id` | `clients(id)` | `N:1` | `ON DELETE CASCADE` | Projects belong to their parent client. |
| `client_projects` | `current_stage_id` | `process_stages(id)` | `N:1` | `ON DELETE SET NULL` | Removing a stage preserves projects. |
| `project_timelines` | `client_id` | `clients(id)` | `N:1` | `ON DELETE CASCADE` | Internal timelines belong to their parent client. |
| `project_timelines` | `project_id` | `client_projects(id)` | `N:1` | `ON DELETE SET NULL` | Deleting a single project retains client-level milestone history. |
| `project_timelines` | `stage_id` | `process_stages(id)` | `N:1` | `ON DELETE SET NULL` | Removing a stage retains timeline history. |
| `client_public_highlights` | `client_id` | `clients(id)` | `N:1` | `ON DELETE CASCADE` | Curated public highlights belong to their parent client. |
| `client_public_highlights` | `(client_project_id, client_id)` | `client_projects(id, client_id)` | `N:1` | `ON DELETE SET NULL (client_project_id)` | **Composite same-client FK:** guarantees at the database level that any linked project belongs to the exact same `client_id`, while preserving the highlight if the linked project is later deleted (PostgreSQL 15+ column-scoped `SET NULL`). |
| `client_public_highlights` | `process_stage_id` | `process_stages(id)` | `N:1` | `ON DELETE SET NULL` | Removing a stage retains the curated highlight. |
| `client_public_highlights` | `created_by` | `admin_users(id)` | `N:1` | `ON DELETE SET NULL` | Audit attribution clears safely. |
| `achievement_videos` | `client_id` | `clients(id)` | `N:1` | `ON DELETE SET NULL` | Studio achievement showcases survive client archival/removal. |
| `achievement_videos` | `project_id` & `(project_id, client_id)` | `client_projects(id)` & `client_projects(id, client_id)` | `N:1` | `ON DELETE SET NULL` / `ON DELETE SET NULL (project_id)` | Achievement showcases survive project removal; composite FK enforces same-client ownership whenever both `client_id` and `project_id` are non-null while preserving valid rows where either is intentionally `NULL`. |
| Portfolio media FKs (`*_media_id` / `media_asset_id` across 8 tables) | `*_media_id` | `media_assets(id)` | `N:1` | `ON DELETE SET NULL` | Deleting a media asset clears the pointer cleanly rather than cascading deletion onto portfolio entities. |

---

## 3. Primary Keys & Unique Constraints

| Table | Primary Key | Unique Constraints / Partial Unique Indexes |
|---|---|---|
| `admin_users` | `id (uuid)` | `UNIQUE (email)` (normalized lowercase enforced by `CHECK`) |
| `admin_sessions` | `id (uuid)` | `UNIQUE (token_hash)` |
| `media_assets` | `id (uuid)` | Partial `UNIQUE INDEX uq_media_assets_r2_bucket_key (bucket_name, object_key) WHERE source_type = 'r2_upload'` |
| `studio_profile` | `id (integer = 1)` | Singleton `CHECK (id = 1)` |
| `contact_details` | `id (integer = 1)` | Singleton `CHECK (id = 1)` |
| `site_settings` | `key (text)` | PK guarantees unique setting key |
| `service_categories` | `id (uuid)` | `UNIQUE (name)` |
| `services` | `id (uuid)` | `UNIQUE (category_id, name)` |
| `process_stages` | `id (uuid)` | `UNIQUE (stage_number)` |
| `clients` | `id (uuid)` | `UNIQUE (slug)` |
| `client_profiles` | `id (uuid)` | `UNIQUE (client_id)` (1:1 with `clients`) |
| `client_projects` | `id (uuid)` | `UNIQUE (id, client_id)` (enables same-client composite FK) |
| `project_timelines` | `id (uuid)` | — |
| `client_public_highlights` | `id (uuid)` | — |
| `studio_reels` | `id (uuid)` | — |
| `studio_metrics` | `id (uuid)` | — |
| `achievement_videos` | `id (uuid)` | — |
| `social_links` | `id (uuid)` | `UNIQUE (platform)` (normalized lowercase enforced by `CHECK`) |

---

## 4. Index Strategy (21 Indexes Total)

| Index Name | Table | Columns / Condition | Query Served |
|---|---|---|---|
| `idx_admin_sessions_user_active` | `admin_sessions` | `(admin_user_id, expires_at)` `WHERE revoked_at IS NULL` | Fast active-session lookup & per-admin revocation |
| `uq_media_assets_r2_bucket_key` | `media_assets` | `UNIQUE (bucket_name, object_key)` `WHERE source_type = 'r2_upload'` | Prevents duplicate R2 object registrations while allowing `NULL` keys on embeds |
| `idx_media_assets_category_visibility` | `media_assets` | `(category, visibility, status, display_order, created_at DESC)` | Media Manager filtering, ordering & public eligibility lookup |
| `idx_media_assets_source_type` | `media_assets` | `(source_type, provider)` | Filtering R2 uploads vs Instagram/YouTube embeds |
| `idx_media_assets_external_id` | `media_assets` | `(provider, external_media_id)` `WHERE external_media_id IS NOT NULL` | Fast lookup & duplicate detection for Instagram shortcodes and YouTube video IDs |
| `idx_services_category_order` | `services` | `(category_id, display_order)` | Container 02 grouped service lookup |
| `idx_services_active_order` | `services` | `(display_order)` `WHERE is_active = true` | Public active services query |
| `idx_process_stages_active_order` | `process_stages` | `(stage_number)` `WHERE is_active = true` | Container 04 ordered five-zone fetch |
| `idx_clients_active_order` | `clients` | `(display_order)` `WHERE is_active = true` | Containers 03 & 05 shared active clients list |
| `idx_client_projects_client_published` | `client_projects` | `(client_id, published_at DESC)` `WHERE is_published = true` | Public published projects per active client |
| `idx_client_projects_stage_id` | `client_projects` | `(current_stage_id)` `WHERE current_stage_id IS NOT NULL` | Admin filtering by workflow stage |
| `idx_project_timelines_client_order` | `project_timelines` | `(client_id, display_order)` | Admin private milestone view per client |
| `idx_project_timelines_project_id` | `project_timelines` | `(project_id)` `WHERE project_id IS NOT NULL` | Project-level private milestone lookup |
| `idx_client_public_highlights_public_order` | `client_public_highlights` | `(client_id, display_order)` `WHERE is_public = true AND is_published = true` | Container 05 curated public client highlights query |
| `idx_client_public_highlights_project_id` | `client_public_highlights` | `(client_project_id)` `WHERE client_project_id IS NOT NULL` | Highlight lookup by linked project |
| `idx_client_public_highlights_media_id` | `client_public_highlights` | `(media_asset_id)` `WHERE media_asset_id IS NOT NULL` | Media usage tracking / safe cleanup check |
| `idx_studio_reels_active_order` | `studio_reels` | `(display_order)` `WHERE is_active = true` | Container 06 Growth reels ordered list |
| `idx_studio_metrics_public_order` | `studio_metrics` | `(display_order)` `WHERE is_public = true` | Container 06 Dashboard public KPIs |
| `idx_achievement_videos_published_views` | `achievement_videos` | `(total_views DESC)` `WHERE is_published = true` | Container 06 Top-3 achievements ranking |
| `idx_achievement_videos_client_id` | `achievement_videos` | `(client_id)` `WHERE client_id IS NOT NULL` | Admin achievement lookup by client |
| `idx_social_links_active_order` | `social_links` | `(display_order)` `WHERE is_active = true` | Container 07 active social blocks |
