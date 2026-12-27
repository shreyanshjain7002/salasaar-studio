import {
  DEFAULT_HEADING_COLOR,
  defaultAppearanceModel,
} from '../models/appearance.model.js';
import { defaultMediaAssetModel } from '../models/mediaAsset.model.js';
import {
  BACKGROUND_MAX_HEIGHT,
  BACKGROUND_MAX_WIDTH,
  BACKGROUND_MIN_HEIGHT,
  BACKGROUND_MIN_WIDTH,
  R2_ALLOWED_BACKGROUND_MIMES,
  R2_MAX_BACKGROUND_IMAGE_BYTES,
  buildR2PublicUrl,
  defaultR2MediaService,
} from '../services/r2Media.service.js';
import { cleanupTempUploadFile } from '../middleware/upload.middleware.js';
import { validateHexColor } from '../utils/imageDimensions.js';
import { ApiError, asyncHandler } from '../utils/ApiError.js';
import { invalidatePublicPortfolioCache } from '../utils/responseCache.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_FITS = new Set(['cover', 'contain']);

const BACKGROUND_UPLOAD_LIMITS = Object.freeze({
  maxBytes: R2_MAX_BACKGROUND_IMAGE_BYTES,
  minWidth: BACKGROUND_MIN_WIDTH,
  minHeight: BACKGROUND_MIN_HEIGHT,
  maxWidth: BACKGROUND_MAX_WIDTH,
  maxHeight: BACKGROUND_MAX_HEIGHT,
  allowedMimeTypes: Array.from(R2_ALLOWED_BACKGROUND_MIMES),
});

