import { getDatabasePool } from '../config/database.js';
import { ApiError } from '../utils/ApiError.js';
import { getPublicMainPageAppearance } from './appearance.model.js';

function mapNeonError(err) {
  if (err?.code === '42P01') {
    return new ApiError(
      503,
      'Neon database schema is not migrated yet. Execute database/migrations/001_initial_neon_schema.sql after approval to enable database persistence.',
      'SCHEMA_NOT_MIGRATED',
    );
  }
  if (err?.code === '23505') {
    return new ApiError(409, 'A record with that unique value already exists.', 'DUPLICATE_RECORD');
  }
  if (err?.code === '23503') {
    return new ApiError(
      400,
      'Referenced record does not exist or cannot be deleted while still referenced.',
      'FOREIGN_KEY_VIOLATION',
    );
  }
  if (err?.code === '23514') {
    return new ApiError(400, 'Submitted data violates a database integrity constraint.', 'CHECK_VIOLATION');
  }
  return err;
}

async function runInTransaction(fn) {
  const pool = getDatabasePool();
  let client;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    if (client) {
      await client.query('ROLLBACK').catch(() => {});
    }
    throw mapNeonError(err);
  } finally {
    if (client) client.release();
  }
}

async function queryRows(sql, params = []) {
  const pool = getDatabasePool();
  try {
    const result = await pool.query(sql, params);
    return result.rows;
  } catch (err) {
    throw mapNeonError(err);
  }
}

function buildDynamicUpdate(table, id, allowedMap, payload, returning = '*') {
  const sets = [];
  const params = [id];

  for (const [jsKey, colSpec] of Object.entries(allowedMap)) {
    if (payload[jsKey] === undefined) continue;
    const col = typeof colSpec === 'string' ? colSpec : colSpec.col;
    const cast = typeof colSpec === 'object' && colSpec.cast ? colSpec.cast : '';
    const value =
      typeof colSpec === 'object' && colSpec.json ? JSON.stringify(payload[jsKey] ?? {}) : payload[jsKey];
    params.push(value);
    sets.push(`${col} = $${params.length}${cast}`);
  }

  if (sets.length === 0) return null;

  return {
    sql: `UPDATE public.${table} SET ${sets.join(', ')} WHERE id = $1 RETURNING ${returning}`,
    params,
  };
}

// ============================================================================
// PUBLIC READ-ONLY QUERIES (STRICTLY PUBLISHED / ACTIVE / PUBLIC ONLY)
// Never joins or exposes admin_users, admin_sessions, client_profiles, or project_timelines.
// ============================================================================

export async function listPublicClientHighlights({ clientId = null } = {}) {
  const params = [];
  let clientFilter = '';
  if (clientId) {
    params.push(clientId);
    clientFilter = `AND h.client_id = $${params.length}`;
  }

  // Enforces all 5 Container 05 security conditions:
  // 1. h.is_public = true
  // 2. h.is_published = true
  // 3. parent client c.is_active = true
  // 4. any linked project is published and belongs to the same client
  // 5. any returned media_asset / thumbnail is explicitly public + published
  return queryRows(
    `
    SELECT
      h.id,
      h.client_id,
      c.name AS client_name,
      c.slug AS client_slug,
      h.client_project_id,
      cp.project_name,
      h.title,
      h.description,
      h.highlight_type,
      h.display_date,
      h.display_order,
      CASE WHEN ma.id IS NOT NULL THEN h.media_asset_id ELSE NULL END AS media_asset_id,
      ma.source_type AS media_source_type,
      ma.provider AS media_provider,
      ma.source_url AS media_source_url,
      ma.embed_url AS media_embed_url,
      ma.public_url AS media_public_url,
      ma.aspect_ratio AS media_aspect_ratio,
      CASE WHEN tm.id IS NOT NULL THEN h.thumbnail_media_id ELSE NULL END AS thumbnail_media_id,
      tm.public_url AS thumbnail_public_url
    FROM public.client_public_highlights h
    INNER JOIN public.clients c
      ON c.id = h.client_id
     AND c.is_active = true
    LEFT JOIN public.client_projects cp
      ON cp.id = h.client_project_id
     AND cp.client_id = h.client_id
     AND cp.is_published = true
    LEFT JOIN public.media_assets ma
      ON ma.id = h.media_asset_id
     AND ma.visibility = 'public'
     AND ma.status = 'published'
    LEFT JOIN public.media_assets tm
      ON tm.id = h.thumbnail_media_id
     AND tm.visibility = 'public'
     AND tm.status = 'published'
    WHERE h.is_public = true
      AND h.is_published = true
      AND (h.client_project_id IS NULL OR cp.id IS NOT NULL)
      ${clientFilter}
    ORDER BY h.display_order ASC, h.display_date DESC NULLS LAST, h.created_at DESC
    `,
    params,
  );
}

