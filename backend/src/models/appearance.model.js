import { getDatabasePool } from '../config/database.js';
import { ApiError } from '../utils/ApiError.js';

export const DEFAULT_HEADING_COLOR = '#F5E6C3';
export const DEFAULT_BACKGROUND_FIT = 'cover';

function mapAppearanceError(err) {
  if (err?.code === '42P01') {
    return new ApiError(
      503,
      'Neon appearance schema is not migrated yet. Execute database/migrations/002_main_page_appearance.sql.',
      'SCHEMA_NOT_MIGRATED',
    );
  }
  if (err?.code === '23514') {
    return new ApiError(400, 'Submitted appearance value violates a database constraint.', 'CHECK_VIOLATION');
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
    throw mapAppearanceError(err);
  } finally {
    if (client) client.release();
  }
}

function formatPublicBackground(row) {
  if (!row || !row.active_id) return null;
  const deliveryUrl = row.active_public_url || `/api/media/${row.active_id}/content`;
  return {
    id: row.active_id,
    url: deliveryUrl,
    mimeType: row.active_mime_type,
    sizeBytes: row.active_size_bytes !== null ? Number(row.active_size_bytes) : null,
    width: row.active_width !== null ? Number(row.active_width) : null,
    height: row.active_height !== null ? Number(row.active_height) : null,
    updatedAt: row.active_updated_at,
  };
}

function formatAdminMedia(prefix, row) {
  const id = row?.[`${prefix}_id`];
  if (!id) return null;
  return {
    id,
    title: row[`${prefix}_title`],
    originalFilename: row[`${prefix}_original_filename`],
    mimeType: row[`${prefix}_mime_type`],
    sizeBytes: row[`${prefix}_size_bytes`] !== null ? Number(row[`${prefix}_size_bytes`]) : null,
    width: row[`${prefix}_width`] !== null ? Number(row[`${prefix}_width`]) : null,
    height: row[`${prefix}_height`] !== null ? Number(row[`${prefix}_height`]) : null,
    bucketName: row[`${prefix}_bucket_name`],
    objectKey: row[`${prefix}_object_key`],
    publicUrl: row[`${prefix}_public_url`],
    previewUrl:
      row[`${prefix}_visibility`] === 'public' && row[`${prefix}_status`] === 'published' && row[`${prefix}_public_url`]
        ? row[`${prefix}_public_url`]
        : `/api/media/admin/${id}/content`,
    visibility: row[`${prefix}_visibility`],
    status: row[`${prefix}_status`],
    uploadedBy: row[`${prefix}_uploaded_by`],
    createdAt: row[`${prefix}_created_at`],
    updatedAt: row[`${prefix}_updated_at`],
  };
}

const APPEARANCE_SELECT_SQL = `
  SELECT
    a.id,
    a.background_fit,
    a.portfolio_heading_color,
    a.updated_at,
    a.updated_by,

    act.id                AS active_id,
    act.title             AS active_title,
    act.original_filename AS active_original_filename,
    act.mime_type         AS active_mime_type,
    act.size_bytes        AS active_size_bytes,
    act.width             AS active_width,
    act.height            AS active_height,
    act.bucket_name       AS active_bucket_name,
    act.object_key        AS active_object_key,
    act.public_url        AS active_public_url,
    act.visibility        AS active_visibility,
    act.status            AS active_status,
    act.uploaded_by       AS active_uploaded_by,
    act.created_at        AS active_created_at,
    act.updated_at        AS active_updated_at,

    drf.id                AS draft_id,
    drf.title             AS draft_title,
    drf.original_filename AS draft_original_filename,
    drf.mime_type         AS draft_mime_type,
    drf.size_bytes        AS draft_size_bytes,
    drf.width             AS draft_width,
    drf.height            AS draft_height,
    drf.bucket_name       AS draft_bucket_name,
    drf.object_key        AS draft_object_key,
    drf.public_url        AS draft_public_url,
    drf.visibility        AS draft_visibility,
    drf.status            AS draft_status,
    drf.uploaded_by       AS draft_uploaded_by,
    drf.created_at        AS draft_created_at,
    drf.updated_at        AS draft_updated_at
  FROM public.main_page_appearance a
  LEFT JOIN public.media_assets act
    ON act.id = a.active_background_media_id
   AND act.source_type = 'r2_upload'
   AND act.category = 'main-background'
  LEFT JOIN public.media_assets drf
    ON drf.id = a.draft_background_media_id
   AND drf.source_type = 'r2_upload'
   AND drf.category = 'main-background'
  WHERE a.id = 1
  LIMIT 1
`;

