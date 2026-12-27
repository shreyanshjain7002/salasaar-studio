import { defaultPortfolioModel } from '../models/portfolio.model.js';
import { defaultMediaAssetModel } from '../models/mediaAsset.model.js';
import { ApiError, asyncHandler } from '../utils/ApiError.js';
import { assertValidThumbnailMediaReference } from '../utils/thumbnailGuard.js';
import {
  getCachedPublicPortfolio,
  invalidatePublicPortfolioCache,
  setCachedPublicPortfolio,
} from '../utils/responseCache.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ALLOWED_KPI_KEYS = new Set([
  'total_projects_completed',
  'total_clients',
  'content_pieces_produced',
  'combined_social_media_reach',
  'total_views_generated',
  'social_media_platforms_covered',
]);
const ALLOWED_ANALYTICS_METRIC_TYPES = new Set(['reach', 'views']);
const HIGHLIGHT_TYPES = new Set([
  'milestone',
  'campaign',
  'reel',
  'case_study',
  'launch',
  'award',
  'other',
]);

function assertUuid(id, field = 'id') {
  if (typeof id !== 'string' || !UUID_RE.test(id)) {
    throw new ApiError(400, `Invalid UUID for ${field}.`, 'INVALID_UUID');
  }
  return id;
}

function assertOptionalUuid(id, field) {
  if (id === undefined) return undefined;
  if (id === null || id === '') return null;
  return assertUuid(id, field);
}

function requireNonEmptyString(val, field, maxLen = 240) {
  if (typeof val !== 'string' || !val.trim()) {
    throw new ApiError(400, `${field} is required.`, 'VALIDATION_ERROR');
  }
  return val.trim().slice(0, maxLen);
}

function optionalString(val, maxLen = 4000) {
  if (val === undefined) return undefined;
  if (val === null) return null;
  if (typeof val !== 'string') {
    throw new ApiError(400, 'Expected a string value.', 'VALIDATION_ERROR');
  }
  const trimmed = val.trim();
  return trimmed ? trimmed.slice(0, maxLen) : null;
}

function optionalInt(val, fallback = undefined) {
  if (val === undefined) return fallback;
  const num = Number(val);
  if (!Number.isInteger(num)) {
    throw new ApiError(400, 'Expected an integer value.', 'VALIDATION_ERROR');
  }
  return num;
}

function optionalNonNegativeInt(val, fallback = undefined) {
  if (val === undefined) return fallback;
  if (val === null || val === '') return null;
  const num = Number(val);
  if (!Number.isInteger(num) || num < 0) {
    throw new ApiError(400, 'Expected a non-negative integer.', 'VALIDATION_ERROR');
  }
  return num;
}

function optionalBool(val, fallback = undefined) {
  if (val === undefined) return fallback;
  if (typeof val !== 'boolean') {
    throw new ApiError(400, 'Expected a boolean value.', 'VALIDATION_ERROR');
  }
  return val;
}

function optionalKpiKey(val) {
  if (val === undefined) return undefined;
  if (val === null || val === '') return null;
  if (typeof val !== 'string' || !ALLOWED_KPI_KEYS.has(val.trim())) {
    throw new ApiError(
      400,
      'Invalid metricKey. Must be one of the 6 canonical KPI keys.',
      'VALIDATION_ERROR',
    );
  }
  return val.trim();
}

function assertNonNegativeMetricValueString(raw, field = 'value') {
  const str = requireNonEmptyString(String(raw ?? ''), field, 80);
  if (/^\s*-\s*\d/.test(str)) {
    throw new ApiError(400, `${field} cannot be negative.`, 'VALIDATION_ERROR');
  }
  return str;
}

function requireAnalyticsMetricType(val, field = 'metricType') {
  if (typeof val !== 'string' || !ALLOWED_ANALYTICS_METRIC_TYPES.has(val.trim().toLowerCase())) {
    throw new ApiError(400, `${field} must be "reach" or "views".`, 'VALIDATION_ERROR');
  }
  return val.trim().toLowerCase();
}

function requireNonNegativeNumber(val, field = 'value') {
  if (val === undefined || val === null || val === '') {
    throw new ApiError(400, `${field} is required.`, 'VALIDATION_ERROR');
  }
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) {
    throw new ApiError(400, `${field} must be a non-negative number.`, 'VALIDATION_ERROR');
  }
  return num;
}

function assertValidIsoDate(val, field) {
  if (typeof val !== 'string' || !ISO_DATE_RE.test(val.trim())) {
    throw new ApiError(400, `${field} must be a valid YYYY-MM-DD date.`, 'VALIDATION_ERROR');
  }
  const trimmed = val.trim();
  const [y, m, d] = trimmed.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    Number.isNaN(dt.getTime()) ||
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    throw new ApiError(400, `${field} is not a valid calendar date.`, 'VALIDATION_ERROR');
  }
  return trimmed;
}