const PUBLIC_PORTFOLIO_SNAPSHOT_SQL = `
  SELECT json_build_object(
    'contactDetails', (
      SELECT row_to_json(t)
      FROM (
        SELECT id, contact_name, phone, email, whatsapp_url, updated_at
        FROM public.contact_details
        WHERE id = 1
        LIMIT 1
      ) t
    ),
    'siteSettings', COALESCE((
      SELECT json_agg(row_to_json(t))
      FROM (
        SELECT key, value, updated_at
        FROM public.site_settings
        WHERE is_public = true
        ORDER BY key ASC
      ) t
    ), '[]'::json),
    'clients', COALESCE((
      SELECT json_agg(row_to_json(t))
      FROM (
        SELECT id, name, slug, logo_url, logo_media_id, industry, start_date, description,
               is_open, display_order
        FROM public.clients
        WHERE is_active = true
        ORDER BY display_order ASC, name ASC
      ) t
    ), '[]'::json),
    'clientProjects', COALESCE((
      SELECT json_agg(row_to_json(t))
      FROM (
        SELECT p.id, p.client_id, p.project_name, p.project_description,
               p.first_video_url, p.video_media_id, p.thumbnail_url, p.thumbnail_media_id,
               p.platform, p.published_at, p.display_order
        FROM public.client_projects p
        INNER JOIN public.clients c ON c.id = p.client_id AND c.is_active = true
        WHERE p.is_published = true
        ORDER BY p.display_order ASC, p.published_at DESC NULLS LAST, p.created_at DESC
      ) t
    ), '[]'::json),
    'publicHighlights', COALESCE((
      SELECT json_agg(row_to_json(t))
      FROM (
        SELECT
          h.id,
          h.client_id,
          c.name AS client_name,
          c.slug AS client_slug,
          h.client_project_id,
          cp.project_name,
          h.title,
          h.description,
          h.highlight_type,
          h.display_date,
          h.display_order,
          CASE WHEN ma.id IS NOT NULL THEN h.media_asset_id ELSE NULL END AS media_asset_id,
          ma.source_type AS media_source_type,
          ma.provider AS media_provider,
          ma.source_url AS media_source_url,
          ma.embed_url AS media_embed_url,
          ma.public_url AS media_public_url,
          ma.aspect_ratio AS media_aspect_ratio,
          CASE WHEN tm.id IS NOT NULL THEN h.thumbnail_media_id ELSE NULL END AS thumbnail_media_id,
          tm.public_url AS thumbnail_public_url
        FROM public.client_public_highlights h
        INNER JOIN public.clients c
          ON c.id = h.client_id
         AND c.is_active = true
        LEFT JOIN public.client_projects cp
          ON cp.id = h.client_project_id
         AND cp.client_id = h.client_id
         AND cp.is_published = true
        LEFT JOIN public.media_assets ma
          ON ma.id = h.media_asset_id
         AND ma.visibility = 'public'
         AND ma.status = 'published'
        LEFT JOIN public.media_assets tm
          ON tm.id = h.thumbnail_media_id
         AND tm.visibility = 'public'
         AND tm.status = 'published'
        WHERE h.is_public = true
          AND h.is_published = true
          AND (h.client_project_id IS NULL OR cp.id IS NOT NULL)
        ORDER BY h.display_order ASC, h.display_date DESC NULLS LAST, h.created_at DESC
      ) t
    ), '[]'::json),
    'reels', COALESCE((
      SELECT json_agg(row_to_json(t))
      FROM (
        SELECT id, title, description, project_reference, project_id, thumbnail_url,
               thumbnail_media_id, video_url, video_media_id, display_order, is_active
        FROM public.studio_reels
        WHERE is_active = true
        ORDER BY display_order ASC, created_at DESC
      ) t
    ), '[]'::json),
    'metrics', COALESCE((
      SELECT json_agg(row_to_json(t))
      FROM (
        SELECT id, metric_key, label, value, unit, period, description, display_order, updated_at
        FROM public.studio_metrics
        WHERE is_public = true
        ORDER BY display_order ASC, created_at ASC
      ) t
    ), '[]'::json),
    'metricHistory', COALESCE((
      SELECT json_agg(row_to_json(t))
      FROM (
        SELECT id, metric_type, period_start, period_end, value::float8 AS value, unit, source, updated_at
        FROM public.studio_metric_history
        WHERE is_public = true
        ORDER BY period_start ASC, period_end ASC, metric_type ASC
      ) t
    ), '[]'::json),
    'platformMetrics', COALESCE((
      SELECT json_agg(row_to_json(t))
      FROM (
        SELECT id, platform, metric_type, value::float8 AS value, unit, period_start, period_end,
               source, display_order, updated_at
        FROM public.studio_platform_metrics
        WHERE is_public = true
        ORDER BY display_order ASC, lower(btrim(platform)) ASC, metric_type ASC, period_start DESC NULLS LAST
      ) t
    ), '[]'::json),
    'achievements', COALESCE((
      SELECT json_agg(row_to_json(t))
      FROM (
        SELECT id, client_id, project_id, campaign_name, title, thumbnail_url, thumbnail_media_id,
               video_url, video_media_id, platform, total_views, reach, display_order, is_published
        FROM public.achievement_videos
        WHERE is_published = true
        ORDER BY total_views DESC, display_order ASC, created_at DESC
      ) t
    ), '[]'::json),
    'socialLinks', COALESCE((
      SELECT json_agg(row_to_json(t))
      FROM (
        SELECT id, platform, label, url, icon, display_order
        FROM public.social_links
        WHERE is_active = true
        ORDER BY display_order ASC, platform ASC
      ) t
    ), '[]'::json),
    'mediaAssets', COALESCE((
      SELECT json_agg(row_to_json(t))
      FROM (
        SELECT id, source_type, provider, category, title, source_url, embed_url,
               external_media_id, aspect_ratio, embed_metadata, public_url, mime_type,
               size_bytes, width, height, thumbnail_media_id, display_order
        FROM public.media_assets
        WHERE visibility = 'public' AND status = 'published'
        ORDER BY display_order ASC, created_at DESC
      ) t
    ), '[]'::json)
  ) AS snapshot
`;

