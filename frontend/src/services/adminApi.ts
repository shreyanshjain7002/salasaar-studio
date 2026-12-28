import { API_BASE_URL, API_ORIGIN } from '@/config/api';
import type { R2MediaAssetRecord } from '@/services/mediaApi';

export function resolveAdminMediaUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/api/')) return `${API_ORIGIN}${trimmed}`;
  return trimmed;
}

export interface AdminBackgroundAsset {
  id: string;
  title: string | null;
  originalFilename: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  width: number | null;
  height: number | null;
  bucketName: string | null;
  objectKey: string | null;
  publicUrl: string | null;
  previewUrl: string | null;
  visibility: 'public' | 'private';
  status: 'draft' | 'published';
  createdAt: string;
  updatedAt: string;
}

export interface AdminAppearanceLimits {
  maxBytes: number;
  minWidth: number;
  minHeight: number;
  maxWidth: number;
  maxHeight: number;
  allowedMimeTypes: string[];
}

export interface AdminAppearanceState {
  activeBackground: AdminBackgroundAsset | null;
  draftBackground: AdminBackgroundAsset | null;
  backgroundFit: 'cover' | 'contain';
  portfolioHeadingColor: string;
  defaultHeadingColor: string;
  pendingCleanupCount: number;
  updatedAt: string | null;
  limits?: AdminAppearanceLimits;
}

export interface AuthenticatedAdmin {
  id: string;
  email: string;
  fullName: string;
  role: string;
  lastLoginAt?: string | null;
}

export interface AdminSessionInfo {
  id: string;
  expiresAt: string | null;
}

export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data?: T;
  code?: string;
  message: string;
  sessionExpired?: boolean;
  schemaPending?: boolean;
  locked?: boolean;
  rateLimited?: boolean;
  offline?: boolean;
  timedOut?: boolean;
  aborted?: boolean;
}

export interface NeonContactDetails {
  id: number;
  contact_name: string;
  phone: string;
  email: string;
  whatsapp_url: string | null;
  updated_at?: string;
}

export interface NeonClient {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  logo_media_id: string | null;
  industry: string | null;
  start_date: string | null;
  description: string | null;
  is_open: boolean;
  display_order: number;
  is_active: boolean;
}

export interface NeonClientProfile {
  id: string;
  client_id: string;
  onboarding_date: string | null;
  first_project_video_url: string | null;
  first_project_video_media_id: string | null;
  video_thumbnail_url: string | null;
  video_thumbnail_media_id: string | null;
  social_stats: Record<string, string | number>;
}

export interface NeonProjectTimeline {
  id: string;
  client_id: string;
  project_id: string | null;
  milestone_date: string | null;
  title: string;
  description: string | null;
  display_order: number;
}

export interface NeonClientProject {
  id: string;
  client_id: string;
  project_name: string;
  project_description: string | null;
  first_video_url: string | null;
  video_media_id: string | null;
  thumbnail_url: string | null;
  thumbnail_media_id: string | null;
  platform: string | null;
  published_at: string | null;
  display_order: number;
  is_published: boolean;
}

export interface NeonClientPublicHighlight {
  id: string;
  client_id: string;
  client_project_id: string | null;
  title: string;
  description: string | null;
  highlight_type: 'milestone' | 'campaign' | 'reel' | 'case_study' | 'launch' | 'award' | 'other';
  display_date: string | null;
  media_asset_id: string | null;
  thumbnail_media_id: string | null;
  display_order: number;
  is_public: boolean;
  is_published: boolean;
}

export interface NeonStudioReel {
  id: string;
  title: string;
  description: string | null;
  project_reference: string | null;
  project_id: string | null;
  thumbnail_url: string | null;
  thumbnail_media_id: string | null;
  video_url: string | null;
  video_media_id: string | null;
  display_order: number;
  is_active: boolean;
}

export type StudioKpiKey =
  | 'total_projects_completed'
  | 'total_clients'
  | 'content_pieces_produced'
  | 'combined_social_media_reach'
  | 'total_views_generated'
  | 'social_media_platforms_covered';