async function queryAppearanceRow(runner) {
  const res = await runner.query(APPEARANCE_SELECT_SQL);
  return res.rows[0] ?? null;
}

/**
 * Public read-only appearance settings.
 * Strictly returns ONLY active published background (visibility = 'public' AND status = 'published')
 * and heading colour — NEVER exposes draft media, bucket names, object keys, or admin metadata.
 */
export async function getPublicMainPageAppearance() {
  const pool = getDatabasePool();
  try {
    const row = await queryAppearanceRow(pool);
    const activeIsPublic =
      row &&
      row.active_id &&
      row.active_visibility === 'public' &&
      row.active_status === 'published';

    return {
      background: activeIsPublic ? formatPublicBackground(row) : null,
      backgroundFit: row?.background_fit ?? DEFAULT_BACKGROUND_FIT,
      portfolioHeadingColor: row?.portfolio_heading_color ?? DEFAULT_HEADING_COLOR,
      defaultHeadingColor: DEFAULT_HEADING_COLOR,
      updatedAt: row?.updated_at ?? null,
    };
  } catch (err) {
    // Graceful fallback if migration 002 hasn't been applied in an isolated test DB
    if (err?.code === '42P01') {
      return {
        background: null,
        backgroundFit: DEFAULT_BACKGROUND_FIT,
        portfolioHeadingColor: DEFAULT_HEADING_COLOR,
        defaultHeadingColor: DEFAULT_HEADING_COLOR,
        updatedAt: null,
      };
    }
    throw mapAppearanceError(err);
  }
}

/**
 * Full admin appearance state including active background, unpublished draft preview,
 * heading colour, and pending R2 cleanup queue count.
 */
export async function getAdminMainPageAppearance() {
  const pool = getDatabasePool();
  try {
    const [row, cleanupRes] = await Promise.all([
      queryAppearanceRow(pool),
      pool.query(`SELECT COUNT(*)::int AS count FROM public.r2_cleanup_queue`),
    ]);

    return {
      activeBackground: row ? formatAdminMedia('active', row) : null,
      draftBackground: row ? formatAdminMedia('draft', row) : null,
      backgroundFit: row?.background_fit ?? DEFAULT_BACKGROUND_FIT,
      portfolioHeadingColor: row?.portfolio_heading_color ?? DEFAULT_HEADING_COLOR,
      defaultHeadingColor: DEFAULT_HEADING_COLOR,
      pendingCleanupCount: Number(cleanupRes.rows?.[0]?.count ?? 0),
      updatedAt: row?.updated_at ?? null,
    };
  } catch (err) {
    throw mapAppearanceError(err);
  }
}

/**
 * Attaches a freshly uploaded `main-background` media asset as the unpublished draft preview.
 * Does NOT affect the live public active background.
 * If a previous unpublished draft existed (and is not the active background), removes its DB row
 * and returns its R2 coordinates so the caller deletes the superseded draft object cleanly.
 */
export async function stageDraftBackground({ mediaAssetId, adminId = null }) {
  return runInTransaction(async (client) => {
    const existingRes = await client.query(
      `
      SELECT active_background_media_id, draft_background_media_id
      FROM public.main_page_appearance
      WHERE id = 1
      FOR UPDATE
      `,
    );
    const existing = existingRes.rows[0] ?? null;
    const prevDraftId = existing?.draft_background_media_id ?? null;
    const activeId = existing?.active_background_media_id ?? null;

    await client.query(
      `
      INSERT INTO public.main_page_appearance (id, draft_background_media_id, updated_by)
      VALUES (1, $1, $2)
      ON CONFLICT (id) DO UPDATE SET
        draft_background_media_id = EXCLUDED.draft_background_media_id,
        updated_by = EXCLUDED.updated_by
      `,
      [mediaAssetId, adminId],
    );

    let supersededDraftR2 = null;
    if (prevDraftId && prevDraftId !== mediaAssetId && prevDraftId !== activeId) {
      const delRes = await client.query(
        `
        DELETE FROM public.media_assets
        WHERE id = $1
          AND category = 'main-background'
          AND source_type = 'r2_upload'
        RETURNING id, bucket_name, object_key
        `,
        [prevDraftId],
      );
      if (delRes.rows[0]?.object_key) {
        supersededDraftR2 = {
          mediaAssetId: delRes.rows[0].id,
          bucketName: delRes.rows[0].bucket_name,
          objectKey: delRes.rows[0].object_key,
        };
      }
    }

    const row = await queryAppearanceRow(client);
    return {
      appearance: {
        activeBackground: row ? formatAdminMedia('active', row) : null,
        draftBackground: row ? formatAdminMedia('draft', row) : null,
        backgroundFit: row?.background_fit ?? DEFAULT_BACKGROUND_FIT,
        portfolioHeadingColor: row?.portfolio_heading_color ?? DEFAULT_HEADING_COLOR,
        defaultHeadingColor: DEFAULT_HEADING_COLOR,
        updatedAt: row?.updated_at ?? null,
      },
      supersededDraftR2,
    };
  });
}