export async function getPublicPortfolioSnapshot() {
  const [rows, mainPageAppearance] = await Promise.all([
    queryRows(PUBLIC_PORTFOLIO_SNAPSHOT_SQL),
    getPublicMainPageAppearance(),
  ]);

  const snap = rows[0]?.snapshot ?? {};
  return {
    contactDetails: snap.contactDetails ?? null,
    siteSettings: snap.siteSettings ?? [],
    clients: snap.clients ?? [],
    clientProjects: snap.clientProjects ?? [],
    publicHighlights: snap.publicHighlights ?? [],
    reels: snap.reels ?? [],
    metrics: snap.metrics ?? [],
    metricHistory: snap.metricHistory ?? [],
    platformMetrics: snap.platformMetrics ?? [],
    achievements: snap.achievements ?? [],
    socialLinks: snap.socialLinks ?? [],
    mediaAssets: snap.mediaAssets ?? [],
    mainPageAppearance,
  };
}

// ============================================================================
// ADMIN SNAPSHOT (DYNAMIC CONTAINERS 03, 05, 06, 07 + PRIVATE CLIENT RECORDS)
// Consolidated into a single Neon round-trip to prevent pool queuing on max=10.
// ============================================================================

const ADMIN_DASHBOARD_SNAPSHOT_SQL = `
  SELECT json_build_object(
    'contactDetails', (
      SELECT row_to_json(t)
      FROM (SELECT * FROM public.contact_details WHERE id = 1 LIMIT 1) t
    ),
    'siteSettings', COALESCE((
      SELECT json_agg(row_to_json(t))
      FROM (SELECT * FROM public.site_settings ORDER BY key ASC) t
    ), '[]'::json),
    'clients', COALESCE((
      SELECT json_agg(row_to_json(t))
      FROM (SELECT * FROM public.clients ORDER BY display_order ASC, name ASC) t
    ), '[]'::json),
    'clientProfiles', COALESCE((
      SELECT json_agg(row_to_json(t))
      FROM (SELECT * FROM public.client_profiles ORDER BY created_at DESC) t
    ), '[]'::json),
    'clientProjects', COALESCE((
      SELECT json_agg(row_to_json(t))
      FROM (SELECT * FROM public.client_projects ORDER BY display_order ASC, published_at DESC NULLS LAST, created_at DESC) t
    ), '[]'::json),
    'projectTimelines', COALESCE((
      SELECT json_agg(row_to_json(t))
      FROM (SELECT * FROM public.project_timelines ORDER BY display_order ASC, milestone_date ASC NULLS LAST) t
    ), '[]'::json),
    'clientPublicHighlights', COALESCE((
      SELECT json_agg(row_to_json(t))
      FROM (SELECT * FROM public.client_public_highlights ORDER BY display_order ASC, created_at DESC) t
    ), '[]'::json),
    'reels', COALESCE((
      SELECT json_agg(row_to_json(t))
      FROM (SELECT * FROM public.studio_reels ORDER BY display_order ASC, created_at DESC) t
    ), '[]'::json),
    'metrics', COALESCE((
      SELECT json_agg(row_to_json(t))
      FROM (SELECT * FROM public.studio_metrics ORDER BY display_order ASC, created_at ASC) t
    ), '[]'::json),
    'metricHistory', COALESCE((
      SELECT json_agg(row_to_json(t))
      FROM (
        SELECT id, metric_type, period_start, period_end, value::float8 AS value, unit, source,
               verification_notes, is_public, created_at, updated_at
        FROM public.studio_metric_history
        ORDER BY period_start DESC, period_end DESC, metric_type ASC
      ) t
    ), '[]'::json),
    'platformMetrics', COALESCE((
      SELECT json_agg(row_to_json(t))
      FROM (
        SELECT id, platform, metric_type, value::float8 AS value, unit, period_start, period_end,
               source, verification_notes, display_order, is_public, created_at, updated_at
        FROM public.studio_platform_metrics
        ORDER BY display_order ASC, lower(btrim(platform)) ASC, metric_type ASC, period_start DESC NULLS LAST
      ) t
    ), '[]'::json),
    'achievements', COALESCE((
      SELECT json_agg(row_to_json(t))
      FROM (SELECT * FROM public.achievement_videos ORDER BY total_views DESC, display_order ASC, created_at DESC) t
    ), '[]'::json),
    'socialLinks', COALESCE((
      SELECT json_agg(row_to_json(t))
      FROM (SELECT * FROM public.social_links ORDER BY display_order ASC, platform ASC) t
    ), '[]'::json),
    'mediaAssets', COALESCE((
      SELECT json_agg(row_to_json(t))
      FROM (
        SELECT id, source_type, provider, category, title, source_url, embed_url,
               external_media_id, aspect_ratio, embed_metadata, public_url, bucket_name,
               object_key, original_filename, mime_type, size_bytes, etag,
               thumbnail_media_id, visibility, status, display_order, uploaded_by,
               created_at, updated_at
        FROM public.media_assets
        ORDER BY display_order ASC, created_at DESC
      ) t
    ), '[]'::json)
  ) AS snapshot
`;