export interface NeonStudioMetric {
  id: string;
  metric_key: StudioKpiKey | null;
  label: string;
  value: string;
  unit: string | null;
  period: string | null;
  description: string | null;
  display_order: number;
  is_public: boolean;
  updated_at?: string;
}

export interface NeonStudioMetricHistory {
  id: string;
  metric_type: 'reach' | 'views';
  period_start: string;
  period_end: string;
  value: number;
  unit: string | null;
  source: string | null;
  verification_notes: string | null;
  is_public: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface NeonStudioPlatformMetric {
  id: string;
  platform: string;
  metric_type: 'views' | 'reach';
  value: number;
  unit: string | null;
  period_start: string | null;
  period_end: string | null;
  source: string | null;
  verification_notes: string | null;
  display_order: number;
  is_public: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface NeonAchievementVideo {
  id: string;
  client_id: string | null;
  project_id: string | null;
  campaign_name: string | null;
  title: string;
  thumbnail_url: string | null;
  thumbnail_media_id: string | null;
  video_url: string | null;
  video_media_id: string | null;
  platform: string | null;
  total_views: number;
  reach: number | null;
  display_order: number;
  is_published: boolean;
}

export interface NeonSocialLink {
  id: string;
  platform: string;
  label: string;
  url: string | null;
  icon: string | null;
  display_order: number;
  is_active: boolean;
}

export interface AdminDashboardSnapshot {
  contactDetails: NeonContactDetails | null;
  siteSettings: { key: string; value: string | null; is_public: boolean }[];
  clients: NeonClient[];
  clientProfiles: NeonClientProfile[];
  clientProjects: NeonClientProject[];
  projectTimelines: NeonProjectTimeline[];
  clientPublicHighlights: NeonClientPublicHighlight[];
  reels: NeonStudioReel[];
  metrics: NeonStudioMetric[];
  metricHistory: NeonStudioMetricHistory[];
  platformMetrics: NeonStudioPlatformMetric[];
  achievements: NeonAchievementVideo[];
  socialLinks: NeonSocialLink[];
  mediaAssets: R2MediaAssetRecord[];
}

const DEFAULT_REQUEST_TIMEOUT_MS = 15_000;
const DASHBOARD_REQUEST_TIMEOUT_MS = 30_000;

async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    timeoutMs?: number;
    signal?: AbortSignal;
  } = {},
): Promise<ApiResult<T>> {
  const controller = new AbortController();
  let timedOut = false;
  const timeoutMs = options.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
  const timeoutId = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (options.signal) {
    if (options.signal.aborted) {
      window.clearTimeout(timeoutId);
      return {
        ok: false,
        status: 0,
        aborted: true,
        message: 'Request cancelled.',
      };
    }
    options.signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      method: options.method ?? 'GET',
      credentials: 'include',
      cache: 'no-store',
      signal: controller.signal,
      headers: options.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });

    let json: {
      success?: boolean;
      data?: T;
      message?: string;
      error?: { code?: string; message?: string };
    } = {};

    try {
      json = (await res.json()) as typeof json;
    } catch {
      // Non-JSON response body
    }

    if (res.ok && json.success) {
      return {
        ok: true,
        status: res.status,
        data: json.data,
        message: json.message || 'Success',
      };
    }

    const code = json.error?.code;
    const message = json.error?.message || `Request failed with HTTP ${res.status}.`;

    return {
      ok: false,
      status: res.status,
      code,
      message,
      sessionExpired: res.status === 401,
      locked: res.status === 423 || code === 'ACCOUNT_LOCKED',
      rateLimited: res.status === 429 || code === 'TOO_MANY_LOGIN_ATTEMPTS',
      schemaPending:
        res.status === 503 &&
        (code === 'SCHEMA_NOT_MIGRATED' || code === 'ADMIN_AUTH_UNAVAILABLE'),
    };
  } catch {
    if (timedOut) {
      return {
        ok: false,
        status: 0,
        timedOut: true,
        message: 'Request timed out while waiting for the SALASAR Studio backend. Please retry.',
      };
    }
    if (options.signal?.aborted) {
      return {
        ok: false,
        status: 0,
        aborted: true,
        message: 'Request cancelled.',
      };
    }
    return {
      ok: false,
      status: 0,
      offline: true,
      message: 'Could not reach the SALASAR Studio backend API server.',
    };
  } finally {
    window.clearTimeout(timeoutId);
    options.signal?.removeEventListener('abort', onExternalAbort);
  }
}