/**
 * Atomically publishes a staged draft background as the single active main-page background.
 * - Promotes the new media asset to visibility = 'public', status = 'published'.
 * - Updates singleton `main_page_appearance.active_background_media_id`.
 * - Deletes the obsolete previous active background's DB metadata row AFTER switching pointers.
 * - Returns `supersededActiveR2` so the caller deletes the old R2 file ONLY AFTER commit succeeds.
 */
export async function publishBackground({
  mediaAssetId = null,
  backgroundFit = undefined,
  adminId = null,
  buildPublicUrl = () => null,
}) {
  return runInTransaction(async (client) => {
    const curRes = await client.query(
      `
      SELECT active_background_media_id, draft_background_media_id, background_fit
      FROM public.main_page_appearance
      WHERE id = 1
      FOR UPDATE
      `,
    );
    const current = curRes.rows[0] ?? null;
    const targetId = mediaAssetId || current?.draft_background_media_id || null;

    if (!targetId) {
      throw new ApiError(
        400,
        'No uploaded draft background image is ready to publish. Upload an image first.',
        'NO_DRAFT_BACKGROUND',
      );
    }

    const targetRes = await client.query(
      `
      SELECT id, source_type, category, bucket_name, object_key
      FROM public.media_assets
      WHERE id = $1
      FOR UPDATE
      `,
      [targetId],
    );
    const targetAsset = targetRes.rows[0];
    if (!targetAsset || targetAsset.source_type !== 'r2_upload' || targetAsset.category !== 'main-background') {
      throw new ApiError(
        404,
        'Target background media asset not found or is not a valid main-background upload.',
        'BACKGROUND_ASSET_NOT_FOUND',
      );
    }

    const nextPublicUrl = buildPublicUrl(targetAsset.object_key, 'public');

    // Promote new background asset to public + published
    await client.query(
      `
      UPDATE public.media_assets
      SET visibility = 'public',
          status = 'published',
          public_url = $2
      WHERE id = $1
      `,
      [targetId, nextPublicUrl],
    );

    const prevActiveId = current?.active_background_media_id ?? null;
    const nextFit = backgroundFit ?? current?.background_fit ?? DEFAULT_BACKGROUND_FIT;

    // Atomically swap active background pointer & clear matching draft slot
    await client.query(
      `
      INSERT INTO public.main_page_appearance (
        id, active_background_media_id, draft_background_media_id, background_fit, updated_by
      )
      VALUES (1, $1, NULL, $2, $3)
      ON CONFLICT (id) DO UPDATE SET
        active_background_media_id = EXCLUDED.active_background_media_id,
        draft_background_media_id = CASE
          WHEN public.main_page_appearance.draft_background_media_id = EXCLUDED.active_background_media_id
          THEN NULL
          ELSE public.main_page_appearance.draft_background_media_id
        END,
        background_fit = EXCLUDED.background_fit,
        updated_by = EXCLUDED.updated_by
      `,
      [targetId, nextFit, adminId],
    );

    // Clean up obsolete previous active background DB row (now unlinked from main_page_appearance)
    let supersededActiveR2 = null;
    if (prevActiveId && prevActiveId !== targetId) {
      const delPrev = await client.query(
        `
        DELETE FROM public.media_assets
        WHERE id = $1
          AND category = 'main-background'
          AND source_type = 'r2_upload'
        RETURNING id, bucket_name, object_key
        `,
        [prevActiveId],
      );
      if (delPrev.rows[0]?.object_key && delPrev.rows[0].object_key !== targetAsset.object_key) {
        supersededActiveR2 = {
          mediaAssetId: delPrev.rows[0].id,
          bucketName: delPrev.rows[0].bucket_name,
          objectKey: delPrev.rows[0].object_key,
        };
      }
    }

    const row = await queryAppearanceRow(client);
    return {
      appearance: {
        activeBackground: row ? formatAdminMedia('active', row) : null,
        draftBackground: row ? formatAdminMedia('draft', row) : null,
        backgroundFit: row?.background_fit ?? DEFAULT_BACKGROUND_FIT,
        portfolioHeadingColor: row?.portfolio_heading_color ?? DEFAULT_HEADING_COLOR,
        defaultHeadingColor: DEFAULT_HEADING_COLOR,
        updatedAt: row?.updated_at ?? null,
      },
      targetR2Object: {
        bucketName: targetAsset.bucket_name,
        objectKey: targetAsset.object_key,
      },
      supersededActiveR2,
    };
  });
}