export async function getAdminDashboardSnapshot() {
  const rows = await queryRows(ADMIN_DASHBOARD_SNAPSHOT_SQL);
  const snap = rows[0]?.snapshot ?? {};

  return {
    contactDetails: snap.contactDetails ?? null,
    siteSettings: snap.siteSettings ?? [],
    clients: snap.clients ?? [],
    clientProfiles: snap.clientProfiles ?? [],
    clientProjects: snap.clientProjects ?? [],
    projectTimelines: snap.projectTimelines ?? [],
    clientPublicHighlights: snap.clientPublicHighlights ?? [],
    reels: snap.reels ?? [],
    metrics: snap.metrics ?? [],
    metricHistory: snap.metricHistory ?? [],
    platformMetrics: snap.platformMetrics ?? [],
    achievements: snap.achievements ?? [],
    socialLinks: snap.socialLinks ?? [],
    mediaAssets: snap.mediaAssets ?? [],
  };
}

// ============================================================================
// 1. CONTACT DETAILS (Container 07 Singleton)
// ============================================================================

export async function upsertContactDetails(payload, adminId = null) {
  return runInTransaction(async (client) => {
    const contactRes = await client.query(
      `
      INSERT INTO public.contact_details (id, contact_name, phone, email, whatsapp_url, updated_by)
      VALUES (1, $1, $2, $3, $4, $5)
      ON CONFLICT (id) DO UPDATE SET
        contact_name = EXCLUDED.contact_name,
        phone = EXCLUDED.phone,
        email = EXCLUDED.email,
        whatsapp_url = EXCLUDED.whatsapp_url,
        updated_by = EXCLUDED.updated_by
      RETURNING *
      `,
      [
        payload.contactName ?? 'Hardik Sharda',
        payload.phone ?? '',
        payload.email ?? '',
        payload.whatsappUrl ?? null,
        adminId,
      ],
    );

    const settingPairs = [
      ['contact_name', payload.contactName ?? ''],
      ['contact_phone', payload.phone ?? ''],
      ['contact_email', payload.email ?? ''],
      ['contact_whatsapp_url', payload.whatsappUrl ?? ''],
    ];

    for (const [key, value] of settingPairs) {
      await client.query(
        `
        INSERT INTO public.site_settings (key, value, is_public, updated_by)
        VALUES ($1, $2, true, $3)
        ON CONFLICT (key) DO UPDATE SET
          value = EXCLUDED.value,
          updated_by = EXCLUDED.updated_by
        `,
        [key, value, adminId],
      );
    }

    return contactRes.rows[0];
  });
}

// ============================================================================
// 2. CLIENTS, PRIVATE PROFILES/TIMELINES, PROJECTS & PUBLIC HIGHLIGHTS (03 & 05)
// ============================================================================

export async function createClientWithProfile({
  name,
  slug,
  logoUrl = null,
  logoMediaId = null,
  industry = null,
  startDate = null,
  description = null,
  isOpen = true,
  displayOrder = 0,
  isActive = true,
  onboardingDate = null,
  socialStats = {},
}) {
  return runInTransaction(async (client) => {
    const clientRes = await client.query(
      `
      INSERT INTO public.clients
        (name, slug, logo_url, logo_media_id, industry, start_date, description, is_open, display_order, is_active)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING *
      `,
      [name, slug, logoUrl, logoMediaId, industry, startDate, description, isOpen, displayOrder, isActive],
    );

    const createdClient = clientRes.rows[0];

    const profileRes = await client.query(
      `
      INSERT INTO public.client_profiles (client_id, onboarding_date, social_stats)
      VALUES ($1, $2, $3::jsonb)
      RETURNING *
      `,
      [createdClient.id, onboardingDate ?? startDate ?? null, JSON.stringify(socialStats ?? {})],
    );

    return {
      client: createdClient,
      profile: profileRes.rows[0],
    };
  });
}

export async function updateClient(id, payload) {
  const built = buildDynamicUpdate(
    'clients',
    id,
    {
      name: 'name',
      slug: 'slug',
      logoUrl: 'logo_url',
      logoMediaId: 'logo_media_id',
      industry: 'industry',
      startDate: 'start_date',
      description: 'description',
      isOpen: 'is_open',
      displayOrder: 'display_order',
      isActive: 'is_active',
    },
    payload,
  );
  if (!built) return null;
  const rows = await queryRows(built.sql, built.params);
  return rows[0] ?? null;
}

export async function deleteClient(id) {
  const rows = await queryRows(`DELETE FROM public.clients WHERE id = $1 RETURNING id`, [id]);
  return rows[0] ?? null;
}

export async function getClientPrivateData(clientId) {
  const [profiles, timelines] = await Promise.all([
    queryRows(`SELECT * FROM public.client_profiles WHERE client_id = $1 LIMIT 1`, [clientId]),
    queryRows(
      `SELECT * FROM public.project_timelines
       WHERE client_id = $1
       ORDER BY display_order ASC, milestone_date ASC NULLS LAST`,
      [clientId],
    ),
  ]);
  return {
    profile: profiles[0] ?? null,
    timelines,
  };
}