// ============================================================================
// AUTHENTICATION ENDPOINTS
// ============================================================================

export function getAdminSession() {
  return apiRequest<{ admin: AuthenticatedAdmin; session: AdminSessionInfo }>('/auth/me');
}

export function loginAdmin(email: string, password: string) {
  return apiRequest<{ admin: AuthenticatedAdmin; session: AdminSessionInfo }>('/auth/login', {
    method: 'POST',
    body: { email, password },
  });
}

export function logoutAdmin() {
  return apiRequest<undefined>('/auth/logout', { method: 'POST' });
}

// ============================================================================
// ADMIN DASHBOARD & NEON CRUD ENDPOINTS
// ============================================================================

let inFlightDashboardRequest: Promise<ApiResult<AdminDashboardSnapshot>> | null = null;

export function fetchAdminDashboard(options?: { force?: boolean; signal?: AbortSignal }) {
  if (!options?.force && !options?.signal && inFlightDashboardRequest) {
    return inFlightDashboardRequest;
  }

  const req = apiRequest<AdminDashboardSnapshot>('/admin/dashboard', {
    timeoutMs: DASHBOARD_REQUEST_TIMEOUT_MS,
    signal: options?.signal,
  }).finally(() => {
    if (inFlightDashboardRequest === req) {
      inFlightDashboardRequest = null;
    }
  });

  if (!options?.signal) {
    inFlightDashboardRequest = req;
  }
  return req;
}

export function saveContactDetailsApi(payload: {
  contactName: string;
  phone: string;
  email: string;
  whatsappUrl: string | null;
}) {
  return apiRequest<NeonContactDetails>('/admin/contact-details', { method: 'PUT', body: payload });
}

export function createClientApi(payload: {
  name: string;
  slug?: string;
  industry?: string | null;
  startDate?: string | null;
  description?: string | null;
  logoUrl?: string | null;
  displayOrder?: number;
  isActive?: boolean;
  onboardingDate?: string | null;
}) {
  return apiRequest<{ client: NeonClient; profile: NeonClientProfile }>('/admin/clients', {
    method: 'POST',
    body: payload,
  });
}

