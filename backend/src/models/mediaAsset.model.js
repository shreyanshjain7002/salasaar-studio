import { getDatabasePool } from '../config/database.js';
import { ApiError } from '../utils/ApiError.js';

export const ALLOWED_MEDIA_CATEGORIES = new Set([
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
  'main-background',
]);

const ALLOWED_SOURCE_TYPES = new Set(['r2_upload', 'instagram_embed', 'youtube_embed']);

const MEDIA_SELECT_COLUMNS = `
  id,
  source_type,
  provider,
  category,
  title,
  source_url,
  embed_url,
  external_media_id,
  aspect_ratio,
  embed_metadata,
  public_url,
  bucket_name,
  object_key,
  original_filename,
  mime_type,
  size_bytes,
  width,
  height,
  etag,
  checksum_sha256,
  thumbnail_media_id,
  visibility,
  status,
  display_order,
  uploaded_by,
  created_at,
  updated_at
`;

const PUBLIC_MEDIA_SELECT_COLUMNS = `
  id,
  source_type,
  provider,
  category,
  title,
  source_url,
  embed_url,
  external_media_id,
  aspect_ratio,
  embed_metadata,
  public_url,
  mime_type,
  size_bytes,
  width,
  height,
  thumbnail_media_id,
  visibility,
  status,
  display_order,
  created_at,
  updated_at
`;

function mapNeonSchemaError(err) {
  if (err?.code === '42P01') {
    return new ApiError(
      503,
      'Neon table public.media_assets does not exist yet. Execute database/migrations/001_initial_neon_schema.sql after approval to enable database persistence.',
      'SCHEMA_NOT_MIGRATED',
    );
  }
  return err;
}

/**
 * Finds an existing Instagram/YouTube embed record matching `(source_type, category, external_media_id)`
 * so repeated saves reuse the existing Neon record instead of creating duplicates.
 */
export async function findExistingEmbedMediaAsset({
  sourceType,
  category,
  externalMediaId,
}) {
  const pool = getDatabasePool();

  try {
    const result = await pool.query(
      `
      SELECT ${MEDIA_SELECT_COLUMNS}
      FROM public.media_assets
      WHERE source_type = $1
        AND category = $2
        AND external_media_id = $3
      ORDER BY created_at DESC
      LIMIT 1
      `,
      [sourceType, category, externalMediaId],
    );
    return result.rows[0] ?? null;
  } catch (err) {
    throw mapNeonSchemaError(err);
  }
}

/**
 * Persists a validated Instagram or YouTube embed record into Neon `public.media_assets`.
 */
export async function insertEmbedMediaAsset({
  sourceType,
  provider,
  category,
  title = null,
  sourceUrl,
  embedUrl,
  externalMediaId,
  aspectRatio = null,
  embedMetadata = {},
  visibility = 'private',
  status = 'draft',
  displayOrder = 0,
  uploadedBy = null,
}) {
  const pool = getDatabasePool();

  try {
    const result = await pool.query(
      `
      INSERT INTO public.media_assets (
        source_type,
        provider,
        category,
        title,
        source_url,
        embed_url,
        external_media_id,
        aspect_ratio,
        embed_metadata,
        visibility,
        status,
        display_order,
        uploaded_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12, $13)
      RETURNING ${MEDIA_SELECT_COLUMNS}
      `,
      [
        sourceType,
        provider,
        category,
        title,
        sourceUrl,
        embedUrl,
        externalMediaId,
        aspectRatio,
        JSON.stringify(embedMetadata),
        visibility,
        status,
        displayOrder,
        uploadedBy,
      ],
    );

    return result.rows[0];
  } catch (err) {
    throw mapNeonSchemaError(err);
  }
}

/**
 * Persists a validated Cloudflare R2 upload record into Neon `public.media_assets`.
 */