export async function saveClientPrivateProfileAndTimelines(clientId, { profile = null, timelines = null }) {
  return runInTransaction(async (client) => {
    let savedProfile = null;
    if (profile) {
      const profileRes = await client.query(
        `
        INSERT INTO public.client_profiles (
          client_id, onboarding_date, first_project_video_url, first_project_video_media_id,
          video_thumbnail_url, video_thumbnail_media_id, social_stats, social_stats_updated_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, now())
        ON CONFLICT (client_id) DO UPDATE SET
          onboarding_date = EXCLUDED.onboarding_date,
          first_project_video_url = EXCLUDED.first_project_video_url,
          first_project_video_media_id = EXCLUDED.first_project_video_media_id,
          video_thumbnail_url = EXCLUDED.video_thumbnail_url,
          video_thumbnail_media_id = EXCLUDED.video_thumbnail_media_id,
          social_stats = EXCLUDED.social_stats,
          social_stats_updated_at = now()
        RETURNING *
        `,
        [
          clientId,
          profile.onboardingDate ?? null,
          profile.firstProjectVideoUrl ?? null,
          profile.firstProjectVideoMediaId ?? null,
          profile.videoThumbnailUrl ?? null,
          profile.videoThumbnailMediaId ?? null,
          JSON.stringify(profile.socialStats ?? {}),
        ],
      );
      savedProfile = profileRes.rows[0];
    }

    let savedTimelines = null;
    if (Array.isArray(timelines)) {
      await client.query(`DELETE FROM public.project_timelines WHERE client_id = $1`, [clientId]);
      savedTimelines = [];
      for (let i = 0; i < timelines.length; i += 1) {
        const item = timelines[i];
        const tRes = await client.query(
          `
          INSERT INTO public.project_timelines
            (client_id, project_id, milestone_date, title, description, display_order)
          VALUES ($1, $2, $3, $4, $5, $6)
          RETURNING *
          `,
          [
            clientId,
            item.projectId ?? null,
            item.milestoneDate ?? null,
            item.title,
            item.description ?? null,
            Number.isInteger(item.displayOrder) ? item.displayOrder : i,
          ],
        );
        savedTimelines.push(tRes.rows[0]);
      }
    }

    return {
      profile: savedProfile,
      timelines: savedTimelines,
    };
  });
}

export async function saveClientCorridorShowcase(
  clientId,
  { featuredProjectId = undefined, publicSocialStats = undefined, publishSocialStats = undefined },
  adminId = null,
) {
  return runInTransaction(async (client) => {
    const clientCheck = await client.query(
      `SELECT id FROM public.clients WHERE id = $1 LIMIT 1`,
      [clientId],
    );
    if (clientCheck.rows.length === 0) {
      throw new ApiError(404, 'Client not found.', 'NOT_FOUND');
    }

    let selectedProject = null;
    if (featuredProjectId !== undefined) {
      if (featuredProjectId) {
        const projRes = await client.query(
          `SELECT id, client_id, first_video_url, video_media_id, thumbnail_url, thumbnail_media_id
           FROM public.client_projects
           WHERE id = $1 AND client_id = $2
           LIMIT 1`,
          [featuredProjectId, clientId],
        );
        if (projRes.rows.length === 0) {
          throw new ApiError(
            400,
            'Featured project must belong to this client.',
            'INVALID_FEATURED_PROJECT',
          );
        }
        selectedProject = projRes.rows[0];
      }

      await client.query(
        `
        INSERT INTO public.site_settings (key, value, is_public, updated_by)
        VALUES ($1, $2, true, $3)
        ON CONFLICT (key) DO UPDATE SET
          value = EXCLUDED.value,
          is_public = true,
          updated_by = EXCLUDED.updated_by
        `,
        [`client_featured_project:${clientId}`, featuredProjectId ?? '', adminId],
      );

      // Keep admin client_profiles pointer aligned with selected project (never creates duplicate media rows)
      await client.query(
        `
        INSERT INTO public.client_profiles (
          client_id, first_project_video_url, first_project_video_media_id,
          video_thumbnail_url, video_thumbnail_media_id
        )
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (client_id) DO UPDATE SET
          first_project_video_url = EXCLUDED.first_project_video_url,
          first_project_video_media_id = EXCLUDED.first_project_video_media_id,
          video_thumbnail_url = EXCLUDED.video_thumbnail_url,
          video_thumbnail_media_id = EXCLUDED.video_thumbnail_media_id
        `,
        [
          clientId,
          selectedProject?.first_video_url ?? null,
          selectedProject?.video_media_id ?? null,
          selectedProject?.thumbnail_url ?? null,
          selectedProject?.thumbnail_media_id ?? null,
        ],
      );
    }

    let savedSocialPayload = null;
    if (publicSocialStats !== undefined || publishSocialStats !== undefined) {
      const sanitizedStats = {};
      if (publicSocialStats && typeof publicSocialStats === 'object') {
        for (const [k, v] of Object.entries(publicSocialStats)) {
          const cleanKey = String(k ?? '').trim().slice(0, 80);
          const cleanVal = String(v ?? '').trim().slice(0, 80);
          if (cleanKey && cleanVal) {
            sanitizedStats[cleanKey] = cleanVal;
          }
        }
      }

      const shouldPublish = Boolean(publishSocialStats) && Object.keys(sanitizedStats).length > 0;
      const nowIso = new Date().toISOString();
      savedSocialPayload = shouldPublish ? { stats: sanitizedStats, updatedAt: nowIso } : null;

      await client.query(
        `
        INSERT INTO public.site_settings (key, value, is_public, updated_by)
        VALUES ($1, $2, true, $3)
        ON CONFLICT (key) DO UPDATE SET
          value = EXCLUDED.value,
          is_public = true,
          updated_by = EXCLUDED.updated_by
        `,
        [
          `client_public_social_stats:${clientId}`,
          savedSocialPayload ? JSON.stringify(savedSocialPayload) : '',
          adminId,
        ],
      );

      if (publicSocialStats !== undefined) {
        await client.query(
          `
          INSERT INTO public.client_profiles (client_id, social_stats, social_stats_updated_at)
          VALUES ($1, $2::jsonb, now())
          ON CONFLICT (client_id) DO UPDATE SET
            social_stats = EXCLUDED.social_stats,
            social_stats_updated_at = now()
          `,
          [clientId, JSON.stringify(sanitizedStats)],
        );
      }
    }

    return {
      clientId,
      featuredProjectId: featuredProjectId ?? null,
      publicSocialStats: savedSocialPayload,
    };
  });
}

