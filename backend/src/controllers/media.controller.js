import { parseAndValidateEmbedUrl } from '../utils/embedParser.js';
import { defaultR2MediaService } from '../services/r2Media.service.js';
import {
  ALLOWED_MEDIA_CATEGORIES,
  defaultMediaAssetModel,
} from '../models/mediaAsset.model.js';
import { cleanupTempUploadFile } from '../middleware/upload.middleware.js';
import { ApiError, asyncHandler } from '../utils/ApiError.js';
import { assertValidThumbnailMediaReference } from '../utils/thumbnailGuard.js';
import { invalidatePublicPortfolioCache } from '../utils/responseCache.js';

const ALLOWED_VISIBILITY = new Set(['public', 'private']);
const ALLOWED_STATUS = new Set(['draft', 'published']);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseVisibility(raw, fallback = 'private') {
  return typeof raw === 'string' && ALLOWED_VISIBILITY.has(raw) ? raw : fallback;
}

function parseStatus(raw, fallback = 'draft') {
  return typeof raw === 'string' && ALLOWED_STATUS.has(raw) ? raw : fallback;
}

function parseTitle(raw) {
  return typeof raw === 'string' && raw.trim() ? raw.trim().slice(0, 240) : null;
}

function parseDisplayOrder(raw) {
  const num = Number(raw);
  return Number.isInteger(num) ? num : 0;
}

function assertValidUuid(id) {
  if (typeof id !== 'string' || !UUID_RE.test(id)) {
    throw new ApiError(400, 'Invalid media asset ID format.', 'INVALID_MEDIA_ID');
  }
}

/**
 * Parses a single HTTP `Range: bytes=start-end` header against an optional total byte length.
 * Returns `{ valid: true, header, start, end }` or `{ valid: false }` for unsatisfiable/malformed ranges.
 */
function parseHttpByteRange(rawRange, totalSize) {
  if (typeof rawRange !== 'string' || !rawRange.trim()) return null;
  const match = /^bytes=(\d*)-(\d*)$/i.exec(rawRange.trim());
  if (!match) return { valid: false };

  const [, startStr, endStr] = match;
  if (!startStr && !endStr) return { valid: false };

  const total = Number(totalSize);
  const hasKnownTotal = Number.isFinite(total) && total > 0;

  if (!hasKnownTotal) {
    if (!startStr) return { valid: false };
    const start = Number.parseInt(startStr, 10);
    const end = endStr ? Number.parseInt(endStr, 10) : null;
    if (!Number.isInteger(start) || start < 0) return { valid: false };
    if (end !== null && (!Number.isInteger(end) || end < start)) return { valid: false };
    return {
      valid: true,
      start,
      end,
      header: end !== null ? `bytes=${start}-${end}` : `bytes=${start}-`,
    };
  }

  let start;
  let end;
  if (!startStr) {
    // Suffix byte range: bytes=-N
    const suffixLen = Number.parseInt(endStr, 10);
    if (!Number.isInteger(suffixLen) || suffixLen <= 0) return { valid: false };
    start = Math.max(0, total - suffixLen);
    end = total - 1;
  } else {
    start = Number.parseInt(startStr, 10);
    end = endStr ? Math.min(Number.parseInt(endStr, 10), total - 1) : total - 1;
  }

  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start >= total || end < start) {
    return { valid: false };
  }

  return {
    valid: true,
    start,
    end,
    contentLength: end - start + 1,
    contentRange: `bytes ${start}-${end}/${total}`,
    header: `bytes=${start}-${end}`,
  };
}