/**
 * Discards the unpublished draft background without affecting the live public active background.
 */
export async function discardDraftBackground({ adminId = null }) {
  return runInTransaction(async (client) => {
    const curRes = await client.query(
      `
      SELECT active_background_media_id, draft_background_media_id
      FROM public.main_page_appearance
      WHERE id = 1
      FOR UPDATE
      `,
    );
    const current = curRes.rows[0] ?? null;
    const draftId = current?.draft_background_media_id ?? null;
    const activeId = current?.active_background_media_id ?? null;

    if (current) {
      await client.query(
        `
        UPDATE public.main_page_appearance
        SET draft_background_media_id = NULL, updated_by = $1
        WHERE id = 1
        `,
        [adminId],
      );
    }

    let discardedDraftR2 = null;
    if (draftId && draftId !== activeId) {
      const delRes = await client.query(
        `
        DELETE FROM public.media_assets
        WHERE id = $1
          AND category = 'main-background'
          AND source_type = 'r2_upload'
        RETURNING id, bucket_name, object_key
        `,
        [draftId],
      );
      if (delRes.rows[0]?.object_key) {
        discardedDraftR2 = {
          mediaAssetId: delRes.rows[0].id,
          bucketName: delRes.rows[0].bucket_name,
          objectKey: delRes.rows[0].object_key,
        };
      }
    }

    const row = await queryAppearanceRow(client);
    return {
      appearance: {
        activeBackground: row ? formatAdminMedia('active', row) : null,
        draftBackground: row ? formatAdminMedia('draft', row) : null,
        backgroundFit: row?.background_fit ?? DEFAULT_BACKGROUND_FIT,
        portfolioHeadingColor: row?.portfolio_heading_color ?? DEFAULT_HEADING_COLOR,
        defaultHeadingColor: DEFAULT_HEADING_COLOR,
        updatedAt: row?.updated_at ?? null,
      },
      discardedDraftR2,
    };
  });
}

/**
 * Removes/deactivates the live active background, restoring the default plain-white (#FFFFFF)
 * background and returning the obsolete R2 object coordinates for deletion.
 */
export async function removeActiveBackground({ adminId = null }) {
  return runInTransaction(async (client) => {
    const curRes = await client.query(
      `
      SELECT active_background_media_id, draft_background_media_id
      FROM public.main_page_appearance
      WHERE id = 1
      FOR UPDATE
      `,
    );
    const current = curRes.rows[0] ?? null;
    const activeId = current?.active_background_media_id ?? null;
    const draftId = current?.draft_background_media_id ?? null;

    await client.query(
      `
      INSERT INTO public.main_page_appearance (id, active_background_media_id, updated_by)
      VALUES (1, NULL, $1)
      ON CONFLICT (id) DO UPDATE SET
        active_background_media_id = NULL,
        updated_by = EXCLUDED.updated_by
      `,
      [adminId],
    );

    let removedActiveR2 = null;
    if (activeId && activeId !== draftId) {
      const delRes = await client.query(
        `
        DELETE FROM public.media_assets
        WHERE id = $1
          AND category = 'main-background'
          AND source_type = 'r2_upload'
        RETURNING id, bucket_name, object_key
        `,
        [activeId],
      );
      if (delRes.rows[0]?.object_key) {
        removedActiveR2 = {
          mediaAssetId: delRes.rows[0].id,
          bucketName: delRes.rows[0].bucket_name,
          objectKey: delRes.rows[0].object_key,
        };
      }
    }

    const row = await queryAppearanceRow(client);
    return {
      appearance: {
        activeBackground: row ? formatAdminMedia('active', row) : null,
        draftBackground: row ? formatAdminMedia('draft', row) : null,
        backgroundFit: row?.background_fit ?? DEFAULT_BACKGROUND_FIT,
        portfolioHeadingColor: row?.portfolio_heading_color ?? DEFAULT_HEADING_COLOR,
        defaultHeadingColor: DEFAULT_HEADING_COLOR,
        updatedAt: row?.updated_at ?? null,
      },
      removedActiveR2,
    };
  });
}