export async function createClientProject({
  clientId,
  projectName,
  projectDescription = null,
  firstVideoUrl = null,
  videoMediaId = null,
  thumbnailUrl = null,
  thumbnailMediaId = null,
  platform = null,
  publishedAt = null,
  displayOrder = 0,
  isPublished = false,
}) {
  const rows = await queryRows(
    `
    INSERT INTO public.client_projects (
      client_id, project_name, project_description,
      first_video_url, video_media_id, thumbnail_url, thumbnail_media_id,
      platform, published_at, display_order, is_published
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
    RETURNING *
    `,
    [
      clientId,
      projectName,
      projectDescription,
      firstVideoUrl,
      videoMediaId,
      thumbnailUrl,
      thumbnailMediaId,
      platform,
      publishedAt,
      displayOrder,
      isPublished,
    ],
  );
  return rows[0];
}

export async function updateClientProject(id, payload) {
  const built = buildDynamicUpdate(
    'client_projects',
    id,
    {
      clientId: 'client_id',
      projectName: 'project_name',
      projectDescription: 'project_description',
      firstVideoUrl: 'first_video_url',
      videoMediaId: 'video_media_id',
      thumbnailUrl: 'thumbnail_url',
      thumbnailMediaId: 'thumbnail_media_id',
      platform: 'platform',
      publishedAt: 'published_at',
      displayOrder: 'display_order',
      isPublished: 'is_published',
    },
    payload,
  );
  if (!built) return null;
  const rows = await queryRows(built.sql, built.params);
  return rows[0] ?? null;
}

export async function deleteClientProject(id) {
  const rows = await queryRows(`DELETE FROM public.client_projects WHERE id = $1 RETURNING id`, [id]);
  return rows[0] ?? null;
}

export async function createClientPublicHighlight(
  {
    clientId,
    clientProjectId = null,
    title,
    description = null,
    highlightType = 'milestone',
    displayDate = null,
    mediaAssetId = null,
    thumbnailMediaId = null,
    displayOrder = 0,
    isPublic = false,
    isPublished = false,
  },
  adminId = null,
) {
  const rows = await queryRows(
    `
    INSERT INTO public.client_public_highlights (
      client_id, client_project_id, title, description,
      highlight_type, display_date, media_asset_id, thumbnail_media_id,
      display_order, is_public, is_published, created_by
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
    RETURNING *
    `,
    [
      clientId,
      clientProjectId,
      title,
      description,
      highlightType,
      displayDate,
      mediaAssetId,
      thumbnailMediaId,
      displayOrder,
      isPublic,
      isPublished,
      adminId,
    ],
  );
  return rows[0];
}

export async function updateClientPublicHighlight(id, payload) {
  const built = buildDynamicUpdate(
    'client_public_highlights',
    id,
    {
      clientProjectId: 'client_project_id',
      title: 'title',
      description: 'description',
      highlightType: 'highlight_type',
      displayDate: 'display_date',
      mediaAssetId: 'media_asset_id',
      thumbnailMediaId: 'thumbnail_media_id',
      displayOrder: 'display_order',
      isPublic: 'is_public',
      isPublished: 'is_published',
    },
    payload,
  );
  if (!built) return null;
  const rows = await queryRows(built.sql, built.params);
  return rows[0] ?? null;
}

export async function deleteClientPublicHighlight(id) {
  const rows = await queryRows(
    `DELETE FROM public.client_public_highlights WHERE id = $1 RETURNING id`,
    [id],
  );
  return rows[0] ?? null;
}

// ============================================================================
// 3. STUDIO HUB: REELS, METRICS, ACHIEVEMENTS (Container 06)
// ============================================================================

export async function createStudioReel({
  title,
  description = null,
  projectReference = null,
  projectId = null,
  thumbnailUrl = null,
  thumbnailMediaId = null,
  videoUrl = null,
  videoMediaId = null,
  displayOrder = 0,
  isActive = true,
}) {
  const rows = await queryRows(
    `
    INSERT INTO public.studio_reels (
      title, description, project_reference, project_id, thumbnail_url, thumbnail_media_id,
      video_url, video_media_id, display_order, is_active
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    RETURNING *
    `,
    [
      title,
      description,
      projectReference,
      projectId,
      thumbnailUrl,
      thumbnailMediaId,
      videoUrl,
      videoMediaId,
      displayOrder,
      isActive,
    ],
  );
  return rows[0];
}