export function updateClientApi(id: string, payload: Record<string, unknown>) {
  return apiRequest<NeonClient>(`/admin/clients/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: payload,
  });
}

export function deleteClientApi(id: string) {
  return apiRequest<{ deletedId: string }>(`/admin/clients/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function saveClientPrivateApi(
  clientId: string,
  payload: {
    profile?: Record<string, unknown> | null;
    timelines?: Array<{
      title: string;
      milestoneDate?: string | null;
      description?: string | null;
      displayOrder?: number;
    }> | null;
  },
) {
  return apiRequest<{ profile: NeonClientProfile | null; timelines: NeonProjectTimeline[] | null }>(
    `/admin/clients/${encodeURIComponent(clientId)}/private`,
    { method: 'PUT', body: payload },
  );
}

export function saveClientCorridorShowcaseApi(
  clientId: string,
  payload: {
    featuredProjectId?: string | null;
    publicSocialStats?: Record<string, string>;
    publishSocialStats?: boolean;
  },
) {
  return apiRequest<{
    clientId: string;
    featuredProjectId: string | null;
    publicSocialStats: { stats: Record<string, string>; updatedAt: string } | null;
  }>(`/admin/clients/${encodeURIComponent(clientId)}/corridor-showcase`, {
    method: 'PUT',
    body: payload,
  });
}

export function createClientProjectApi(payload: Record<string, unknown>) {
  return apiRequest<NeonClientProject>('/admin/client-projects', { method: 'POST', body: payload });
}

export function updateClientProjectApi(id: string, payload: Record<string, unknown>) {
  return apiRequest<NeonClientProject>(`/admin/client-projects/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: payload,
  });
}

export function deleteClientProjectApi(id: string) {
  return apiRequest<{ deletedId: string }>(`/admin/client-projects/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function createClientHighlightApi(payload: Record<string, unknown>) {
  return apiRequest<NeonClientPublicHighlight>('/admin/client-highlights', {
    method: 'POST',
    body: payload,
  });
}

export function updateClientHighlightApi(id: string, payload: Record<string, unknown>) {
  return apiRequest<NeonClientPublicHighlight>(
    `/admin/client-highlights/${encodeURIComponent(id)}`,
    { method: 'PATCH', body: payload },
  );
}

export function deleteClientHighlightApi(id: string) {
  return apiRequest<{ deletedId: string }>(`/admin/client-highlights/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function createReelApi(payload: Record<string, unknown>) {
  return apiRequest<NeonStudioReel>('/admin/reels', { method: 'POST', body: payload });
}

export function updateReelApi(id: string, payload: Record<string, unknown>) {
  return apiRequest<NeonStudioReel>(`/admin/reels/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: payload,
  });
}

export function deleteReelApi(id: string) {
  return apiRequest<{ deletedId: string }>(`/admin/reels/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function createMetricApi(payload: Record<string, unknown>) {
  return apiRequest<NeonStudioMetric>('/admin/metrics', { method: 'POST', body: payload });
}

export function updateMetricApi(id: string, payload: Record<string, unknown>) {
  return apiRequest<NeonStudioMetric>(`/admin/metrics/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: payload,
  });
}

export function deleteMetricApi(id: string) {
  return apiRequest<{ deletedId: string }>(`/admin/metrics/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function createMetricHistoryApi(payload: {
  metricType: 'reach' | 'views';
  periodStart: string;
  periodEnd: string;
  value: number;
  unit?: string | null;
  source?: string | null;
  verificationNotes?: string | null;
  isPublic?: boolean;
}) {
  return apiRequest<NeonStudioMetricHistory>('/admin/metric-history', {
    method: 'POST',
    body: payload,
  });
}

export function updateMetricHistoryApi(id: string, payload: Record<string, unknown>) {
  return apiRequest<NeonStudioMetricHistory>(`/admin/metric-history/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: payload,
  });
}

export function deleteMetricHistoryApi(id: string) {
  return apiRequest<{ deletedId: string }>(`/admin/metric-history/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function createPlatformMetricApi(payload: {
  platform: string;
  metricType: 'views' | 'reach';
  value: number;
  unit?: string | null;
  periodStart?: string | null;
  periodEnd?: string | null;
  source?: string | null;
  verificationNotes?: string | null;
  displayOrder?: number;
  isPublic?: boolean;
}) {
  return apiRequest<NeonStudioPlatformMetric>('/admin/platform-metrics', {
    method: 'POST',
    body: payload,
  });
}

export function updatePlatformMetricApi(id: string, payload: Record<string, unknown>) {
  return apiRequest<NeonStudioPlatformMetric>(`/admin/platform-metrics/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: payload,
  });
}

export function deletePlatformMetricApi(id: string) {
  return apiRequest<{ deletedId: string }>(`/admin/platform-metrics/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function createAchievementApi(payload: Record<string, unknown>) {
  return apiRequest<NeonAchievementVideo>('/admin/achievements', { method: 'POST', body: payload });
}

export function updateAchievementApi(id: string, payload: Record<string, unknown>) {
  return apiRequest<NeonAchievementVideo>(`/admin/achievements/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: payload,
  });
}

export function deleteAchievementApi(id: string) {
  return apiRequest<{ deletedId: string }>(`/admin/achievements/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function createSocialLinkApi(payload: {
  platform: string;
  label: string;
  url?: string | null;
  icon?: string | null;
  displayOrder?: number;
  isActive?: boolean;
}) {
  return apiRequest<NeonSocialLink>('/admin/social-links', { method: 'POST', body: payload });
}

export function updateSocialLinkApi(id: string, payload: Record<string, unknown>) {
  return apiRequest<NeonSocialLink>(`/admin/social-links/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: payload,
  });
}