export async function insertR2MediaAsset({
  category,
  title = null,
  publicUrl = null,
  bucketName,
  objectKey,
  originalFilename,
  mimeType,
  sizeBytes,
  width = null,
  height = null,
  etag = null,
  checksumSha256 = null,
  visibility = 'private',
  status = 'draft',
  displayOrder = 0,
  uploadedBy = null,
}) {
  const pool = getDatabasePool();

  try {
    const result = await pool.query(
      `
      INSERT INTO public.media_assets (
        source_type,
        provider,
        category,
        title,
        public_url,
        bucket_name,
        object_key,
        original_filename,
        mime_type,
        size_bytes,
        width,
        height,
        etag,
        checksum_sha256,
        visibility,
        status,
        display_order,
        uploaded_by
      )
      VALUES (
        'r2_upload',
        'cloudflare_r2',
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16
      )
      RETURNING ${MEDIA_SELECT_COLUMNS}
      `,
      [
        category,
        title,
        publicUrl,
        bucketName,
        objectKey,
        originalFilename,
        mimeType,
        sizeBytes,
        width,
        height,
        etag,
        checksumSha256,
        visibility,
        status,
        displayOrder,
        uploadedBy,
      ],
    );

    return result.rows[0];
  } catch (err) {
    throw mapNeonSchemaError(err);
  }
}

/**
 * Replaces the R2 object metadata on an existing `r2_upload` row in Neon `public.media_assets`.
 */
export async function updateR2MediaAssetById(
  id,
  {
    category,
    title,
    publicUrl,
    bucketName,
    objectKey,
    originalFilename,
    mimeType,
    sizeBytes,
    width = null,
    height = null,
    etag,
    checksumSha256,
    visibility,
    status,
  },
) {
  const pool = getDatabasePool();

  try {
    const result = await pool.query(
      `
      UPDATE public.media_assets
      SET
        category = COALESCE($2, category),
        title = COALESCE($3, title),
        public_url = $4,
        bucket_name = $5,
        object_key = $6,
        original_filename = $7,
        mime_type = $8,
        size_bytes = $9,
        width = $10,
        height = $11,
        etag = $12,
        checksum_sha256 = $13,
        visibility = COALESCE($14, visibility),
        status = COALESCE($15, status)
      WHERE id = $1
        AND source_type = 'r2_upload'
      RETURNING ${MEDIA_SELECT_COLUMNS}
      `,
      [
        id,
        category ?? null,
        title ?? null,
        publicUrl ?? null,
        bucketName,
        objectKey,
        originalFilename,
        mimeType,
        sizeBytes,
        width ?? null,
        height ?? null,
        etag ?? null,
        checksumSha256 ?? null,
        visibility ?? null,
        status ?? null,
      ],
    );

    return result.rows[0] ?? null;
  } catch (err) {
    throw mapNeonSchemaError(err);
  }
}

/**
 * Retrieves a single media asset by ID.
 * When `publicOnly` is true, strictly returns only `visibility = 'public' AND status = 'published'`
 * using curated public-safe columns (never exposing private bucket/key internals).
 */
export async function getMediaAssetById(id, { publicOnly = false } = {}) {
  const pool = getDatabasePool();

  const cols = publicOnly ? PUBLIC_MEDIA_SELECT_COLUMNS : MEDIA_SELECT_COLUMNS;
  const visibilityGuard = publicOnly
    ? `AND visibility = 'public' AND status = 'published'`
    : '';

  try {
    const result = await pool.query(
      `
      SELECT ${cols}
      FROM public.media_assets
      WHERE id = $1 ${visibilityGuard}
      LIMIT 1
      `,
      [id],
    );

    return result.rows[0] ?? null;
  } catch (err) {
    throw mapNeonSchemaError(err);
  }
}

/**
 * Internal server-side lookup for streaming strictly PUBLIC & PUBLISHED R2 assets.
 * Never returns `object_key` to clients — used exclusively by GET /api/media/:id/content.
 */
export async function getPublicR2ObjectForDelivery(id) {
  const pool = getDatabasePool();
  try {
    const result = await pool.query(
      `
      SELECT id, bucket_name, object_key, public_url, mime_type, size_bytes, etag
      FROM public.media_assets
      WHERE id = $1
        AND source_type = 'r2_upload'
        AND visibility = 'public'
        AND status = 'published'
      LIMIT 1
      `,
      [id],
    );
    return result.rows[0] ?? null;
  } catch (err) {
    throw mapNeonSchemaError(err);
  }
}