export async function updateStudioReel(id, payload) {
  const built = buildDynamicUpdate(
    'studio_reels',
    id,
    {
      title: 'title',
      description: 'description',
      projectReference: 'project_reference',
      projectId: 'project_id',
      thumbnailUrl: 'thumbnail_url',
      thumbnailMediaId: 'thumbnail_media_id',
      videoUrl: 'video_url',
      videoMediaId: 'video_media_id',
      displayOrder: 'display_order',
      isActive: 'is_active',
    },
    payload,
  );
  if (!built) return null;
  const rows = await queryRows(built.sql, built.params);
  return rows[0] ?? null;
}

export async function deleteStudioReel(id) {
  const rows = await queryRows(`DELETE FROM public.studio_reels WHERE id = $1 RETURNING id`, [id]);
  return rows[0] ?? null;
}

export async function createStudioMetric({
  metricKey = null,
  label,
  value,
  unit = null,
  period = null,
  description = null,
  displayOrder = 0,
  isPublic = true,
}) {
  const rows = await queryRows(
    `
    INSERT INTO public.studio_metrics
      (metric_key, label, value, unit, period, description, display_order, is_public)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    RETURNING *
    `,
    [metricKey, label, value, unit, period, description, displayOrder, isPublic],
  );
  return rows[0];
}

export async function updateStudioMetric(id, payload) {
  const built = buildDynamicUpdate(
    'studio_metrics',
    id,
    {
      metricKey: 'metric_key',
      label: 'label',
      value: 'value',
      unit: 'unit',
      period: 'period',
      description: 'description',
      displayOrder: 'display_order',
      isPublic: 'is_public',
    },
    payload,
  );
  if (!built) return null;
  const rows = await queryRows(built.sql, built.params);
  return rows[0] ?? null;
}

export async function deleteStudioMetric(id) {
  const rows = await queryRows(`DELETE FROM public.studio_metrics WHERE id = $1 RETURNING id`, [id]);
  return rows[0] ?? null;
}

// ============================================================================
// 3B. STUDIO METRIC HISTORY (Monthly Reach & Views Analytics)
// ============================================================================

export async function listPublicMetricHistory() {
  return queryRows(
    `SELECT id, metric_type, period_start, period_end, value::float8 AS value, unit, source, updated_at
     FROM public.studio_metric_history
     WHERE is_public = true
     ORDER BY period_start ASC, period_end ASC, metric_type ASC`,
  );
}

export async function createMetricHistory({
  metricType,
  periodStart,
  periodEnd,
  value,
  unit = null,
  source = null,
  verificationNotes = null,
  isPublic = false,
}) {
  const rows = await queryRows(
    `
    INSERT INTO public.studio_metric_history (
      metric_type, period_start, period_end, value, unit, source, verification_notes, is_public
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    RETURNING id, metric_type, period_start, period_end, value::float8 AS value, unit, source,
              verification_notes, is_public, created_at, updated_at
    `,
    [metricType, periodStart, periodEnd, value, unit, source, verificationNotes, isPublic],
  );
  return rows[0];
}

export async function updateMetricHistory(id, payload) {
  const built = buildDynamicUpdate(
    'studio_metric_history',
    id,
    {
      metricType: 'metric_type',
      periodStart: 'period_start',
      periodEnd: 'period_end',
      value: 'value',
      unit: 'unit',
      source: 'source',
      verificationNotes: 'verification_notes',
      isPublic: 'is_public',
    },
    payload,
    'id, metric_type, period_start, period_end, value::float8 AS value, unit, source, verification_notes, is_public, created_at, updated_at',
  );
  if (!built) return null;
  const rows = await queryRows(built.sql, built.params);
  return rows[0] ?? null;
}

export async function deleteMetricHistory(id) {
  const rows = await queryRows(
    `DELETE FROM public.studio_metric_history WHERE id = $1 RETURNING id`,
    [id],
  );
  return rows[0] ?? null;
}

// ============================================================================
// 3C. STUDIO PLATFORM METRICS (Channel Distribution Analytics)
// ============================================================================

export async function listPublicPlatformMetrics() {
  return queryRows(
    `SELECT id, platform, metric_type, value::float8 AS value, unit, period_start, period_end,
            source, display_order, updated_at
     FROM public.studio_platform_metrics
     WHERE is_public = true
     ORDER BY display_order ASC, lower(btrim(platform)) ASC, metric_type ASC, period_start DESC NULLS LAST`,
  );
}

export async function createPlatformMetric({
  platform,
  metricType,
  value,
  unit = null,
  periodStart = null,
  periodEnd = null,
  source = null,
  verificationNotes = null,
  displayOrder = 0,
  isPublic = false,
}) {
  const rows = await queryRows(
    `
    INSERT INTO public.studio_platform_metrics (
      platform, metric_type, value, unit, period_start, period_end,
      source, verification_notes, display_order, is_public
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    RETURNING id, platform, metric_type, value::float8 AS value, unit, period_start, period_end,
              source, verification_notes, display_order, is_public, created_at, updated_at
    `,
    [
      platform,
      metricType,
      value,
      unit,
      periodStart,
      periodEnd,
      source,
      verificationNotes,
      displayOrder,
      isPublic,
    ],
  );
  return rows[0];
}