export function deleteSocialLinkApi(id: string) {
  return apiRequest<{ deletedId: string }>(`/admin/social-links/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

// ============================================================================
// MAIN PAGE APPEARANCE ENDPOINTS (Background Manager + 3D PORTFOLIO Colour)
// ============================================================================

export function fetchAdminAppearanceApi() {
  return apiRequest<AdminAppearanceState>('/admin/appearance');
}

function uploadDraftBackgroundMultipart({
  file,
  title,
  onProgress,
  signal,
}: {
  file: File;
  title?: string;
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}): Promise<ApiResult<AdminAppearanceState>> {
  return new Promise((resolve) => {
    const formData = new FormData();
    formData.append('file', file);
    if (title) formData.append('title', title);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_BASE_URL}/admin/appearance/background/upload`, true);
    xhr.withCredentials = true;

    const onAbort = () => {
      xhr.abort();
      resolve({
        ok: false,
        status: 0,
        code: 'UPLOAD_CANCELLED',
        message: 'Background image upload cancelled.',
      });
    };

    if (signal) {
      if (signal.aborted) {
        onAbort();
        return;
      }
      signal.addEventListener('abort', onAbort, { once: true });
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      }
    };

    xhr.onload = () => {
      signal?.removeEventListener('abort', onAbort);
      let json: {
        success?: boolean;
        data?: AdminAppearanceState;
        message?: string;
        error?: { code?: string; message?: string };
      } = {};
      try {
        json = JSON.parse(xhr.responseText || '{}') as typeof json;
      } catch {
        // Non-JSON response
      }

      if (xhr.status >= 200 && xhr.status < 300 && json.success && json.data) {
        onProgress?.(100);
        resolve({
          ok: true,
          status: xhr.status,
          data: json.data,
          message: json.message || 'Draft background uploaded.',
        });
        return;
      }

      const code = json.error?.code;
      resolve({
        ok: false,
        status: xhr.status,
        code,
        sessionExpired: xhr.status === 401,
        schemaPending: xhr.status === 503 && code === 'SCHEMA_NOT_MIGRATED',
        message: json.error?.message || `Background upload failed (HTTP ${xhr.status}).`,
      });
    };

    xhr.onerror = () => {
      signal?.removeEventListener('abort', onAbort);
      resolve({
        ok: false,
        status: 0,
        offline: true,
        message: 'Could not reach the backend API server for background upload.',
      });
    };

    xhr.send(formData);
  });
}

function putBackgroundDirectToR2({
  uploadUrl,
  headers,
  file,
  onProgress,
  signal,
}: {
  uploadUrl: string;
  headers: Record<string, string>;
  file: File;
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}): Promise<{ ok: boolean; cancelled?: boolean; corsOrNetworkError?: boolean; status: number; message: string }> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve({ ok: false, cancelled: true, status: 0, message: 'Background image upload cancelled.' });
      return;
    }

    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl, true);
    xhr.withCredentials = false;
    for (const [key, value] of Object.entries(headers || {})) {
      xhr.setRequestHeader(key, value);
    }

    let settled = false;
    const onAbort = () => {
      try {
        xhr.abort();
      } catch {
        // Ignore abort errors
      }
    };

    const finish = (result: {
      ok: boolean;
      cancelled?: boolean;
      corsOrNetworkError?: boolean;
      status: number;
      message: string;
    }) => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener('abort', onAbort);
      resolve(result);
    };

    signal?.addEventListener('abort', onAbort, { once: true });

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.min(92, Math.round((event.loaded / event.total) * 92)));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(94);
        finish({ ok: true, status: xhr.status, message: 'Uploaded directly to Cloudflare R2.' });
        return;
      }
      finish({
        ok: false,
        status: xhr.status,
        message: `Direct Cloudflare R2 background upload failed (HTTP ${xhr.status}).`,
      });
    };

    xhr.onabort = () => {
      finish({ ok: false, cancelled: true, status: 0, message: 'Background image upload cancelled.' });
    };

    xhr.onerror = () => {
      finish({
        ok: false,
        corsOrNetworkError: true,
        status: 0,
        message:
          'Direct Cloudflare R2 upload was blocked by network or bucket CORS policy. Ensure Cloudflare R2 CORS allows PUT from this site.',
      });
    };

    xhr.send(file);
  });
}