function optionalIsoDate(val, field) {
  if (val === undefined) return undefined;
  if (val === null || val === '') return null;
  return assertValidIsoDate(val, field);
}

function normalizeSlug(raw, fallbackName = '') {
  const source = typeof raw === 'string' && raw.trim() ? raw.trim() : fallbackName;
  const slug = source
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!slug || !SLUG_RE.test(slug)) {
    throw new ApiError(400, 'A valid lowercase slug is required.', 'INVALID_SLUG');
  }
  return slug;
}

export function createPortfolioController({
  portfolioModel = defaultPortfolioModel,
  mediaModel = defaultMediaAssetModel,
} = {}) {
  const usePublicCache = portfolioModel === defaultPortfolioModel;
  const validateThumb = (thumbnailMediaId) =>
    assertValidThumbnailMediaReference({ thumbnailMediaId, mediaModel });

  // Ensures any committed admin mutation immediately invalidates the public snapshot cache.
  const invalidateIfLive = () => {
    if (usePublicCache) invalidatePublicPortfolioCache();
  };

  // ---- PUBLIC READ-ONLY ENDPOINTS ----

  const getPublicPortfolio = asyncHandler(async (req, res) => {
    if (usePublicCache) {
      let cached = getCachedPublicPortfolio();
      if (!cached) {
        const data = await portfolioModel.getPublicPortfolioSnapshot();
        cached = setCachedPublicPortfolio(data);
      }

      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('ETag', cached.etag);
      res.vary('Accept-Encoding');

      if (req.headers['if-none-match'] === cached.etag) {
        return res.status(304).end();
      }

      const acceptsGzip = /\bgzip\b/i.test(String(req.headers['accept-encoding'] || ''));
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      if (acceptsGzip) {
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Content-Length', String(cached.gzipBuffer.length));
        return res.status(200).end(cached.gzipBuffer);
      }

      res.setHeader('Content-Length', String(cached.jsonBuffer.length));
      return res.status(200).end(cached.jsonBuffer);
    }

    const data = await portfolioModel.getPublicPortfolioSnapshot();
    res.setHeader('Cache-Control', 'no-cache');
    return res.status(200).json({ success: true, data });
  });

  const getPublicClientHighlights = asyncHandler(async (req, res) => {
    const clientId = req.params.clientId ? assertUuid(req.params.clientId, 'clientId') : null;
    const rows = await portfolioModel.listPublicClientHighlights({ clientId });
    return res.status(200).json({ success: true, count: rows.length, data: rows });
  });

  const getPublicDashboard = asyncHandler(async (_req, res) => {
    const data = await portfolioModel.getPublicDashboardAnalytics();
    res.setHeader('Cache-Control', 'no-cache');
    return res.status(200).json({ success: true, data });
  });

  // ---- ADMIN DASHBOARD SNAPSHOT ----

  const getAdminDashboard = asyncHandler(async (_req, res) => {
    const data = await portfolioModel.getAdminDashboardSnapshot();
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({ success: true, data });
  });

  // ---- CONTACT DETAILS (Container 07 Singleton) ----

  const saveContactDetails = asyncHandler(async (req, res) => {
    const b = req.body ?? {};
    const record = await portfolioModel.upsertContactDetails(
      {
        contactName: requireNonEmptyString(b.contactName ?? 'Hardik Sharda', 'contactName', 120),
        phone: typeof b.phone === 'string' ? b.phone.trim() : '',
        email: typeof b.email === 'string' ? b.email.trim() : '',
        whatsappUrl: optionalString(b.whatsappUrl, 2000) ?? null,
      },
      req.admin?.id ?? null,
    );
    return res.status(200).json({ success: true, data: record });
  });

  // ---- CLIENTS & PRIVATE PROFILES/TIMELINES ----

  const createClient = asyncHandler(async (req, res) => {
    const b = req.body ?? {};
    const name = requireNonEmptyString(b.name, 'name', 160);
    const created = await portfolioModel.createClientWithProfile({
      name,
      slug: normalizeSlug(b.slug, name),
      logoUrl: optionalString(b.logoUrl, 2000) ?? null,
      logoMediaId: assertOptionalUuid(b.logoMediaId, 'logoMediaId') ?? null,
      industry: optionalString(b.industry, 160) ?? null,
      startDate: optionalString(b.startDate, 32) ?? null,
      description: optionalString(b.description) ?? null,
      isOpen: optionalBool(b.isOpen, true),
      displayOrder: optionalInt(b.displayOrder, 0),
      isActive: optionalBool(b.isActive, true),
      onboardingDate: optionalString(b.onboardingDate, 32) ?? null,
      socialStats: b.socialStats && typeof b.socialStats === 'object' ? b.socialStats : {},
    });
    return res.status(201).json({ success: true, data: created });
  });

  const updateClient = asyncHandler(async (req, res) => {
    const id = assertUuid(req.params.id);
    const b = req.body ?? {};
    const updated = await portfolioModel.updateClient(id, {
      name: b.name !== undefined ? requireNonEmptyString(b.name, 'name', 160) : undefined,
      slug: b.slug !== undefined ? normalizeSlug(b.slug) : undefined,
      logoUrl: optionalString(b.logoUrl, 2000),
      logoMediaId: assertOptionalUuid(b.logoMediaId, 'logoMediaId'),
      industry: optionalString(b.industry, 160),
      startDate: optionalString(b.startDate, 32),
      description: optionalString(b.description),
      isOpen: optionalBool(b.isOpen),
      displayOrder: optionalInt(b.displayOrder),
      isActive: optionalBool(b.isActive),
    });
    if (!updated) throw new ApiError(404, 'Client not found.', 'NOT_FOUND');
    return res.status(200).json({ success: true, data: updated });
  });

  const deleteClient = asyncHandler(async (req, res) => {
    const id = assertUuid(req.params.id);
    const deleted = await portfolioModel.deleteClient(id);
    if (!deleted) throw new ApiError(404, 'Client not found.', 'NOT_FOUND');
    return res.status(200).json({ success: true, data: { deletedId: deleted.id } });
  });

  const getClientPrivateData = asyncHandler(async (req, res) => {
    const clientId = assertUuid(req.params.clientId, 'clientId');
    const data = await portfolioModel.getClientPrivateData(clientId);
    return res.status(200).json({ success: true, data });
  });

  const saveClientPrivateData = asyncHandler(async (req, res) => {
    const clientId = assertUuid(req.params.clientId, 'clientId');
    const b = req.body ?? {};
    const profile = b.profile
      ? {
          onboardingDate: optionalString(b.profile.onboardingDate, 32) ?? null,
          firstProjectVideoUrl: optionalString(b.profile.firstProjectVideoUrl, 2000) ?? null,
          firstProjectVideoMediaId:
            assertOptionalUuid(b.profile.firstProjectVideoMediaId, 'firstProjectVideoMediaId') ?? null,
          videoThumbnailUrl: optionalString(b.profile.videoThumbnailUrl, 2000) ?? null,
          videoThumbnailMediaId:
            assertOptionalUuid(b.profile.videoThumbnailMediaId, 'videoThumbnailMediaId') ?? null,
          socialStats:
            b.profile.socialStats && typeof b.profile.socialStats === 'object'
              ? b.profile.socialStats
              : {},
        }
      : null;

    if (profile?.videoThumbnailMediaId) {
      await validateThumb(profile.videoThumbnailMediaId);
    }

    const timelines = Array.isArray(b.timelines)
      ? b.timelines.map((t, index) => ({
          projectId: assertOptionalUuid(t.projectId, 'projectId') ?? null,
          milestoneDate: optionalString(t.milestoneDate, 32) ?? null,
          title: requireNonEmptyString(t.title, `timelines[${index}].title`, 240),
          description: optionalString(t.description) ?? null,
          displayOrder: optionalInt(t.displayOrder, index),
        }))
      : null;

    const saved = await portfolioModel.saveClientPrivateProfileAndTimelines(clientId, {
      profile,
      timelines,
    });
    return res.status(200).json({ success: true, data: saved });
  });

  const saveClientCorridorShowcase = asyncHandler(async (req, res) => {
    const clientId = assertUuid(req.params.clientId, 'clientId');
    const b = req.body ?? {};
    const featuredProjectId = assertOptionalUuid(b.featuredProjectId, 'featuredProjectId');
    const publishSocialStats = optionalBool(b.publishSocialStats);
    let publicSocialStats;
    if (b.publicSocialStats !== undefined) {
      if (b.publicSocialStats === null || typeof b.publicSocialStats !== 'object' || Array.isArray(b.publicSocialStats)) {
        throw new ApiError(400, 'publicSocialStats must be a key-value object.', 'VALIDATION_ERROR');
      }
      publicSocialStats = b.publicSocialStats;
    }

    const saved = await portfolioModel.saveClientCorridorShowcase(
      clientId,
      { featuredProjectId, publicSocialStats, publishSocialStats },
      req.admin?.id ?? null,
    );
    return res.status(200).json({ success: true, data: saved });
  });

  // ---- CLIENT PROJECTS ----

  const createClientProject = asyncHandler(async (req, res) => {
    const b = req.body ?? {};
    const thumbnailMediaId = assertOptionalUuid(b.thumbnailMediaId, 'thumbnailMediaId') ?? null;
    await validateThumb(thumbnailMediaId);
    const record = await portfolioModel.createClientProject({
      clientId: assertUuid(b.clientId, 'clientId'),
      projectName: requireNonEmptyString(b.projectName, 'projectName', 200),
      projectDescription: optionalString(b.projectDescription) ?? null,
      firstVideoUrl: optionalString(b.firstVideoUrl, 2000) ?? null,
      videoMediaId: assertOptionalUuid(b.videoMediaId, 'videoMediaId') ?? null,
      thumbnailUrl: optionalString(b.thumbnailUrl, 2000) ?? null,
      thumbnailMediaId,
      platform: optionalString(b.platform, 80) ?? null,
      publishedAt: optionalString(b.publishedAt, 32) ?? null,
      displayOrder: optionalInt(b.displayOrder, 0),
      isPublished: optionalBool(b.isPublished, false),
    });
    return res.status(201).json({ success: true, data: record });
  });

  const updateClientProject = asyncHandler(async (req, res) => {
    const id = assertUuid(req.params.id);
    const b = req.body ?? {};
    const thumbnailMediaId = assertOptionalUuid(b.thumbnailMediaId, 'thumbnailMediaId');
    await validateThumb(thumbnailMediaId);
    const updated = await portfolioModel.updateClientProject(id, {
      clientId: b.clientId !== undefined ? assertUuid(b.clientId, 'clientId') : undefined,
      projectName: b.projectName !== undefined ? requireNonEmptyString(b.projectName, 'projectName', 200) : undefined,
      projectDescription: optionalString(b.projectDescription),
      firstVideoUrl: optionalString(b.firstVideoUrl, 2000),
      videoMediaId: assertOptionalUuid(b.videoMediaId, 'videoMediaId'),
      thumbnailUrl: optionalString(b.thumbnailUrl, 2000),
      thumbnailMediaId,
      platform: optionalString(b.platform, 80),
      publishedAt: optionalString(b.publishedAt, 32),
      displayOrder: optionalInt(b.displayOrder),
      isPublished: optionalBool(b.isPublished),
    });
    if (!updated) throw new ApiError(404, 'Client project not found.', 'NOT_FOUND');
    return res.status(200).json({ success: true, data: updated });
  });

  const deleteClientProject = asyncHandler(async (req, res) => {
    const id = assertUuid(req.params.id);
    const deleted = await portfolioModel.deleteClientProject(id);
    if (!deleted) throw new ApiError(404, 'Client project not found.', 'NOT_FOUND');
    return res.status(200).json({ success: true, data: { deletedId: deleted.id } });
  });

  // ---- CURATED PUBLIC CLIENT HIGHLIGHTS (Container 05) ----

  const createClientPublicHighlight = asyncHandler(async (req, res) => {
    const b = req.body ?? {};
    const highlightType = b.highlightType ?? 'milestone';
    if (!HIGHLIGHT_TYPES.has(highlightType)) {
      throw new ApiError(400, 'Invalid highlightType.', 'VALIDATION_ERROR');
    }
    const thumbnailMediaId = assertOptionalUuid(b.thumbnailMediaId, 'thumbnailMediaId') ?? null;
    await validateThumb(thumbnailMediaId);
    const record = await portfolioModel.createClientPublicHighlight(
      {
        clientId: assertUuid(b.clientId, 'clientId'),
        clientProjectId: assertOptionalUuid(b.clientProjectId, 'clientProjectId') ?? null,
        title: requireNonEmptyString(b.title, 'title', 200),
        description: optionalString(b.description) ?? null,
        highlightType,
        displayDate: optionalString(b.displayDate, 32) ?? null,
        mediaAssetId: assertOptionalUuid(b.mediaAssetId, 'mediaAssetId') ?? null,
        thumbnailMediaId,
        displayOrder: optionalInt(b.displayOrder, 0),
        isPublic: optionalBool(b.isPublic, false),
        isPublished: optionalBool(b.isPublished, false),
      },
      req.admin?.id ?? null,
    );
    return res.status(201).json({ success: true, data: record });
  });

  const updateClientPublicHighlight = asyncHandler(async (req, res) => {
    const id = assertUuid(req.params.id);
    const b = req.body ?? {};
    if (b.highlightType !== undefined && !HIGHLIGHT_TYPES.has(b.highlightType)) {
      throw new ApiError(400, 'Invalid highlightType.', 'VALIDATION_ERROR');
    }
    const thumbnailMediaId = assertOptionalUuid(b.thumbnailMediaId, 'thumbnailMediaId');
    await validateThumb(thumbnailMediaId);
    const updated = await portfolioModel.updateClientPublicHighlight(id, {
      clientProjectId: assertOptionalUuid(b.clientProjectId, 'clientProjectId'),
      title: b.title !== undefined ? requireNonEmptyString(b.title, 'title', 200) : undefined,
      description: optionalString(b.description),
      highlightType: b.highlightType,
      displayDate: optionalString(b.displayDate, 32),
      mediaAssetId: assertOptionalUuid(b.mediaAssetId, 'mediaAssetId'),
      thumbnailMediaId,
      displayOrder: optionalInt(b.displayOrder),
      isPublic: optionalBool(b.isPublic),
      isPublished: optionalBool(b.isPublished),
    });
    if (!updated) throw new ApiError(404, 'Client highlight not found.', 'NOT_FOUND');
    return res.status(200).json({ success: true, data: updated });
  });

  const deleteClientPublicHighlight = asyncHandler(async (req, res) => {
    const id = assertUuid(req.params.id);
    const deleted = await portfolioModel.deleteClientPublicHighlight(id);
    if (!deleted) throw new ApiError(404, 'Client highlight not found.', 'NOT_FOUND');
    return res.status(200).json({ success: true, data: { deletedId: deleted.id } });
  });

  // ---- STUDIO HUB: REELS, METRICS, ACHIEVEMENTS ----

  const createReel = asyncHandler(async (req, res) => {
    const b = req.body ?? {};
    const thumbnailMediaId = assertOptionalUuid(b.thumbnailMediaId, 'thumbnailMediaId') ?? null;
    await validateThumb(thumbnailMediaId);
    const record = await portfolioModel.createStudioReel({
      title: requireNonEmptyString(b.title, 'title', 200),
      description: optionalString(b.description) ?? null,
      projectReference: optionalString(b.projectReference, 200) ?? null,
      projectId: assertOptionalUuid(b.projectId, 'projectId') ?? null,
      thumbnailUrl: optionalString(b.thumbnailUrl, 2000) ?? null,
      thumbnailMediaId,
      videoUrl: optionalString(b.videoUrl, 2000) ?? null,
      videoMediaId: assertOptionalUuid(b.videoMediaId, 'videoMediaId') ?? null,
      displayOrder: optionalInt(b.displayOrder, 0),
      isActive: optionalBool(b.isActive, true),
    });
    return res.status(201).json({ success: true, data: record });
  });

  const updateReel = asyncHandler(async (req, res) => {
    const id = assertUuid(req.params.id);
    const b = req.body ?? {};
    const thumbnailMediaId = assertOptionalUuid(b.thumbnailMediaId, 'thumbnailMediaId');
    await validateThumb(thumbnailMediaId);
    const updated = await portfolioModel.updateStudioReel(id, {
      title: b.title !== undefined ? requireNonEmptyString(b.title, 'title', 200) : undefined,
      description: optionalString(b.description),
      projectReference: optionalString(b.projectReference, 200),
      projectId: assertOptionalUuid(b.projectId, 'projectId'),
      thumbnailUrl: optionalString(b.thumbnailUrl, 2000),
      thumbnailMediaId,
      videoUrl: optionalString(b.videoUrl, 2000),
      videoMediaId: assertOptionalUuid(b.videoMediaId, 'videoMediaId'),
      displayOrder: optionalInt(b.displayOrder),
      isActive: optionalBool(b.isActive),
    });
    if (!updated) throw new ApiError(404, 'Growth reel not found.', 'NOT_FOUND');
    return res.status(200).json({ success: true, data: updated });
  });

  const deleteReel = asyncHandler(async (req, res) => {
    const id = assertUuid(req.params.id);
    const deleted = await portfolioModel.deleteStudioReel(id);
    if (!deleted) throw new ApiError(404, 'Growth reel not found.', 'NOT_FOUND');
    return res.status(200).json({ success: true, data: { deletedId: deleted.id } });
  });

  const createMetric = asyncHandler(async (req, res) => {
    const b = req.body ?? {};
    const record = await portfolioModel.createStudioMetric({
      metricKey: optionalKpiKey(b.metricKey) ?? null,
      label: requireNonEmptyString(b.label, 'label', 160),
      value: assertNonNegativeMetricValueString(b.value, 'value'),
      unit: optionalString(b.unit, 40) ?? null,
      period: optionalString(b.period, 80) ?? null,
      description: optionalString(b.description) ?? null,
      displayOrder: optionalInt(b.displayOrder, 0),
      isPublic: optionalBool(b.isPublic, false),
    });
    return res.status(201).json({ success: true, data: record });
  });

  const updateMetric = asyncHandler(async (req, res) => {
    const id = assertUuid(req.params.id);
    const b = req.body ?? {};
    const updated = await portfolioModel.updateStudioMetric(id, {
      metricKey: optionalKpiKey(b.metricKey),
      label: b.label !== undefined ? requireNonEmptyString(b.label, 'label', 160) : undefined,
      value: b.value !== undefined ? assertNonNegativeMetricValueString(b.value, 'value') : undefined,
      unit: optionalString(b.unit, 40),
      period: optionalString(b.period, 80),
      description: optionalString(b.description),
      displayOrder: optionalInt(b.displayOrder),
      isPublic: optionalBool(b.isPublic),
    });
    if (!updated) throw new ApiError(404, 'Studio metric not found.', 'NOT_FOUND');
    return res.status(200).json({ success: true, data: updated });
  });

  const deleteMetric = asyncHandler(async (req, res) => {
    const id = assertUuid(req.params.id);
    const deleted = await portfolioModel.deleteStudioMetric(id);
    if (!deleted) throw new ApiError(404, 'Studio metric not found.', 'NOT_FOUND');
    return res.status(200).json({ success: true, data: { deletedId: deleted.id } });
  });

  // ---- MONTHLY REACH & VIEWS HISTORY (studio_metric_history) ----

  const createMetricHistory = asyncHandler(async (req, res) => {
    const b = req.body ?? {};
    const periodStart = assertValidIsoDate(b.periodStart, 'periodStart');
    const periodEnd = assertValidIsoDate(b.periodEnd, 'periodEnd');
    if (periodEnd < periodStart) {
      throw new ApiError(400, 'periodEnd must be on or after periodStart.', 'VALIDATION_ERROR');
    }
    const record = await portfolioModel.createMetricHistory({
      metricType: requireAnalyticsMetricType(b.metricType, 'metricType'),
      periodStart,
      periodEnd,
      value: requireNonNegativeNumber(b.value, 'value'),
      unit: optionalString(b.unit, 40) ?? null,
      source: optionalString(b.source, 200) ?? null,
      verificationNotes: optionalString(b.verificationNotes, 2000) ?? null,
      isPublic: optionalBool(b.isPublic, false),
    });
    return res.status(201).json({ success: true, data: record });
  });

  const updateMetricHistory = asyncHandler(async (req, res) => {
    const id = assertUuid(req.params.id);
    const b = req.body ?? {};
    const periodStart = b.periodStart !== undefined ? assertValidIsoDate(b.periodStart, 'periodStart') : undefined;
    const periodEnd = b.periodEnd !== undefined ? assertValidIsoDate(b.periodEnd, 'periodEnd') : undefined;
    if (periodStart && periodEnd && periodEnd < periodStart) {
      throw new ApiError(400, 'periodEnd must be on or after periodStart.', 'VALIDATION_ERROR');
    }
    const updated = await portfolioModel.updateMetricHistory(id, {
      metricType: b.metricType !== undefined ? requireAnalyticsMetricType(b.metricType, 'metricType') : undefined,
      periodStart,
      periodEnd,
      value: b.value !== undefined ? requireNonNegativeNumber(b.value, 'value') : undefined,
      unit: optionalString(b.unit, 40),
      source: optionalString(b.source, 200),
      verificationNotes: optionalString(b.verificationNotes, 2000),
      isPublic: optionalBool(b.isPublic),
    });
    if (!updated) throw new ApiError(404, 'Monthly metric history record not found.', 'NOT_FOUND');
    return res.status(200).json({ success: true, data: updated });
  });

  const deleteMetricHistory = asyncHandler(async (req, res) => {
    const id = assertUuid(req.params.id);
    const deleted = await portfolioModel.deleteMetricHistory(id);
    if (!deleted) throw new ApiError(404, 'Monthly metric history record not found.', 'NOT_FOUND');
    return res.status(200).json({ success: true, data: { deletedId: deleted.id } });
  });

  // ---- PLATFORM PERFORMANCE ANALYTICS (studio_platform_metrics) ----

  const createPlatformMetric = asyncHandler(async (req, res) => {
    const b = req.body ?? {};
    const periodStart = optionalIsoDate(b.periodStart, 'periodStart') ?? null;
    const periodEnd = optionalIsoDate(b.periodEnd, 'periodEnd') ?? null;
    if ((periodStart && !periodEnd) || (!periodStart && periodEnd)) {
      throw new ApiError(
        400,
        'Both periodStart and periodEnd must be provided together (or both omitted).',
        'VALIDATION_ERROR',
      );
    }
    if (periodStart && periodEnd && periodEnd < periodStart) {
      throw new ApiError(400, 'periodEnd must be on or after periodStart.', 'VALIDATION_ERROR');
    }
    const record = await portfolioModel.createPlatformMetric({
      platform: requireNonEmptyString(b.platform, 'platform', 80),
      metricType: requireAnalyticsMetricType(b.metricType, 'metricType'),
      value: requireNonNegativeNumber(b.value, 'value'),
      unit: optionalString(b.unit, 40) ?? null,
      periodStart,
      periodEnd,
      source: optionalString(b.source, 200) ?? null,
      verificationNotes: optionalString(b.verificationNotes, 2000) ?? null,
      displayOrder: optionalInt(b.displayOrder, 0),
      isPublic: optionalBool(b.isPublic, false),
    });
    return res.status(201).json({ success: true, data: record });
  });

  const updatePlatformMetric = asyncHandler(async (req, res) => {
    const id = assertUuid(req.params.id);
    const b = req.body ?? {};
    const periodStart = optionalIsoDate(b.periodStart, 'periodStart');
    const periodEnd = optionalIsoDate(b.periodEnd, 'periodEnd');
    if (periodStart !== undefined || periodEnd !== undefined) {
      const hasStart = Boolean(periodStart);
      const hasEnd = Boolean(periodEnd);
      if (hasStart !== hasEnd) {
        throw new ApiError(
          400,
          'Both periodStart and periodEnd must be provided together (or both cleared).',
          'VALIDATION_ERROR',
        );
      }
      if (periodStart && periodEnd && periodEnd < periodStart) {
        throw new ApiError(400, 'periodEnd must be on or after periodStart.', 'VALIDATION_ERROR');
      }
    }
    const updated = await portfolioModel.updatePlatformMetric(id, {
      platform: b.platform !== undefined ? requireNonEmptyString(b.platform, 'platform', 80) : undefined,
      metricType: b.metricType !== undefined ? requireAnalyticsMetricType(b.metricType, 'metricType') : undefined,
      value: b.value !== undefined ? requireNonNegativeNumber(b.value, 'value') : undefined,
      unit: optionalString(b.unit, 40),
      periodStart,
      periodEnd,
      source: optionalString(b.source, 200),
      verificationNotes: optionalString(b.verificationNotes, 2000),
      displayOrder: optionalInt(b.displayOrder),
      isPublic: optionalBool(b.isPublic),
    });
    if (!updated) throw new ApiError(404, 'Platform metric record not found.', 'NOT_FOUND');
    return res.status(200).json({ success: true, data: updated });
  });

  const deletePlatformMetric = asyncHandler(async (req, res) => {
    const id = assertUuid(req.params.id);
    const deleted = await portfolioModel.deletePlatformMetric(id);
    if (!deleted) throw new ApiError(404, 'Platform metric record not found.', 'NOT_FOUND');
    return res.status(200).json({ success: true, data: { deletedId: deleted.id } });
  });

  const createAchievement = asyncHandler(async (req, res) => {
    const b = req.body ?? {};
    const thumbnailMediaId = assertOptionalUuid(b.thumbnailMediaId, 'thumbnailMediaId') ?? null;
    await validateThumb(thumbnailMediaId);
    const record = await portfolioModel.createAchievementVideo({
      clientId: assertOptionalUuid(b.clientId, 'clientId') ?? null,
      projectId: assertOptionalUuid(b.projectId, 'projectId') ?? null,
      campaignName: optionalString(b.campaignName, 200) ?? null,
      title: requireNonEmptyString(b.title, 'title', 200),
      thumbnailUrl: optionalString(b.thumbnailUrl, 2000) ?? null,
      thumbnailMediaId,
      videoUrl: optionalString(b.videoUrl, 2000) ?? null,
      videoMediaId: assertOptionalUuid(b.videoMediaId, 'videoMediaId') ?? null,
      platform: optionalString(b.platform, 80) ?? null,
      totalViews: optionalNonNegativeInt(b.totalViews, 0) ?? 0,
      reach: optionalNonNegativeInt(b.reach, null),
      displayOrder: optionalInt(b.displayOrder, 0),
      isPublished: optionalBool(b.isPublished, false),
    });
    return res.status(201).json({ success: true, data: record });
  });

  const updateAchievement = asyncHandler(async (req, res) => {
    const id = assertUuid(req.params.id);
    const b = req.body ?? {};
    const thumbnailMediaId = assertOptionalUuid(b.thumbnailMediaId, 'thumbnailMediaId');
    await validateThumb(thumbnailMediaId);
    const updated = await portfolioModel.updateAchievementVideo(id, {
      clientId: assertOptionalUuid(b.clientId, 'clientId'),
      projectId: assertOptionalUuid(b.projectId, 'projectId'),
      campaignName: optionalString(b.campaignName, 200),
      title: b.title !== undefined ? requireNonEmptyString(b.title, 'title', 200) : undefined,
      thumbnailUrl: optionalString(b.thumbnailUrl, 2000),
      thumbnailMediaId,
      videoUrl: optionalString(b.videoUrl, 2000),
      videoMediaId: assertOptionalUuid(b.videoMediaId, 'videoMediaId'),
      platform: optionalString(b.platform, 80),
      totalViews: optionalNonNegativeInt(b.totalViews),
      reach: optionalNonNegativeInt(b.reach),
      displayOrder: optionalInt(b.displayOrder),
      isPublished: optionalBool(b.isPublished),
    });
    if (!updated) throw new ApiError(404, 'Achievement video not found.', 'NOT_FOUND');
    return res.status(200).json({ success: true, data: updated });
  });

  const deleteAchievement = asyncHandler(async (req, res) => {
    const id = assertUuid(req.params.id);
    const deleted = await portfolioModel.deleteAchievementVideo(id);
    if (!deleted) throw new ApiError(404, 'Achievement video not found.', 'NOT_FOUND');
    return res.status(200).json({ success: true, data: { deletedId: deleted.id } });
  });

  // ---- SOCIAL LINKS ----

  const createSocialLink = asyncHandler(async (req, res) => {
    const b = req.body ?? {};
    const platform = requireNonEmptyString(b.platform, 'platform', 60).toLowerCase();
    const record = await portfolioModel.createSocialLink({
      platform,
      label: requireNonEmptyString(b.label, 'label', 120),
      url: optionalString(b.url, 2000) ?? null,
      icon: optionalString(b.icon, 80) ?? null,
      displayOrder: optionalInt(b.displayOrder, 0),
      isActive: optionalBool(b.isActive, true),
    });
    return res.status(201).json({ success: true, data: record });
  });

  const updateSocialLink = asyncHandler(async (req, res) => {
    const id = assertUuid(req.params.id);
    const b = req.body ?? {};
    const updated = await portfolioModel.updateSocialLink(id, {
      platform:
        b.platform !== undefined
          ? requireNonEmptyString(b.platform, 'platform', 60).toLowerCase()
          : undefined,
      label: b.label !== undefined ? requireNonEmptyString(b.label, 'label', 120) : undefined,
      url: optionalString(b.url, 2000),
      icon: optionalString(b.icon, 80),
      displayOrder: optionalInt(b.displayOrder),
      isActive: optionalBool(b.isActive),
    });
    if (!updated) throw new ApiError(404, 'Social link not found.', 'NOT_FOUND');
    return res.status(200).json({ success: true, data: updated });
  });

  const deleteSocialLink = asyncHandler(async (req, res) => {
    const id = assertUuid(req.params.id);
    const deleted = await portfolioModel.deleteSocialLink(id);
    if (!deleted) throw new ApiError(404, 'Social link not found.', 'NOT_FOUND');
    return res.status(200).json({ success: true, data: { deletedId: deleted.id } });
  });

  const wrapWrite = (handler) => (req, res, next) => {
    const origJson = res.json.bind(res);
    res.json = (body) => {
      invalidateIfLive();
      return origJson(body);
    };
    return handler(req, res, next);
  };

  return {
    getPublicPortfolio,
    getPublicClientHighlights,
    getPublicDashboard,
    getAdminDashboard,
    saveContactDetails: wrapWrite(saveContactDetails),
    createClient: wrapWrite(createClient),
    updateClient: wrapWrite(updateClient),
    deleteClient: wrapWrite(deleteClient),
    getClientPrivateData,
    saveClientPrivateData: wrapWrite(saveClientPrivateData),
    saveClientCorridorShowcase: wrapWrite(saveClientCorridorShowcase),
    createClientProject: wrapWrite(createClientProject),
    updateClientProject: wrapWrite(updateClientProject),
    deleteClientProject: wrapWrite(deleteClientProject),
    createClientPublicHighlight: wrapWrite(createClientPublicHighlight),
    updateClientPublicHighlight: wrapWrite(updateClientPublicHighlight),
    deleteClientPublicHighlight: wrapWrite(deleteClientPublicHighlight),
    createReel: wrapWrite(createReel),
    updateReel: wrapWrite(updateReel),
    deleteReel: wrapWrite(deleteReel),
    createMetric: wrapWrite(createMetric),
    updateMetric: wrapWrite(updateMetric),
    deleteMetric: wrapWrite(deleteMetric),
    createMetricHistory: wrapWrite(createMetricHistory),
    updateMetricHistory: wrapWrite(updateMetricHistory),
    deleteMetricHistory: wrapWrite(deleteMetricHistory),
    createPlatformMetric: wrapWrite(createPlatformMetric),
    updatePlatformMetric: wrapWrite(updatePlatformMetric),
    deletePlatformMetric: wrapWrite(deletePlatformMetric),
    createAchievement: wrapWrite(createAchievement),
    updateAchievement: wrapWrite(updateAchievement),
    deleteAchievement: wrapWrite(deleteAchievement),
    createSocialLink: wrapWrite(createSocialLink),
    updateSocialLink: wrapWrite(updateSocialLink),
    deleteSocialLink: wrapWrite(deleteSocialLink),
  };
}