export async function updatePlatformMetric(id, payload) {
  const built = buildDynamicUpdate(
    'studio_platform_metrics',
    id,
    {
      platform: 'platform',
      metricType: 'metric_type',
      value: 'value',
      unit: 'unit',
      periodStart: 'period_start',
      periodEnd: 'period_end',
      source: 'source',
      verificationNotes: 'verification_notes',
      displayOrder: 'display_order',
      isPublic: 'is_public',
    },
    payload,
    'id, platform, metric_type, value::float8 AS value, unit, period_start, period_end, source, verification_notes, display_order, is_public, created_at, updated_at',
  );
  if (!built) return null;
  const rows = await queryRows(built.sql, built.params);
  return rows[0] ?? null;
}

export async function deletePlatformMetric(id) {
  const rows = await queryRows(
    `DELETE FROM public.studio_platform_metrics WHERE id = $1 RETURNING id`,
    [id],
  );
  return rows[0] ?? null;
}

export async function getPublicDashboardAnalytics() {
  const [metrics, metricHistory, platformMetrics] = await Promise.all([
    queryRows(
      `SELECT id, metric_key, label, value, unit, period, description, display_order, updated_at
       FROM public.studio_metrics
       WHERE is_public = true
       ORDER BY display_order ASC, created_at ASC`,
    ),
    listPublicMetricHistory(),
    listPublicPlatformMetrics(),
  ]);
  return { metrics, metricHistory, platformMetrics };
}

export async function createAchievementVideo({
  clientId = null,
  projectId = null,
  campaignName = null,
  title,
  thumbnailUrl = null,
  thumbnailMediaId = null,
  videoUrl = null,
  videoMediaId = null,
  platform = null,
  totalViews = 0,
  reach = null,
  displayOrder = 0,
  isPublished = false,
}) {
  const rows = await queryRows(
    `
    INSERT INTO public.achievement_videos (
      client_id, project_id, campaign_name, title, thumbnail_url, thumbnail_media_id,
      video_url, video_media_id, platform, total_views, reach, display_order, is_published
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
    RETURNING *
    `,
    [
      clientId,
      projectId,
      campaignName,
      title,
      thumbnailUrl,
      thumbnailMediaId,
      videoUrl,
      videoMediaId,
      platform,
      totalViews,
      reach,
      displayOrder,
      isPublished,
    ],
  );
  return rows[0];
}

export async function updateAchievementVideo(id, payload) {
  const built = buildDynamicUpdate(
    'achievement_videos',
    id,
    {
      clientId: 'client_id',
      projectId: 'project_id',
      campaignName: 'campaign_name',
      title: 'title',
      thumbnailUrl: 'thumbnail_url',
      thumbnailMediaId: 'thumbnail_media_id',
      videoUrl: 'video_url',
      videoMediaId: 'video_media_id',
      platform: 'platform',
      totalViews: 'total_views',
      reach: 'reach',
      displayOrder: 'display_order',
      isPublished: 'is_published',
    },
    payload,
  );
  if (!built) return null;
  const rows = await queryRows(built.sql, built.params);
  return rows[0] ?? null;
}

export async function deleteAchievementVideo(id) {
  const rows = await queryRows(
    `DELETE FROM public.achievement_videos WHERE id = $1 RETURNING id`,
    [id],
  );
  return rows[0] ?? null;
}

// ============================================================================
// 6. SOCIAL LINKS (Container 07)
// ============================================================================

export async function createSocialLink({
  platform,
  label,
  url = null,
  icon = null,
  displayOrder = 0,
  isActive = true,
}) {
  const rows = await queryRows(
    `
    INSERT INTO public.social_links (platform, label, url, icon, display_order, is_active)
    VALUES ($1, $2, $3, $4, $5, $6)
    RETURNING *
    `,
    [platform, label, url, icon, displayOrder, isActive],
  );
  return rows[0];
}

export async function updateSocialLink(id, payload) {
  const built = buildDynamicUpdate(
    'social_links',
    id,
    {
      platform: 'platform',
      label: 'label',
      url: 'url',
      icon: 'icon',
      displayOrder: 'display_order',
      isActive: 'is_active',
    },
    payload,
  );
  if (!built) return null;
  const rows = await queryRows(built.sql, built.params);
  return rows[0] ?? null;
}

export async function deleteSocialLink(id) {
  const rows = await queryRows(`DELETE FROM public.social_links WHERE id = $1 RETURNING id`, [id]);
  return rows[0] ?? null;
}

export const defaultPortfolioModel = Object.freeze({
  listPublicClientHighlights,
  getPublicPortfolioSnapshot,
  getAdminDashboardSnapshot,
  upsertContactDetails,
  createClientWithProfile,
  updateClient,
  deleteClient,
  getClientPrivateData,
  saveClientPrivateProfileAndTimelines,
  saveClientCorridorShowcase,
  createClientProject,
  updateClientProject,
  deleteClientProject,
  createClientPublicHighlight,
  updateClientPublicHighlight,
  deleteClientPublicHighlight,
  createStudioReel,
  updateStudioReel,
  deleteStudioReel,
  createStudioMetric,
  updateStudioMetric,
  deleteStudioMetric,
  listPublicMetricHistory,
  createMetricHistory,
  updateMetricHistory,
  deleteMetricHistory,
  listPublicPlatformMetrics,
  createPlatformMetric,
  updatePlatformMetric,
  deletePlatformMetric,
  getPublicDashboardAnalytics,
  createAchievementVideo,
  updateAchievementVideo,
  deleteAchievementVideo,
  createSocialLink,
  updateSocialLink,
  deleteSocialLink,
});