export async function updatePortfolioHeadingColor({ color, adminId = null }) {
  return runInTransaction(async (client) => {
    await client.query(
      `
      INSERT INTO public.main_page_appearance (id, portfolio_heading_color, updated_by)
      VALUES (1, $1, $2)
      ON CONFLICT (id) DO UPDATE SET
        portfolio_heading_color = EXCLUDED.portfolio_heading_color,
        updated_by = EXCLUDED.updated_by
      `,
      [color, adminId],
    );
    const row = await queryAppearanceRow(client);
    return {
      activeBackground: row ? formatAdminMedia('active', row) : null,
      draftBackground: row ? formatAdminMedia('draft', row) : null,
      backgroundFit: row?.background_fit ?? DEFAULT_BACKGROUND_FIT,
      portfolioHeadingColor: row?.portfolio_heading_color ?? DEFAULT_HEADING_COLOR,
      defaultHeadingColor: DEFAULT_HEADING_COLOR,
      updatedAt: row?.updated_at ?? null,
    };
  });
}

export async function updateBackgroundFit({ fit, adminId = null }) {
  return runInTransaction(async (client) => {
    await client.query(
      `
      INSERT INTO public.main_page_appearance (id, background_fit, updated_by)
      VALUES (1, $1, $2)
      ON CONFLICT (id) DO UPDATE SET
        background_fit = EXCLUDED.background_fit,
        updated_by = EXCLUDED.updated_by
      `,
      [fit, adminId],
    );
    const row = await queryAppearanceRow(client);
    return {
      activeBackground: row ? formatAdminMedia('active', row) : null,
      draftBackground: row ? formatAdminMedia('draft', row) : null,
      backgroundFit: row?.background_fit ?? DEFAULT_BACKGROUND_FIT,
      portfolioHeadingColor: row?.portfolio_heading_color ?? DEFAULT_HEADING_COLOR,
      defaultHeadingColor: DEFAULT_HEADING_COLOR,
      updatedAt: row?.updated_at ?? null,
    };
  });
}

// ============================================================================
// RETRYABLE R2 CLEANUP QUEUE (Compensating Cleanup for Transient R2 Failures)
// ============================================================================

export async function enqueueR2Cleanup({
  bucketName,
  objectKey,
  mediaAssetId = null,
  errorMessage = null,
}) {
  const pool = getDatabasePool();
  try {
    await pool.query(
      `
      INSERT INTO public.r2_cleanup_queue (bucket_name, object_key, media_asset_id, attempts, last_error, last_attempt_at)
      VALUES ($1, $2, $3, 1, $4, now())
      ON CONFLICT (object_key) DO UPDATE SET
        attempts = public.r2_cleanup_queue.attempts + 1,
        last_error = EXCLUDED.last_error,
        last_attempt_at = now()
      `,
      [bucketName, objectKey, mediaAssetId, errorMessage ? String(errorMessage).slice(0, 500) : null],
    );
  } catch (err) {
    console.error('[SALASAR R2 Cleanup Queue Insert Error]', err?.message);
  }
}

export async function listPendingR2Cleanup(limit = 20) {
  const pool = getDatabasePool();
  try {
    const res = await pool.query(
      `
      SELECT id, bucket_name, object_key, media_asset_id, attempts, last_error, created_at, last_attempt_at
      FROM public.r2_cleanup_queue
      ORDER BY created_at ASC
      LIMIT $1
      `,
      [limit],
    );
    return res.rows;
  } catch (err) {
    if (err?.code === '42P01') return [];
    throw mapAppearanceError(err);
  }
}

export async function markR2CleanupAttemptFailed(id, errorMessage) {
  const pool = getDatabasePool();
  await pool.query(
    `
    UPDATE public.r2_cleanup_queue
    SET attempts = attempts + 1,
        last_error = $2,
        last_attempt_at = now()
    WHERE id = $1
    `,
    [id, errorMessage ? String(errorMessage).slice(0, 500) : null],
  );
}

export async function deleteR2CleanupEntry(id) {
  const pool = getDatabasePool();
  await pool.query(`DELETE FROM public.r2_cleanup_queue WHERE id = $1`, [id]);
}

export const defaultAppearanceModel = Object.freeze({
  getPublicMainPageAppearance,
  getAdminMainPageAppearance,
  stageDraftBackground,
  publishBackground,
  discardDraftBackground,
  removeActiveBackground,
  updatePortfolioHeadingColor,
  updateBackgroundFit,
  enqueueR2Cleanup,
  listPendingR2Cleanup,
  markR2CleanupAttemptFailed,
  deleteR2CleanupEntry,
});