/**
 * Lists media assets with optional category, sourceType, provider, and public-only filtering.
 */
export async function listMediaAssets({
  category = null,
  sourceType = null,
  provider = null,
  publicOnly = false,
  limit = 50,
} = {}) {
  const pool = getDatabasePool();
  const safeLimit = Math.min(Math.max(Number.parseInt(String(limit), 10) || 50, 1), 200);

  const conditions = [];
  const params = [];

  if (sourceType && ALLOWED_SOURCE_TYPES.has(sourceType)) {
    params.push(sourceType);
    conditions.push(`source_type = $${params.length}`);
  }
  if (category && ALLOWED_MEDIA_CATEGORIES.has(category)) {
    params.push(category);
    conditions.push(`category = $${params.length}`);
  }
  if (provider) {
    params.push(provider);
    conditions.push(`provider = $${params.length}`);
  }
  if (publicOnly) {
    conditions.push(`visibility = 'public' AND status = 'published'`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  params.push(safeLimit);

  const cols = publicOnly ? PUBLIC_MEDIA_SELECT_COLUMNS : MEDIA_SELECT_COLUMNS;

  try {
    const result = await pool.query(
      `
      SELECT ${cols}
      FROM public.media_assets
      ${whereClause}
      ORDER BY display_order ASC, created_at DESC
      LIMIT $${params.length}
      `,
      params,
    );

    return result.rows;
  } catch (err) {
    throw mapNeonSchemaError(err);
  }
}

/**
 * Lists embed media assets from Neon `public.media_assets` with optional filters.
 */
export async function listEmbedMediaAssets({
  category = null,
  provider = null,
  publicOnly = false,
  limit = 50,
} = {}) {
  const pool = getDatabasePool();
  const safeLimit = Math.min(Math.max(Number.parseInt(String(limit), 10) || 50, 1), 200);

  const conditions = [`source_type IN ('instagram_embed', 'youtube_embed')`];
  const params = [];

  if (category) {
    params.push(category);
    conditions.push(`category = $${params.length}`);
  }
  if (provider) {
    params.push(provider);
    conditions.push(`provider = $${params.length}`);
  }
  if (publicOnly) {
    conditions.push(`visibility = 'public' AND status = 'published'`);
  }

  params.push(safeLimit);

  try {
    const result = await pool.query(
      `
      SELECT ${PUBLIC_MEDIA_SELECT_COLUMNS}
      FROM public.media_assets
      WHERE ${conditions.join(' AND ')}
      ORDER BY display_order ASC, created_at DESC
      LIMIT $${params.length}
      `,
      params,
    );

    return result.rows;
  } catch (err) {
    throw mapNeonSchemaError(err);
  }
}

/**
 * Updates metadata (title, category, visibility, status, display_order) on any media asset,
 * and optionally updates validated embed fields for Instagram/YouTube embed records.
 */
export async function updateMediaAssetById(
  id,
  {
    category,
    title,
    visibility,
    status,
    displayOrder,
    thumbnailMediaId,
    sourceType,
    provider,
    sourceUrl,
    embedUrl,
    externalMediaId,
    aspectRatio,
    embedMetadata,
  } = {},
) {
  const pool = getDatabasePool();
  const sets = [];
  const params = [id];

  const pushSet = (column, value, cast = '') => {
    params.push(value);
    sets.push(`${column} = $${params.length}${cast}`);
  };

  if (category !== undefined) pushSet('category', category);
  if (title !== undefined) pushSet('title', title);
  if (visibility !== undefined) pushSet('visibility', visibility);
  if (status !== undefined) pushSet('status', status);
  if (displayOrder !== undefined) pushSet('display_order', displayOrder);
  if (thumbnailMediaId !== undefined) pushSet('thumbnail_media_id', thumbnailMediaId);
  if (sourceType !== undefined) pushSet('source_type', sourceType);
  if (provider !== undefined) pushSet('provider', provider);
  if (sourceUrl !== undefined) pushSet('source_url', sourceUrl);
  if (embedUrl !== undefined) pushSet('embed_url', embedUrl);
  if (externalMediaId !== undefined) pushSet('external_media_id', externalMediaId);
  if (aspectRatio !== undefined) pushSet('aspect_ratio', aspectRatio);
  if (embedMetadata !== undefined) {
    pushSet('embed_metadata', JSON.stringify(embedMetadata), '::jsonb');
  }

  if (sets.length === 0) {
    return getMediaAssetById(id, { publicOnly: false });
  }

  try {
    const result = await pool.query(
      `
      UPDATE public.media_assets
      SET ${sets.join(', ')}
      WHERE id = $1
      RETURNING ${MEDIA_SELECT_COLUMNS}
      `,
      params,
    );
    return result.rows[0] ?? null;
  } catch (err) {
    throw mapNeonSchemaError(err);
  }
}

/**
 * Checks whether any database record currently references this media asset so deletions
 * never silently orphan live portfolio or client records.
 */
export async function findMediaAssetReferences(id) {
  const pool = getDatabasePool();

  try {
    const result = await pool.query(
      `
      SELECT source_table, reference_count FROM (
        SELECT 'media_assets' AS source_table, COUNT(*)::int AS reference_count
          FROM public.media_assets WHERE thumbnail_media_id = $1
        UNION ALL
        SELECT 'clients', COUNT(*)::int
          FROM public.clients WHERE logo_media_id = $1
        UNION ALL
        SELECT 'client_profiles', COUNT(*)::int
          FROM public.client_profiles WHERE first_project_video_media_id = $1 OR video_thumbnail_media_id = $1
        UNION ALL
        SELECT 'client_projects', COUNT(*)::int
          FROM public.client_projects WHERE video_media_id = $1 OR thumbnail_media_id = $1
        UNION ALL
        SELECT 'client_public_highlights', COUNT(*)::int
          FROM public.client_public_highlights WHERE media_asset_id = $1 OR thumbnail_media_id = $1
        UNION ALL
        SELECT 'studio_reels', COUNT(*)::int
          FROM public.studio_reels WHERE video_media_id = $1 OR thumbnail_media_id = $1
        UNION ALL
        SELECT 'achievement_videos', COUNT(*)::int
          FROM public.achievement_videos WHERE video_media_id = $1 OR thumbnail_media_id = $1
        UNION ALL
        SELECT 'main_page_appearance', COUNT(*)::int
          FROM public.main_page_appearance WHERE active_background_media_id = $1 OR draft_background_media_id = $1
      ) refs
      WHERE reference_count > 0
      `,
      [id],
    );

    return result.rows;
  } catch (err) {
    throw mapNeonSchemaError(err);
  }
}

/**
 * Counts whether any OTHER media_assets row still points to the same R2 object_key.
 */
export async function countOtherMediaAssetsUsingObjectKey(objectKey, excludeId = null) {
  const pool = getDatabasePool();
  try {
    const result = await pool.query(
      `
      SELECT COUNT(*)::int AS count
      FROM public.media_assets
      WHERE source_type = 'r2_upload'
        AND object_key = $1
        AND ($2::uuid IS NULL OR id <> $2::uuid)
      `,
      [objectKey, excludeId],
    );
    return Number(result.rows?.[0]?.count ?? 0);
  } catch (err) {
    throw mapNeonSchemaError(err);
  }
}

/**
 * Deletes a media asset record by ID and returns its metadata for R2 cleanup.
 */
export async function deleteMediaAssetById(id) {
  const pool = getDatabasePool();

  try {
    const result = await pool.query(
      `
      DELETE FROM public.media_assets
      WHERE id = $1
      RETURNING id, source_type, bucket_name, object_key, original_filename
      `,
      [id],
    );

    return result.rows[0] ?? null;
  } catch (err) {
    throw mapNeonSchemaError(err);
  }
}

export const defaultMediaAssetModel = Object.freeze({
  findExistingEmbedMediaAsset,
  insertEmbedMediaAsset,
  insertR2MediaAsset,
  updateR2MediaAssetById,
  updateMediaAssetById,
  getMediaAssetById,
  getPublicR2ObjectForDelivery,
  listMediaAssets,
  listEmbedMediaAssets,
  findMediaAssetReferences,
  countOtherMediaAssetsUsingObjectKey,
  deleteMediaAssetById,
});