export function createAppearanceController({
  appearanceModel = defaultAppearanceModel,
  mediaModel = defaultMediaAssetModel,
  r2Service = defaultR2MediaService,
} = {}) {
  /**
   * Safely deletes an obsolete R2 object AFTER DB state has already committed.
   * Checks that no other media_assets row still references the object_key, and
   * enqueues into `public.r2_cleanup_queue` if Cloudflare R2 returns a transient error.
   */
  async function deleteObsoleteR2ObjectSafely(target) {
    if (!target?.objectKey) {
      return { deleted: false, queuedForRetry: false };
    }

    const stillReferenced =
      typeof mediaModel.countOtherMediaAssetsUsingObjectKey === 'function'
        ? (await mediaModel.countOtherMediaAssetsUsingObjectKey(target.objectKey, null)) > 0
        : false;

    if (stillReferenced) {
      return { deleted: false, queuedForRetry: false };
    }

    try {
      await r2Service.deleteR2MediaObject(target.objectKey);
      return { deleted: true, queuedForRetry: false };
    } catch (err) {
      console.error('[SALASAR R2 Background Cleanup Warning]', err?.message);
      if (typeof appearanceModel.enqueueR2Cleanup === 'function') {
        await appearanceModel.enqueueR2Cleanup({
          bucketName: target.bucketName || 'salasar-studio-assets',
          objectKey: target.objectKey,
          mediaAssetId: target.mediaAssetId ?? null,
          errorMessage: err?.message || 'R2 delete failed',
        });
      }
      return { deleted: false, queuedForRetry: true };
    }
  }

  /**
   * Retries any previously queued R2 object deletions to prevent orphaned files.
   */
  async function drainR2CleanupQueue() {
    if (typeof appearanceModel.listPendingR2Cleanup !== 'function') {
      return { processed: 0, deleted: 0, remaining: 0 };
    }

    const items = await appearanceModel.listPendingR2Cleanup(20);
    let deleted = 0;
    let remaining = 0;

    for (const item of items) {
      const stillReferenced =
        typeof mediaModel.countOtherMediaAssetsUsingObjectKey === 'function'
          ? (await mediaModel.countOtherMediaAssetsUsingObjectKey(item.object_key, null)) > 0
          : false;

      if (stillReferenced) {
        await appearanceModel.deleteR2CleanupEntry(item.id);
        continue;
      }

      try {
        await r2Service.deleteR2MediaObject(item.object_key);
        await appearanceModel.deleteR2CleanupEntry(item.id);
        deleted += 1;
      } catch (err) {
        remaining += 1;
        await appearanceModel.markR2CleanupAttemptFailed(
          item.id,
          err?.message || 'R2 cleanup retry failed',
        );
      }
    }

    return { processed: items.length, deleted, remaining };
  }

  // ---- PUBLIC READ-ONLY ENDPOINT ----

  /**
   * GET /api/portfolio/appearance (Public)
   * Returns only the active published background metadata & PORTFOLIO heading colour.
   * Never exposes draft media, object keys, bucket names, or admin info.
   */
  const getPublicAppearance = asyncHandler(async (_req, res) => {
    const data = await appearanceModel.getPublicMainPageAppearance();
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    return res.status(200).json({ success: true, data });
  });

  // ---- ADMIN ENDPOINTS (All protected by requireStudioAdmin) ----

  /**
   * GET /api/admin/appearance
   */
  const getAdminAppearance = asyncHandler(async (_req, res) => {
    const data = await appearanceModel.getAdminMainPageAppearance();
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({
      success: true,
      data: {
        ...data,
        limits: BACKGROUND_UPLOAD_LIMITS,
      },
    });
  });

  /**
   * POST /api/admin/appearance/background/presign
   * Issues a short-lived presigned Cloudflare R2 PUT URL for high-resolution background images (<=25MB).
   */
  const presignDraftBackground = asyncHandler(async (req, res) => {
    const result = await r2Service.createR2PresignedUpload({
      category: 'main-background',
      filename: req.body?.filename,
      mimeType: req.body?.mimeType,
      sizeBytes: req.body?.sizeBytes,
      isBackground: true,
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
   * POST /api/admin/appearance/background/complete
   * Verifies a browser-uploaded background object directly in Cloudflare R2
   * (magic bytes + 1280x720..8192x8192 resolution + <=25MB), saves draft metadata in Neon,
   * stages `draft_background_media_id`, and cleans up any previous unpublished draft.
   */
  const completeDraftBackground = asyncHandler(async (req, res) => {
    const objectKey = typeof req.body?.objectKey === 'string' ? req.body.objectKey.trim() : '';
    const originalFilename =
      typeof req.body?.originalFilename === 'string' ? req.body.originalFilename.trim() : '';

    if (!objectKey) {
      throw new ApiError(
        400,
        'objectKey is required to complete direct R2 background upload.',
        'OBJECT_KEY_REQUIRED',
      );
    }

    const verified = await r2Service.verifyDirectR2UploadedObject({
      objectKey,
      originalFilename,
      category: 'main-background',
      visibility: 'private',
      isBackground: true,
    });

    if (!verified.valid) {
      const status =
        verified.code === 'R2_FILE_TOO_LARGE'
          ? 413
          : verified.code === 'R2_UPLOAD_VERIFICATION_FAILED'
            ? 502
            : 400;
      throw new ApiError(status, verified.message, verified.code);
    }

    const uploadedR2 = verified.data;
    const title =
      typeof req.body?.title === 'string' && req.body.title.trim()
        ? req.body.title.trim().slice(0, 240)
        : uploadedR2.originalFilename;

    let mediaRecord;
    let staged;
    try {
      mediaRecord = await mediaModel.insertR2MediaAsset({
        category: 'main-background',
        title,
        publicUrl: null,
        bucketName: uploadedR2.bucketName,
        objectKey: uploadedR2.objectKey,
        originalFilename: uploadedR2.originalFilename,
        mimeType: uploadedR2.mimeType,
        sizeBytes: uploadedR2.sizeBytes,
        width: uploadedR2.width,
        height: uploadedR2.height,
        etag: uploadedR2.etag,
        checksumSha256: uploadedR2.checksumSha256,
        visibility: 'private',
        status: 'draft',
        displayOrder: 0,
        uploadedBy: req.admin?.id ?? null,
      });

      staged = await appearanceModel.stageDraftBackground({
        mediaAssetId: mediaRecord.id,
        adminId: req.admin?.id ?? null,
      });
    } catch (dbErr) {
      await r2Service.deleteR2MediaObject(uploadedR2.objectKey).catch(() => {});
      if (mediaRecord?.id && typeof mediaModel.deleteMediaAssetById === 'function') {
        await mediaModel.deleteMediaAssetById(mediaRecord.id).catch(() => {});
      }
      throw dbErr;
    }

    const previousDraftCleanup = await deleteObsoleteR2ObjectSafely(staged.supersededDraftR2);
    const queueRetry = await drainR2CleanupQueue();

    return res.status(201).json({
      success: true,
      message: 'Background image uploaded to draft preview. Publish to apply it to the main page.',
      data: {
        ...staged.appearance,
        pendingCleanupCount: queueRetry.remaining,
        limits: BACKGROUND_UPLOAD_LIMITS,
      },
      meta: {
        previousDraftDeleted: previousDraftCleanup.deleted,
        previousDraftQueuedForRetry: previousDraftCleanup.queuedForRetry,
      },
    });
  });

  /**
   * POST /api/admin/appearance/background/upload
   * Validates a high-res JPEG/PNG/WebP image (1280x720..8192x8192, <=25MB), uploads original
   * bytes to Cloudflare R2 under `backgrounds/`, verifies via HeadObject, persists draft metadata
   * in Neon `media_assets`, and attaches it to `main_page_appearance.draft_background_media_id`.
   * Live public background remains untouched until explicit publish.
   */
  const uploadDraftBackground = asyncHandler(async (req, res) => {
    const file = req.file;
    if (!file) {
      throw new ApiError(
        400,
        'No background image provided. Send multipart form-data field "file".',
        'FILE_REQUIRED',
      );
    }

    let uploadedR2 = null;
    try {
      const validated = await r2Service.validateBackgroundImageOnDisk({
        filePath: file.path,
        originalFilename: file.originalname,
      });

      if (!validated.valid) {
        const status = validated.code === 'R2_FILE_TOO_LARGE' ? 413 : 400;
        throw new ApiError(status, validated.message, validated.code);
      }

      uploadedR2 = await r2Service.uploadValidatedFileToR2({
        filePath: file.path,
        validated: validated.data,
        visibility: 'private',
      });

      // Confirm object exists in R2 before committing metadata to Neon
      if (typeof r2Service.headR2MediaObject === 'function') {
        try {
          await r2Service.headR2MediaObject(uploadedR2.objectKey);
        } catch {
          await r2Service.deleteR2MediaObject(uploadedR2.objectKey).catch(() => {});
          throw new ApiError(
            502,
            'Uploaded background image could not be verified in Cloudflare R2.',
            'R2_UPLOAD_VERIFICATION_FAILED',
          );
        }
      }

      const title =
        typeof req.body?.title === 'string' && req.body.title.trim()
          ? req.body.title.trim().slice(0, 240)
          : validated.data.originalFilename;

      let mediaRecord;
      let staged;
      try {
        mediaRecord = await mediaModel.insertR2MediaAsset({
          category: 'main-background',
          title,
          publicUrl: null, // Remains private until explicitly published
          bucketName: uploadedR2.bucketName,
          objectKey: uploadedR2.objectKey,
          originalFilename: uploadedR2.originalFilename,
          mimeType: uploadedR2.mimeType,
          sizeBytes: uploadedR2.sizeBytes,
          width: uploadedR2.width,
          height: uploadedR2.height,
          etag: uploadedR2.etag,
          checksumSha256: uploadedR2.checksumSha256,
          visibility: 'private',
          status: 'draft',
          displayOrder: 0,
          uploadedBy: req.admin?.id ?? null,
        });

        staged = await appearanceModel.stageDraftBackground({
          mediaAssetId: mediaRecord.id,
          adminId: req.admin?.id ?? null,
        });
      } catch (dbErr) {
        // Compensating cleanup: remove newly uploaded R2 object if DB fails (keep existing live background intact)
        await r2Service.deleteR2MediaObject(uploadedR2.objectKey).catch(() => {});
        if (mediaRecord?.id && typeof mediaModel.deleteMediaAssetById === 'function') {
          await mediaModel.deleteMediaAssetById(mediaRecord.id).catch(() => {});
        }
        throw dbErr;
      }

      // Clean up any previous unpublished draft R2 object safely after staging commits
      const previousDraftCleanup = await deleteObsoleteR2ObjectSafely(staged.supersededDraftR2);
      const queueRetry = await drainR2CleanupQueue();

      return res.status(201).json({
        success: true,
        message: 'Background image uploaded to draft preview. Publish to apply it to the main page.',
        data: {
          ...staged.appearance,
          pendingCleanupCount: queueRetry.remaining,
          limits: BACKGROUND_UPLOAD_LIMITS,
        },
        meta: {
          previousDraftDeleted: previousDraftCleanup.deleted,
          previousDraftQueuedForRetry: previousDraftCleanup.queuedForRetry,
        },
      });
    } finally {
      await cleanupTempUploadFile(file);
    }
  });

  /**
   * POST /api/admin/appearance/background/publish
   * 1. Verifies target R2 object is readable via HeadObject.
   * 2. Atomically activates the new background in Neon and cleans up the previous active DB record.
   * 3. ONLY AFTER commit succeeds, automatically deletes the previous active background from R2
   *    (enqueueing into r2_cleanup_queue if R2 fails transiently) and drains pending retries.
   */
  const publishBackground = asyncHandler(async (req, res) => {
    const rawMediaId = req.body?.mediaAssetId;
    let mediaAssetId = null;
    if (rawMediaId !== undefined && rawMediaId !== null && rawMediaId !== '') {
      if (typeof rawMediaId !== 'string' || !UUID_RE.test(rawMediaId)) {
        throw new ApiError(400, 'Invalid mediaAssetId UUID.', 'INVALID_MEDIA_ID');
      }
      mediaAssetId = rawMediaId;
    }

    let backgroundFit;
    if (req.body?.backgroundFit !== undefined) {
      if (typeof req.body.backgroundFit !== 'string' || !ALLOWED_FITS.has(req.body.backgroundFit)) {
        throw new ApiError(400, 'backgroundFit must be "cover" or "contain".', 'INVALID_BACKGROUND_FIT');
      }
      backgroundFit = req.body.backgroundFit;
    }

    // Pre-check that the draft/target object actually exists in Cloudflare R2 before swapping active pointer
    const currentAdminState = await appearanceModel.getAdminMainPageAppearance();
    const candidateId = mediaAssetId || currentAdminState.draftBackground?.id || null;
    if (!candidateId) {
      throw new ApiError(
        400,
        'No draft background image is staged. Upload a background image first.',
        'NO_DRAFT_BACKGROUND',
      );
    }

    const candidateAsset = await mediaModel.getMediaAssetById(candidateId, { publicOnly: false });
    if (
      !candidateAsset ||
      candidateAsset.source_type !== 'r2_upload' ||
      candidateAsset.category !== 'main-background' ||
      !candidateAsset.object_key
    ) {
      throw new ApiError(
        404,
        'Staged background image record not found.',
        'BACKGROUND_ASSET_NOT_FOUND',
      );
    }

    if (typeof r2Service.headR2MediaObject === 'function') {
      try {
        await r2Service.headR2MediaObject(candidateAsset.object_key);
      } catch {
        throw new ApiError(
          502,
          'Could not verify staged background image in Cloudflare R2. Existing live background was retained.',
          'R2_PUBLISH_VERIFICATION_FAILED',
        );
      }
    }

    const publicUrlBuilder =
      typeof r2Service.buildR2PublicUrl === 'function'
        ? r2Service.buildR2PublicUrl
        : buildR2PublicUrl;

    const result = await appearanceModel.publishBackground({
      mediaAssetId: candidateId,
      backgroundFit,
      adminId: req.admin?.id ?? null,
      buildPublicUrl: publicUrlBuilder,
    });

    // ONLY AFTER Neon activation committed: invalidate public snapshot cache & delete superseded R2 object
    invalidatePublicPortfolioCache();
    const cleanup = await deleteObsoleteR2ObjectSafely(result.supersededActiveR2);
    const queueRetry = await drainR2CleanupQueue();

    return res.status(200).json({
      success: true,
      message: result.supersededActiveR2
        ? cleanup.deleted
          ? 'New background published and previous background automatically removed from Cloudflare R2.'
          : 'New background published. Previous R2 object cleanup was queued for automatic retry.'
        : 'Background published to main page.',
      data: {
        ...result.appearance,
        pendingCleanupCount: queueRetry.remaining,
        limits: BACKGROUND_UPLOAD_LIMITS,
      },
      meta: {
        previousBackgroundReplaced: Boolean(result.supersededActiveR2),
        previousR2Deleted: cleanup.deleted,
        previousR2QueuedForRetry: cleanup.queuedForRetry,
        queueRetriedDeleted: queueRetry.deleted,
      },
    });
  });

  /**
   * DELETE /api/admin/appearance/background/draft
   */
  const discardDraftBackground = asyncHandler(async (req, res) => {
    const result = await appearanceModel.discardDraftBackground({
      adminId: req.admin?.id ?? null,
    });
    const cleanup = await deleteObsoleteR2ObjectSafely(result.discardedDraftR2);
    const queueRetry = await drainR2CleanupQueue();

    return res.status(200).json({
      success: true,
      message: 'Draft background preview discarded.',
      data: {
        ...result.appearance,
        pendingCleanupCount: queueRetry.remaining,
        limits: BACKGROUND_UPLOAD_LIMITS,
      },
      meta: {
        draftR2Deleted: cleanup.deleted,
        draftR2QueuedForRetry: cleanup.queuedForRetry,
      },
    });
  });

  /**
   * DELETE /api/admin/appearance/background
   * Deactivates the active background, restores the plain-white (#FFFFFF) default,
   * cleans up the obsolete DB row, and deletes the R2 object.
   */
  const removeActiveBackground = asyncHandler(async (req, res) => {
    const result = await appearanceModel.removeActiveBackground({
      adminId: req.admin?.id ?? null,
    });
    invalidatePublicPortfolioCache();
    const cleanup = await deleteObsoleteR2ObjectSafely(result.removedActiveR2);
    const queueRetry = await drainR2CleanupQueue();

    return res.status(200).json({
      success: true,
      message: 'Active background removed. Plain white (#FFFFFF) default restored.',
      data: {
        ...result.appearance,
        pendingCleanupCount: queueRetry.remaining,
        limits: BACKGROUND_UPLOAD_LIMITS,
      },
      meta: {
        r2Deleted: cleanup.deleted,
        r2QueuedForRetry: cleanup.queuedForRetry,
      },
    });
  });

  /**
   * PUT /api/admin/appearance/heading-color
   * Saves a validated #RRGGBB hex colour (or resets to default #F5E6C3 when `{ reset: true }`).
   */
  const updateHeadingColor = asyncHandler(async (req, res) => {
    const isReset = req.body?.reset === true;
    let color = DEFAULT_HEADING_COLOR;

    if (!isReset) {
      const check = validateHexColor(req.body?.color);
      if (!check.valid) {
        throw new ApiError(400, check.message, 'INVALID_HEX_COLOR');
      }
      color = check.color;
    }

    const appearance = await appearanceModel.updatePortfolioHeadingColor({
      color,
      adminId: req.admin?.id ?? null,
    });
    invalidatePublicPortfolioCache();

    return res.status(200).json({
      success: true,
      message: isReset
        ? `PORTFOLIO heading colour reset to original (${DEFAULT_HEADING_COLOR}).`
        : `PORTFOLIO heading colour saved (${color}).`,
      data: {
        ...appearance,
        limits: BACKGROUND_UPLOAD_LIMITS,
      },
    });
  });

  /**
   * PUT /api/admin/appearance/fit
   */
  const updateBackgroundFit = asyncHandler(async (req, res) => {
    const fit = req.body?.backgroundFit;
    if (typeof fit !== 'string' || !ALLOWED_FITS.has(fit)) {
      throw new ApiError(400, 'backgroundFit must be "cover" or "contain".', 'INVALID_BACKGROUND_FIT');
    }

    const appearance = await appearanceModel.updateBackgroundFit({
      fit,
      adminId: req.admin?.id ?? null,
    });
    invalidatePublicPortfolioCache();

    return res.status(200).json({
      success: true,
      message: `Background fit updated to ${fit}.`,
      data: {
        ...appearance,
        limits: BACKGROUND_UPLOAD_LIMITS,
      },
    });
  });

  /**
   * POST /api/admin/appearance/cleanup-retry
   */
  const retryPendingCleanup = asyncHandler(async (_req, res) => {
    const queueRetry = await drainR2CleanupQueue();
    const appearance = await appearanceModel.getAdminMainPageAppearance();
    return res.status(200).json({
      success: true,
      message:
        queueRetry.remaining === 0
          ? `R2 cleanup complete (${queueRetry.deleted} removed).`
          : `Retried cleanup: ${queueRetry.deleted} deleted, ${queueRetry.remaining} remaining.`,
      data: {
        ...appearance,
        limits: BACKGROUND_UPLOAD_LIMITS,
      },
      meta: queueRetry,
    });
  });

  return {
    getPublicAppearance,
    getAdminAppearance,
    presignDraftBackground,
    completeDraftBackground,
    uploadDraftBackground,
    publishBackground,
    discardDraftBackground,
    removeActiveBackground,
    updateHeadingColor,
    updateBackgroundFit,
    retryPendingCleanup,
  };
}