export function createMediaController({
  mediaModel = defaultMediaAssetModel,
  r2Service = defaultR2MediaService,
} = {}) {
  /**
   * POST /api/media/embeds/validate
   * Stateless server-side validation, sanitization, and official embed metadata derivation.
   */
  const validateEmbed = (req, res, next) => {
    const parsed = parseAndValidateEmbedUrl(req.body?.url);
    if (!parsed.valid) {
      return next(new ApiError(400, parsed.message, parsed.code));
    }
    return res.status(200).json({
      success: true,
      data: parsed.data,
    });
  };

  /**
   * POST /api/media/embeds (Admin-protected)
   * Validates an Instagram or YouTube URL and persists original URL + embed metadata in Neon.
   * Reuses an existing matching `(source_type, category, external_media_id)` record when present
   * so repeated saves never create duplicate embed rows.
   */
  const createEmbedMedia = asyncHandler(async (req, res) => {
    const parsed = parseAndValidateEmbedUrl(req.body?.url);
    if (!parsed.valid) {
      throw new ApiError(400, parsed.message, parsed.code);
    }

    const category =
      typeof req.body?.category === 'string' && req.body.category.trim()
        ? req.body.category.trim()
        : 'growth-reels';

    if (!ALLOWED_MEDIA_CATEGORIES.has(category)) {
      throw new ApiError(400, 'Invalid media category.', 'INVALID_MEDIA_CATEGORY');
    }

    const title = parseTitle(req.body?.title);
    const visibility = parseVisibility(req.body?.visibility, 'private');
    const status = parseStatus(req.body?.status, 'draft');
    const displayOrder = parseDisplayOrder(req.body?.displayOrder);

    // Deduplicate: reuse existing embed record for the same (source_type, category, external_media_id)
    if (typeof mediaModel.findExistingEmbedMediaAsset === 'function') {
      const existing = await mediaModel.findExistingEmbedMediaAsset({
        sourceType: parsed.data.sourceType,
        category,
        externalMediaId: parsed.data.externalMediaId,
      });

      if (existing) {
        const needsUpdate =
          (title !== null && title !== existing.title) ||
          existing.visibility !== visibility ||
          existing.status !== status ||
          existing.source_url !== parsed.data.sourceUrl ||
          existing.embed_url !== parsed.data.embedUrl;

        const record =
          needsUpdate && typeof mediaModel.updateMediaAssetById === 'function'
            ? await mediaModel.updateMediaAssetById(existing.id, {
                title: title ?? existing.title,
                visibility,
                status,
                sourceUrl: parsed.data.sourceUrl,
                embedUrl: parsed.data.embedUrl,
                aspectRatio: parsed.data.aspectRatio,
                embedMetadata: parsed.data.embedMetadata,
              })
            : existing;

        return res.status(201).json({
          success: true,
          data: record,
          meta: { reusedExisting: true },
        });
      }
    }

    const record = await mediaModel.insertEmbedMediaAsset({
      ...parsed.data,
      category,
      title,
      visibility,
      status,
      displayOrder,
      uploadedBy: req.admin?.id ?? null,
    });

    return res.status(201).json({
      success: true,
      data: record,
      meta: { reusedExisting: false },
    });
  });

  /**
   * GET /api/media/embeds (Public)
   * Returns ONLY public & published embed records.
   */
  const getPublicEmbedMedia = asyncHandler(async (req, res) => {
    const category =
      typeof req.query?.category === 'string' && ALLOWED_MEDIA_CATEGORIES.has(req.query.category)
        ? req.query.category
        : null;

    const provider =
      req.query?.provider === 'instagram' || req.query?.provider === 'youtube'
        ? req.query.provider
        : null;

    const rows = await mediaModel.listEmbedMediaAssets({
      category,
      provider,
      publicOnly: true,
      limit: req.query?.limit,
    });

    return res.status(200).json({
      success: true,
      count: rows.length,
      data: rows,
    });
  });

  /**
   * POST /api/media/r2/validate
   * Pre-upload metadata validation (10 MB image / 100 MB MP4 video caps — separate from embeds).
   */
  const validateR2Upload = (req, res, next) => {
    const result = r2Service.validateR2UploadMetadata({
      category: req.body?.category,
      mimeType: req.body?.mimeType,
      sizeBytes: req.body?.sizeBytes,
      filename: req.body?.filename,
    });

    if (!result.valid) {
      return next(new ApiError(400, result.message, result.code));
    }

    return res.status(200).json({
      success: true,
      data: result.data,
    });
  };

  const shouldUseDirectR2Redirect = () =>
    (process.env.VERCEL === '1' || process.env.R2_DIRECT_DELIVERY === 'true') &&
    typeof r2Service.createR2PresignedGetUrl === 'function';

  /**
   * POST /api/media/r2/presign (Admin-protected)
   * Generates a short-lived presigned Cloudflare R2 PUT URL for direct browser uploads
   * (supports 10 MB images and 100 MB MP4 videos without hitting serverless body limits).
   */
  const presignR2Upload = asyncHandler(async (req, res) => {
    const category =
      typeof req.body?.category === 'string' && req.body.category.trim()
        ? req.body.category.trim()
        : 'images';

    const result = await r2Service.createR2PresignedUpload({
      category,
      filename: req.body?.filename,
      mimeType: req.body?.mimeType,
      sizeBytes: req.body?.sizeBytes,
      isBackground: false,
    });

    if (!result.valid) {
      const status = result.code === 'R2_FILE_TOO_LARGE' ? 413 : 400;
      throw new ApiError(status, result.message, result.code);
    }

    return res.status(200).json({
      success: true,
      data: result.data,
    });
  });

  /**
   * POST /api/media/r2/complete (Admin-protected)
   * Verifies a browser-uploaded object in Cloudflare R2 (existence, size, magic bytes, extension)
   * and persists its metadata into Neon `public.media_assets`.
   */
  const completeR2Upload = asyncHandler(async (req, res) => {
    const objectKey = typeof req.body?.objectKey === 'string' ? req.body.objectKey.trim() : '';
    const originalFilename =
      typeof req.body?.originalFilename === 'string' ? req.body.originalFilename.trim() : '';
    const category =
      typeof req.body?.category === 'string' && req.body.category.trim()
        ? req.body.category.trim()
        : 'images';

    if (!objectKey) {
      throw new ApiError(400, 'objectKey is required to complete direct R2 upload.', 'OBJECT_KEY_REQUIRED');
    }

    const visibility = parseVisibility(req.body?.visibility, 'private');
    const status = parseStatus(req.body?.status, 'draft');
    const displayOrder = parseDisplayOrder(req.body?.displayOrder);

    const verified = await r2Service.verifyDirectR2UploadedObject({
      objectKey,
      originalFilename,
      category,
      visibility,
      isBackground: false,
    });

    if (!verified.valid) {
      const statusCode =
        verified.code === 'R2_FILE_TOO_LARGE'
          ? 413
          : verified.code === 'R2_UPLOAD_VERIFICATION_FAILED'
            ? 502
            : 400;
      throw new ApiError(statusCode, verified.message, verified.code);
    }

    const uploadedR2 = verified.data;
    const title = parseTitle(req.body?.title) ?? uploadedR2.originalFilename;

    try {
      const record = await mediaModel.insertR2MediaAsset({
        category: uploadedR2.category,
        title,
        publicUrl: uploadedR2.publicUrl,
        bucketName: uploadedR2.bucketName,
        objectKey: uploadedR2.objectKey,
        originalFilename: uploadedR2.originalFilename,
        mimeType: uploadedR2.mimeType,
        sizeBytes: uploadedR2.sizeBytes,
        width: uploadedR2.width,
        height: uploadedR2.height,
        etag: uploadedR2.etag,
        checksumSha256: uploadedR2.checksumSha256,
        visibility,
        status,
        displayOrder,
        uploadedBy: req.admin?.id ?? null,
      });

      return res.status(201).json({
        success: true,
        data: record,
      });
    } catch (dbErr) {
      let r2CleanedUp = false;
      try {
        await r2Service.deleteR2MediaObject(uploadedR2.objectKey);
        r2CleanedUp = true;
      } catch (cleanupErr) {
        console.error('[SALASAR R2 Rollback Cleanup Error]', cleanupErr?.message);
      }

      if (dbErr instanceof ApiError) {
        dbErr.details = { ...(dbErr.details || {}), r2ObjectCleanedUp: r2CleanedUp };
        throw dbErr;
      }
      throw new ApiError(
        500,
        'Database persistence failed after direct R2 upload; uploaded R2 object was cleaned up.',
        'DB_PERSISTENCE_FAILED',
        { r2ObjectCleanedUp: r2CleanedUp },
      );
    }
  });

  /**
   * PUT /api/media/admin/:id/replace/complete (Admin-protected)
   * Verifies a browser-uploaded replacement object in Cloudflare R2, updates Neon metadata,
   * and deletes the superseded R2 object safely.
   */
  const completeReplaceR2Media = asyncHandler(async (req, res) => {
    assertValidUuid(req.params.id);
    const objectKey = typeof req.body?.objectKey === 'string' ? req.body.objectKey.trim() : '';
    const originalFilename =
      typeof req.body?.originalFilename === 'string' ? req.body.originalFilename.trim() : '';

    if (!objectKey) {
      throw new ApiError(400, 'objectKey is required to complete R2 media replacement.', 'OBJECT_KEY_REQUIRED');
    }

    const existing = await mediaModel.getMediaAssetById(req.params.id, { publicOnly: false });
    if (!existing || existing.source_type !== 'r2_upload') {
      await r2Service.deleteR2MediaObject(objectKey).catch(() => {});
      throw new ApiError(404, 'Existing R2 media asset not found.', 'MEDIA_NOT_FOUND');
    }

    const category =
      typeof req.body?.category === 'string' && req.body.category.trim()
        ? req.body.category.trim()
        : existing.category;
    const visibility = parseVisibility(req.body?.visibility, existing.visibility || 'private');
    const status = parseStatus(req.body?.status, existing.status || 'draft');
    const title = parseTitle(req.body?.title) ?? existing.title;

    const verified = await r2Service.verifyDirectR2UploadedObject({
      objectKey,
      originalFilename,
      category,
      visibility,
      isBackground: false,
    });

    if (!verified.valid) {
      const statusCode =
        verified.code === 'R2_FILE_TOO_LARGE'
          ? 413
          : verified.code === 'R2_UPLOAD_VERIFICATION_FAILED'
            ? 502
            : 400;
      throw new ApiError(statusCode, verified.message, verified.code);
    }

    const newR2 = verified.data;
    let updatedRecord;
    try {
      updatedRecord = await mediaModel.updateR2MediaAssetById(req.params.id, {
        category: newR2.category,
        title,
        publicUrl: newR2.publicUrl,
        bucketName: newR2.bucketName,
        objectKey: newR2.objectKey,
        originalFilename: newR2.originalFilename,
        mimeType: newR2.mimeType,
        sizeBytes: newR2.sizeBytes,
        width: newR2.width,
        height: newR2.height,
        etag: newR2.etag,
        checksumSha256: newR2.checksumSha256,
        visibility,
        status,
      });
    } catch (dbErr) {
      await r2Service.deleteR2MediaObject(newR2.objectKey).catch(() => {});
      throw dbErr;
    }

    let oldObjectDeleted = false;
    if (existing.object_key && existing.object_key !== newR2.objectKey) {
      const stillReferenced =
        typeof mediaModel.countOtherMediaAssetsUsingObjectKey === 'function'
          ? (await mediaModel.countOtherMediaAssetsUsingObjectKey(
              existing.object_key,
              req.params.id,
            )) > 0
          : false;

      if (!stillReferenced) {
        try {
          await r2Service.deleteR2MediaObject(existing.object_key);
          oldObjectDeleted = true;
        } catch (err) {
          console.error('[SALASAR R2 Old Object Cleanup Warning]', err?.message);
        }
      }
    }

    return res.status(200).json({
      success: true,
      data: updatedRecord,
      meta: { oldObjectDeleted },
    });
  });

  /**
   * POST /api/media/r2/upload (Admin-protected)
   * 1. Validates actual file content (magic bytes), extension match, and size limit (10 MB / 100 MB).
   * 2. Uploads directly to Cloudflare R2 bucket `salasar-studio-assets`.
   * 3. Persists metadata into Neon `public.media_assets`.
   * 4. If Neon persistence fails, automatically deletes the uploaded R2 object to prevent orphans.
   */
  const uploadR2Media = asyncHandler(async (req, res) => {
    const file = req.file;
    if (!file) {
      throw new ApiError(400, 'No file provided. Send multipart form-data field "file".', 'FILE_REQUIRED');
    }

    let uploadedR2 = null;

    try {
      const category =
        typeof req.body?.category === 'string' && req.body.category.trim()
          ? req.body.category.trim()
          : 'images';

      const validated = await r2Service.validateUploadedFileOnDisk({
        filePath: file.path,
        originalFilename: file.originalname,
        category,
      });

      if (!validated.valid) {
        const status = validated.code === 'R2_FILE_TOO_LARGE' ? 413 : 400;
        throw new ApiError(status, validated.message, validated.code);
      }

      const visibility = parseVisibility(req.body?.visibility, 'private');
      const status = parseStatus(req.body?.status, 'draft');
      const title = parseTitle(req.body?.title) ?? validated.data.originalFilename;
      const displayOrder = parseDisplayOrder(req.body?.displayOrder);

      uploadedR2 = await r2Service.uploadValidatedFileToR2({
        filePath: file.path,
        validated: validated.data,
        visibility,
      });

      try {
        const record = await mediaModel.insertR2MediaAsset({
          category: uploadedR2.category,
          title,
          publicUrl: uploadedR2.publicUrl,
          bucketName: uploadedR2.bucketName,
          objectKey: uploadedR2.objectKey,
          originalFilename: uploadedR2.originalFilename,
          mimeType: uploadedR2.mimeType,
          sizeBytes: uploadedR2.sizeBytes,
          width: uploadedR2.width,
          height: uploadedR2.height,
          etag: uploadedR2.etag,
          checksumSha256: uploadedR2.checksumSha256,
          visibility,
          status,
          displayOrder,
          uploadedBy: req.admin?.id ?? null,
        });

        return res.status(201).json({
          success: true,
          data: record,
        });
      } catch (dbErr) {
        // Compensating rollback: remove the newly uploaded R2 object if DB insert failed
        let r2CleanedUp = false;
        try {
          await r2Service.deleteR2MediaObject(uploadedR2.objectKey);
          r2CleanedUp = true;
        } catch (cleanupErr) {
          console.error('[SALASAR R2 Rollback Cleanup Error]', cleanupErr?.message);
        }

        if (dbErr instanceof ApiError) {
          dbErr.details = { ...(dbErr.details || {}), r2ObjectCleanedUp: r2CleanedUp };
          throw dbErr;
        }
        throw new ApiError(
          500,
          'Database persistence failed after upload; uploaded R2 object was cleaned up.',
          'DB_PERSISTENCE_FAILED',
          { r2ObjectCleanedUp: r2CleanedUp },
        );
      }
    } finally {
      await cleanupTempUploadFile(file);
    }
  });

  /**
   * GET /api/media (Public)
   * Returns ONLY media explicitly marked `visibility = 'public' AND status = 'published'`.
   */
  const listPublicMedia = asyncHandler(async (req, res) => {
    const rows = await mediaModel.listMediaAssets({
      category: typeof req.query?.category === 'string' ? req.query.category : null,
      sourceType: typeof req.query?.sourceType === 'string' ? req.query.sourceType : null,
      provider: typeof req.query?.provider === 'string' ? req.query.provider : null,
      publicOnly: true,
      limit: req.query?.limit,
    });

    return res.status(200).json({
      success: true,
      count: rows.length,
      data: rows,
    });
  });

  /**
   * GET /api/media/:id (Public)
   * Returns single media metadata ONLY if `visibility = 'public' AND status = 'published'`.
   * Returns 404 for private or draft media so private assets can never be leaked.
   */
  const getPublicMediaById = asyncHandler(async (req, res) => {
    assertValidUuid(req.params.id);
    const record = await mediaModel.getMediaAssetById(req.params.id, { publicOnly: true });
    if (!record) {
      throw new ApiError(404, 'Public media asset not found.', 'MEDIA_NOT_FOUND');
    }

    return res.status(200).json({
      success: true,
      data: record,
    });
  });

  /**
   * GET /api/media/:id/content (Public)
   * Streams R2 object bytes ONLY when `visibility = 'public' AND status = 'published'`.
   * Supports HTTP `Range` (`206 Partial Content`) with `Accept-Ranges`, `Content-Range`, and
   * `Content-Length` headers for smooth HTML5 `<video>` playback, seeking, and scrubbing.
   */
  const getPublicMediaContent = asyncHandler(async (req, res) => {
    assertValidUuid(req.params.id);
    const record = await mediaModel.getPublicR2ObjectForDelivery(req.params.id);
    if (!record || !record.object_key) {
      throw new ApiError(404, 'Public media object not found.', 'MEDIA_OBJECT_NOT_FOUND');
    }

    if (shouldUseDirectR2Redirect()) {
      const targetUrl =
        record.public_url || (await r2Service.createR2PresignedGetUrl(record.object_key, { expiresIn: 3600 }));
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('Cache-Control', record.public_url ? 'public, max-age=3600' : 'private, no-store');
      return res.redirect(302, targetUrl);
    }

    const rawRangeHeader = typeof req.headers?.range === 'string' ? req.headers.range : null;

    // Serve instant 304 Not Modified for non-range requests when client already cached this immutable ETag
    if (!rawRangeHeader && record.etag && req.headers?.['if-none-match'] === record.etag) {
      res.setHeader('ETag', record.etag);
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      return res.status(304).end();
    }

    const totalSize = record.size_bytes !== null && record.size_bytes !== undefined
      ? Number(record.size_bytes)
      : null;

    let parsedRange = null;
    if (rawRangeHeader) {
      parsedRange = parseHttpByteRange(rawRangeHeader, totalSize);
      if (!parsedRange || !parsedRange.valid) {
        if (Number.isFinite(totalSize) && totalSize > 0) {
          res.setHeader('Content-Range', `bytes */${totalSize}`);
        }
        res.setHeader('Accept-Ranges', 'bytes');
        return res.status(416).end();
      }
    }

    const r2Response = parsedRange
      ? await r2Service.getR2MediaObject(record.object_key, { range: parsedRange.header })
      : await r2Service.getR2MediaObject(record.object_key);

    res.setHeader('Content-Type', record.mime_type || r2Response.ContentType || 'application/octet-stream');
    res.setHeader('Accept-Ranges', 'bytes');
    if (record.etag || r2Response.ETag) {
      res.setHeader('ETag', record.etag || r2Response.ETag);
    }
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');

    const isPartial = Boolean(parsedRange || r2Response.ContentRange);
    const statusCode = isPartial ? 206 : 200;

    if (isPartial) {
      const contentRange = r2Response.ContentRange || parsedRange?.contentRange;
      if (contentRange) {
        res.setHeader('Content-Range', contentRange);
      }
      const chunkLength = r2Response.ContentLength ?? parsedRange?.contentLength;
      if (chunkLength !== undefined && chunkLength !== null) {
        res.setHeader('Content-Length', String(chunkLength));
      }
    } else if (r2Response.ContentLength !== undefined && r2Response.ContentLength !== null) {
      res.setHeader('Content-Length', String(r2Response.ContentLength));
    } else if (record.size_bytes) {
      res.setHeader('Content-Length', String(record.size_bytes));
    }

    res.status(statusCode);

    if (r2Response.Body && typeof r2Response.Body.pipe === 'function') {
      return r2Response.Body.pipe(res);
    }
    if (r2Response.Body && typeof r2Response.Body.transformToByteArray === 'function') {
      const bytes = await r2Response.Body.transformToByteArray();
      return res.send(Buffer.from(bytes));
    }
    return res.end();
  });

  /**
   * GET /api/media/admin (Admin-protected)
   * Lists all media assets (including private and draft assets).
   */
  const listAdminMedia = asyncHandler(async (req, res) => {
    const rows = await mediaModel.listMediaAssets({
      category: typeof req.query?.category === 'string' ? req.query.category : null,
      sourceType: typeof req.query?.sourceType === 'string' ? req.query.sourceType : null,
      provider: typeof req.query?.provider === 'string' ? req.query.provider : null,
      publicOnly: false,
      limit: req.query?.limit,
    });

    return res.status(200).json({
      success: true,
      count: rows.length,
      data: rows,
    });
  });

  /**
   * GET /api/media/admin/:id (Admin-protected)
   * Retrieves full media metadata (public or private) for authenticated administrators.
   */
  const getAdminMediaById = asyncHandler(async (req, res) => {
    assertValidUuid(req.params.id);
    const record = await mediaModel.getMediaAssetById(req.params.id, { publicOnly: false });
    if (!record) {
      throw new ApiError(404, 'Media asset not found.', 'MEDIA_NOT_FOUND');
    }

    return res.status(200).json({
      success: true,
      data: record,
    });
  });

  /**
   * GET /api/media/admin/:id/content (Admin-protected)
   * Streams R2 object bytes via backend S3Client without exposing R2 credentials.
   * Supports HTTP `Range` (`206 Partial Content`) so admin pre-publish MP4 previews support seeking.
   */
  const getAdminMediaContent = asyncHandler(async (req, res) => {
    assertValidUuid(req.params.id);
    const record = await mediaModel.getMediaAssetById(req.params.id, { publicOnly: false });
    if (!record || record.source_type !== 'r2_upload' || !record.object_key) {
      throw new ApiError(404, 'R2 media object not found.', 'MEDIA_OBJECT_NOT_FOUND');
    }

    if (shouldUseDirectR2Redirect()) {
      const signedUrl = await r2Service.createR2PresignedGetUrl(record.object_key, { expiresIn: 300 });
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('Cache-Control', 'private, no-store');
      return res.redirect(302, signedUrl);
    }

    const rawRangeHeader = typeof req.headers?.range === 'string' ? req.headers.range : null;

    if (!rawRangeHeader && record.etag && req.headers?.['if-none-match'] === record.etag) {
      res.setHeader('ETag', record.etag);
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('Cache-Control', 'private, max-age=300');
      return res.status(304).end();
    }

    const totalSize = record.size_bytes !== null && record.size_bytes !== undefined
      ? Number(record.size_bytes)
      : null;

    let parsedRange = null;
    if (rawRangeHeader) {
      parsedRange = parseHttpByteRange(rawRangeHeader, totalSize);
      if (!parsedRange || !parsedRange.valid) {
        if (Number.isFinite(totalSize) && totalSize > 0) {
          res.setHeader('Content-Range', `bytes */${totalSize}`);
        }
        res.setHeader('Accept-Ranges', 'bytes');
        return res.status(416).end();
      }
    }

    const r2Response = parsedRange
      ? await r2Service.getR2MediaObject(record.object_key, { range: parsedRange.header })
      : await r2Service.getR2MediaObject(record.object_key);

    res.setHeader('Content-Type', record.mime_type || r2Response.ContentType || 'application/octet-stream');
    res.setHeader('Accept-Ranges', 'bytes');
    if (record.etag || r2Response.ETag) {
      res.setHeader('ETag', record.etag || r2Response.ETag);
    }
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'private, max-age=300');

    const isPartial = Boolean(parsedRange || r2Response.ContentRange);
    const statusCode = isPartial ? 206 : 200;

    if (isPartial) {
      const contentRange = r2Response.ContentRange || parsedRange?.contentRange;
      if (contentRange) {
        res.setHeader('Content-Range', contentRange);
      }
      const chunkLength = r2Response.ContentLength ?? parsedRange?.contentLength;
      if (chunkLength !== undefined && chunkLength !== null) {
        res.setHeader('Content-Length', String(chunkLength));
      }
    } else if (r2Response.ContentLength !== undefined && r2Response.ContentLength !== null) {
      res.setHeader('Content-Length', String(r2Response.ContentLength));
    } else if (record.size_bytes) {
      res.setHeader('Content-Length', String(record.size_bytes));
    }

    res.status(statusCode);

    if (r2Response.Body && typeof r2Response.Body.pipe === 'function') {
      return r2Response.Body.pipe(res);
    }
    if (r2Response.Body && typeof r2Response.Body.transformToByteArray === 'function') {
      const bytes = await r2Response.Body.transformToByteArray();
      return res.send(Buffer.from(bytes));
    }
    return res.end();
  });

  /**
   * PUT /api/media/admin/:id/replace (Admin-protected)
   * Replaces an existing R2 upload: validates & uploads new file, updates Neon metadata,
   * then deletes the old R2 object (or rolls back the new R2 object if DB update fails).
   */
  const replaceR2Media = asyncHandler(async (req, res) => {
    assertValidUuid(req.params.id);
    const file = req.file;
    if (!file) {
      throw new ApiError(400, 'No replacement file provided.', 'FILE_REQUIRED');
    }

    try {
      const existing = await mediaModel.getMediaAssetById(req.params.id, { publicOnly: false });
      if (!existing || existing.source_type !== 'r2_upload') {
        throw new ApiError(404, 'Existing R2 media asset not found.', 'MEDIA_NOT_FOUND');
      }

      const category =
        typeof req.body?.category === 'string' && req.body.category.trim()
          ? req.body.category.trim()
          : existing.category;

      const validated = await r2Service.validateUploadedFileOnDisk({
        filePath: file.path,
        originalFilename: file.originalname,
        category,
      });

      if (!validated.valid) {
        const status = validated.code === 'R2_FILE_TOO_LARGE' ? 413 : 400;
        throw new ApiError(status, validated.message, validated.code);
      }

      const visibility = parseVisibility(req.body?.visibility, existing.visibility || 'private');
      const status = parseStatus(req.body?.status, existing.status || 'draft');
      const title = parseTitle(req.body?.title) ?? existing.title;

      const newR2 = await r2Service.uploadValidatedFileToR2({
        filePath: file.path,
        validated: validated.data,
        visibility,
      });

      // Confirm the replacement object is readable in R2 before modifying Neon metadata
      if (typeof r2Service.headR2MediaObject === 'function') {
        try {
          await r2Service.headR2MediaObject(newR2.objectKey);
        } catch {
          await r2Service.deleteR2MediaObject(newR2.objectKey).catch(() => {});
          throw new ApiError(
            502,
            'Uploaded replacement object could not be verified in Cloudflare R2; original media was preserved.',
            'R2_REPLACEMENT_VERIFICATION_FAILED',
          );
        }
      }

      let updatedRecord;
      try {
        updatedRecord = await mediaModel.updateR2MediaAssetById(req.params.id, {
          category: newR2.category,
          title,
          publicUrl: newR2.publicUrl,
          bucketName: newR2.bucketName,
          objectKey: newR2.objectKey,
          originalFilename: newR2.originalFilename,
          mimeType: newR2.mimeType,
          sizeBytes: newR2.sizeBytes,
          width: newR2.width,
          height: newR2.height,
          etag: newR2.etag,
          checksumSha256: newR2.checksumSha256,
          visibility,
          status,
        });
      } catch (dbErr) {
        await r2Service.deleteR2MediaObject(newR2.objectKey).catch(() => {});
        throw dbErr;
      }

      // Clean up superseded R2 object only when no other record references it
      let oldObjectDeleted = false;
      if (existing.object_key && existing.object_key !== newR2.objectKey) {
        const stillReferenced =
          typeof mediaModel.countOtherMediaAssetsUsingObjectKey === 'function'
            ? (await mediaModel.countOtherMediaAssetsUsingObjectKey(
                existing.object_key,
                req.params.id,
              )) > 0
            : false;

        if (!stillReferenced) {
          try {
            await r2Service.deleteR2MediaObject(existing.object_key);
            oldObjectDeleted = true;
          } catch (err) {
            console.error('[SALASAR R2 Old Object Cleanup Warning]', err?.message);
          }
        }
      }

      return res.status(200).json({
        success: true,
        data: updatedRecord,
        meta: { oldObjectDeleted },
      });
    } finally {
      await cleanupTempUploadFile(file);
    }
  });

  /**
   * PATCH /api/media/admin/:id (Admin-protected)
   * Updates title, category, visibility, status (draft/published), displayOrder,
   * and — for Instagram/YouTube embed rows — re-validates a new embed URL.
   */
  const updateAdminMedia = asyncHandler(async (req, res) => {
    assertValidUuid(req.params.id);
    const existing = await mediaModel.getMediaAssetById(req.params.id, { publicOnly: false });
    if (!existing) {
      throw new ApiError(404, 'Media asset not found.', 'MEDIA_NOT_FOUND');
    }

    const updates = {};

    if (req.body?.category !== undefined) {
      const cat = typeof req.body.category === 'string' ? req.body.category.trim() : '';
      if (!ALLOWED_MEDIA_CATEGORIES.has(cat)) {
        throw new ApiError(400, 'Invalid media category.', 'INVALID_MEDIA_CATEGORY');
      }
      updates.category = cat;
    }

    if (req.body?.title !== undefined) {
      updates.title = parseTitle(req.body.title);
    }

    if (req.body?.visibility !== undefined) {
      if (!ALLOWED_VISIBILITY.has(req.body.visibility)) {
        throw new ApiError(400, 'Visibility must be "public" or "private".', 'INVALID_VISIBILITY');
      }
      updates.visibility = req.body.visibility;
    }

    if (req.body?.status !== undefined) {
      if (!ALLOWED_STATUS.has(req.body.status)) {
        throw new ApiError(400, 'Status must be "draft" or "published".', 'INVALID_STATUS');
      }
      updates.status = req.body.status;
    }

    if (req.body?.displayOrder !== undefined) {
      const num = Number(req.body.displayOrder);
      if (!Number.isInteger(num)) {
        throw new ApiError(400, 'displayOrder must be an integer.', 'INVALID_DISPLAY_ORDER');
      }
      updates.displayOrder = num;
    }

    if (req.body?.thumbnailMediaId !== undefined) {
      const nextCategory = updates.category ?? existing.category;
      if (req.body.thumbnailMediaId === null || req.body.thumbnailMediaId === '') {
        updates.thumbnailMediaId = null;
      } else {
        if (nextCategory === 'thumbnails') {
          throw new ApiError(
            400,
            'Assets in the "thumbnails" category cannot reference another thumbnail asset.',
            'THUMBNAIL_CANNOT_CHAIN',
          );
        }
        assertValidUuid(req.body.thumbnailMediaId);
        await assertValidThumbnailMediaReference({
          thumbnailMediaId: req.body.thumbnailMediaId,
          mediaModel,
          selfMediaId: existing.id,
        });
        updates.thumbnailMediaId = req.body.thumbnailMediaId;
      }
    }

    if (req.body?.url !== undefined) {
      if (existing.source_type === 'r2_upload') {
        throw new ApiError(
          400,
          'Cannot attach a social embed URL to an R2 upload record. Use the R2 replace endpoint instead.',
          'EMBED_URL_NOT_ALLOWED_ON_R2',
        );
      }
      const parsed = parseAndValidateEmbedUrl(req.body.url);
      if (!parsed.valid) {
        throw new ApiError(400, parsed.message, parsed.code);
      }
      updates.sourceType = parsed.data.sourceType;
      updates.provider = parsed.data.provider;
      updates.sourceUrl = parsed.data.sourceUrl;
      updates.embedUrl = parsed.data.embedUrl;
      updates.externalMediaId = parsed.data.externalMediaId;
      updates.aspectRatio = parsed.data.aspectRatio;
      updates.embedMetadata = parsed.data.embedMetadata;
    }

    const updated = await mediaModel.updateMediaAssetById(req.params.id, updates);
    return res.status(200).json({
      success: true,
      data: updated,
    });
  });

  /**
   * DELETE /api/media/admin/:id (Admin-protected)
   * 1. Verifies no portfolio/client/media records still reference this asset (409 MEDIA_ASSET_IN_USE).
   * 2. Deletes the Neon record first so DB failures never leave dangling broken R2 links.
   * 3. Removes the R2 object (for `r2_upload`) when no other row references that key,
   *    reporting any partial R2 cleanup failure explicitly instead of silently ignoring it.
   */
  const deleteAdminMedia = asyncHandler(async (req, res) => {
    assertValidUuid(req.params.id);
    const existing = await mediaModel.getMediaAssetById(req.params.id, { publicOnly: false });
    if (!existing) {
      throw new ApiError(404, 'Media asset not found.', 'MEDIA_NOT_FOUND');
    }

    if (typeof mediaModel.findMediaAssetReferences === 'function') {
      const refs = await mediaModel.findMediaAssetReferences(req.params.id);
      if (refs.length > 0) {
        const refSummary = refs.map((r) => `${r.source_table} (${r.reference_count})`).join(', ');
        throw new ApiError(
          409,
          `Cannot delete media asset because it is still referenced by: ${refSummary}. Unlink it first.`,
          'MEDIA_ASSET_IN_USE',
          { references: refs },
        );
      }
    }

    const deleted = await mediaModel.deleteMediaAssetById(req.params.id);
    let r2ObjectDeleted = false;
    let r2CleanupPending = false;

    if (existing.source_type === 'r2_upload' && existing.object_key) {
      const stillShared =
        typeof mediaModel.countOtherMediaAssetsUsingObjectKey === 'function'
          ? (await mediaModel.countOtherMediaAssetsUsingObjectKey(existing.object_key, null)) > 0
          : false;

      if (!stillShared) {
        try {
          await r2Service.deleteR2MediaObject(existing.object_key);
          r2ObjectDeleted = true;
        } catch (cleanupErr) {
          r2CleanupPending = true;
          console.error('[SALASAR R2 Post-Delete Cleanup Warning]', cleanupErr?.message);
        }
      }
    }

    return res.status(200).json({
      success: true,
      data: {
        deletedId: deleted?.id ?? existing.id,
        sourceType: existing.source_type,
        r2ObjectDeleted,
        r2CleanupPending,
      },
    });
  });

  const wrapMediaWrite = (handler) => (req, res, next) => {
    const origJson = res.json.bind(res);
    res.json = (body) => {
      invalidatePublicPortfolioCache();
      return origJson(body);
    };
    return handler(req, res, next);
  };

  return {
    validateEmbed,
    createEmbedMedia: wrapMediaWrite(createEmbedMedia),
    getPublicEmbedMedia,
    validateR2Upload,
    presignR2Upload,
    completeR2Upload: wrapMediaWrite(completeR2Upload),
    completeReplaceR2Media: wrapMediaWrite(completeReplaceR2Media),
    uploadR2Media: wrapMediaWrite(uploadR2Media),
    listPublicMedia,
    getPublicMediaById,
    getPublicMediaContent,
    listAdminMedia,
    getAdminMediaById,
    getAdminMediaContent,
    replaceR2Media: wrapMediaWrite(replaceR2Media),
    updateAdminMedia: wrapMediaWrite(updateAdminMedia),
    deleteAdminMedia: wrapMediaWrite(deleteAdminMedia),
  };
}

const defaultController = createMediaController();
export const {
  validateEmbed,
  createEmbedMedia,
  getPublicEmbedMedia,
  validateR2Upload,
  presignR2Upload,
  completeR2Upload,
  completeReplaceR2Media,
  uploadR2Media,
  listPublicMedia,
  getPublicMediaById,
  getPublicMediaContent,
  listAdminMedia,
  getAdminMediaById,
  getAdminMediaContent,
  replaceR2Media,
  updateAdminMedia,
  deleteAdminMedia,
} = defaultController;