export async function uploadDraftBackgroundApi({
  file,
  title,
  onProgress,
  signal,
}: {
  file: File;
  title?: string;
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}): Promise<ApiResult<AdminAppearanceState>> {
  const presign = await apiRequest<{
    uploadUrl: string;
    headers: Record<string, string>;
    objectKey: string;
  }>('/admin/appearance/background/presign', {
    method: 'POST',
    body: {
      filename: file.name,
      mimeType: file.type,
      sizeBytes: file.size,
    },
    signal,
  });

  if (!presign.ok || !presign.data?.uploadUrl || !presign.data?.objectKey) {
    if (presign.status === 404) {
      return uploadDraftBackgroundMultipart({ file, title, onProgress, signal });
    }
    return {
      ok: false,
      status: presign.status,
      code: presign.code,
      sessionExpired: presign.sessionExpired,
      schemaPending: presign.schemaPending,
      offline: presign.offline,
      aborted: presign.aborted,
      message: presign.message,
    };
  }

  const directPut = await putBackgroundDirectToR2({
    uploadUrl: presign.data.uploadUrl,
    headers: presign.data.headers,
    file,
    onProgress,
    signal,
  });

  if (!directPut.ok) {
    if (directPut.cancelled) {
      return {
        ok: false,
        status: 0,
        code: 'UPLOAD_CANCELLED',
        aborted: true,
        message: 'Background image upload cancelled.',
      };
    }
    if (directPut.corsOrNetworkError && file.size <= 4 * 1024 * 1024) {
      return uploadDraftBackgroundMultipart({ file, title, onProgress, signal });
    }
    return {
      ok: false,
      status: directPut.status,
      offline: directPut.corsOrNetworkError,
      message: directPut.message,
    };
  }

  const complete = await apiRequest<AdminAppearanceState>('/admin/appearance/background/complete', {
    method: 'POST',
    body: {
      objectKey: presign.data.objectKey,
      originalFilename: file.name,
      title,
    },
    timeoutMs: 30_000,
    signal,
  });

  if (complete.ok) {
    onProgress?.(100);
  }
  return complete;
}

export function publishBackgroundApi(payload: {
  mediaAssetId?: string;
  backgroundFit?: 'cover' | 'contain';
} = {}) {
  return apiRequest<AdminAppearanceState>('/admin/appearance/background/publish', {
    method: 'POST',
    body: payload,
  });
}

export function discardDraftBackgroundApi() {
  return apiRequest<AdminAppearanceState>('/admin/appearance/background/draft', {
    method: 'DELETE',
  });
}

export function removeActiveBackgroundApi() {
  return apiRequest<AdminAppearanceState>('/admin/appearance/background', {
    method: 'DELETE',
  });
}

export function savePortfolioHeadingColorApi(color: string) {
  return apiRequest<AdminAppearanceState>('/admin/appearance/heading-color', {
    method: 'PUT',
    body: { color },
  });
}

export function resetPortfolioHeadingColorApi() {
  return apiRequest<AdminAppearanceState>('/admin/appearance/heading-color', {
    method: 'PUT',
    body: { reset: true },
  });
}

export function saveBackgroundFitApi(backgroundFit: 'cover' | 'contain') {
  return apiRequest<AdminAppearanceState>('/admin/appearance/fit', {
    method: 'PUT',
    body: { backgroundFit },
  });
}

export function retryAppearanceCleanupApi() {
  return apiRequest<AdminAppearanceState>('/admin/appearance/cleanup-retry', {
    method: 'POST',
  });
}
