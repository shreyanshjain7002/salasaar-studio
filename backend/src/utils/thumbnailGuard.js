import { ApiError } from './ApiError.js';

/**
 * Restricts any `thumbnail_media_id` / `video_thumbnail_media_id` reference to
 * a valid leaf image thumbnail asset in `public.media_assets`:
 *   - Must exist
 *   - Must NOT equal `selfMediaId` (no self-reference)
 *   - Must have `source_type === 'r2_upload'` (social embeds cannot be thumbnails)
 *   - Must have `category === 'thumbnails'`
 *   - Must have an image MIME type (`image/*`)
 *   - Must have `thumbnail_media_id === null` (leaf-only, preventing chained
 *     references and concurrent multi-hop thumbnail cycles)
 */
export async function assertValidThumbnailMediaReference({
  thumbnailMediaId,
  mediaModel,
  selfMediaId = null,
}) {
  if (thumbnailMediaId === undefined || thumbnailMediaId === null) {
    return;
  }

  if (selfMediaId && thumbnailMediaId === selfMediaId) {
    throw new ApiError(
      400,
      'A media asset cannot reference itself as its own thumbnail.',
      'INVALID_THUMBNAIL_SELF_REFERENCE',
    );
  }

  const target = await mediaModel.getMediaAssetById(thumbnailMediaId, { publicOnly: false });
  if (!target) {
    throw new ApiError(
      400,
      'Referenced thumbnail media asset does not exist.',
      'INVALID_THUMBNAIL_MEDIA',
    );
  }

  if (target.source_type !== 'r2_upload') {
    throw new ApiError(
      400,
      'Thumbnails must be uploaded image assets in Cloudflare R2 (social embeds cannot be used as thumbnails).',
      'INVALID_THUMBNAIL_SOURCE',
    );
  }

  if (target.category !== 'thumbnails') {
    throw new ApiError(
      400,
      'Referenced thumbnail asset must belong to the "thumbnails" media category.',
      'INVALID_THUMBNAIL_CATEGORY',
    );
  }

  if (typeof target.mime_type !== 'string' || !target.mime_type.startsWith('image/')) {
    throw new ApiError(
      400,
      'Referenced thumbnail asset must be an image file (JPEG, PNG, WebP, or GIF).',
      'INVALID_THUMBNAIL_MIME',
    );
  }

  if (target.thumbnail_media_id !== null && target.thumbnail_media_id !== undefined) {
    throw new ApiError(
      400,
      'Thumbnail assets must be leaf images and cannot chain to another thumbnail.',
      'INVALID_THUMBNAIL_CHAIN',
    );
  }
}
