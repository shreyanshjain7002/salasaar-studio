import { API_BASE_URL, API_ORIGIN } from '@/config/api';
import {
  parseSocialEmbedUrl,
  type ParseEmbedResult,
  type ParsedSocialEmbed,
} from '@/utils/mediaEmbed';

export interface BackendValidationResponse {
  result: ParseEmbedResult;
  validatedBy: 'backend' | 'client-fallback';
}

export interface PersistEmbedResult {
  persisted: boolean;
  schemaPending?: boolean;
  authRequired?: boolean;
  offlineFallback?: boolean;
  reusedExisting?: boolean;
  message: string;
  recordId?: string;
}

export interface R2MediaAssetRecord {
  id: string;
  source_type: 'r2_upload' | 'instagram_embed' | 'youtube_embed';
  provider: string;
  category: string;
  title: string | null;
  source_url?: string | null;
  embed_url?: string | null;
  external_media_id?: string | null;
  aspect_ratio?: string | null;
  public_url: string | null;
  bucket_name?: string | null;
  object_key?: string | null;
  original_filename: string | null;
  mime_type: string | null;
  size_bytes: number | null;
  etag?: string | null;
  visibility: 'public' | 'private';
  status: 'draft' | 'published';
  display_order?: number;
  created_at: string;
  updated_at?: string;
}

export interface R2UploadResult {
  ok: boolean;
  data?: R2MediaAssetRecord;
  authRequired?: boolean;
  schemaPending?: boolean;
  offline?: boolean;
  cancelled?: boolean;
  message: string;
}

/** Portable environment-agnostic path stored in Neon when R2_PUBLIC_BASE_URL is not configured. */
export function getPublicMediaContentPath(mediaId: string): string {
  return `/api/media/${encodeURIComponent(mediaId)}/content`;
}

export function getPublicMediaContentUrl(mediaId: string): string {
  return `${API_BASE_URL}/media/${encodeURIComponent(mediaId)}/content`;
}

export function getAdminMediaContentUrl(mediaId: string): string {
  return `${API_BASE_URL}/media/admin/${encodeURIComponent(mediaId)}/content`;
}

export function resolveMediaPreviewUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/api/')) {
    return `${API_ORIGIN}${trimmed}`;
  }
  return trimmed;
}

const EMBED_VALIDATION_CACHE_LIMIT = 200;
const embedValidationCache = new Map<string, BackendValidationResponse>();
const embedValidationInFlight = new Map<string, Promise<BackendValidationResponse>>();

function setCachedEmbedValidation(key: string, value: BackendValidationResponse) {
  if (embedValidationCache.has(key)) {
    embedValidationCache.delete(key);
  } else if (embedValidationCache.size >= EMBED_VALIDATION_CACHE_LIMIT) {
    const oldestKey = embedValidationCache.keys().next().value;
    if (oldestKey !== undefined) embedValidationCache.delete(oldestKey);
  }
  embedValidationCache.set(key, value);
}

/**
 * Synchronously checks whether a normalized URL was already validated in this session.
 */
export function getCachedEmbedValidation(url: string): BackendValidationResponse | null {
  const key = url.trim();
  if (!key) return null;
  return embedValidationCache.get(key) ?? null;
}

/**
 * Calls the Express backend `POST /api/media/embeds/validate` for authoritative
 * server-side sanitization and validation, with:
 * - Bounded in-memory result cache (same URL is never validated repeatedly)
 * - In-flight request deduplication (concurrent callers share one request)
 * - External AbortSignal support (cancels obsolete requests while typing)
 * - Graceful client-side fallback when offline or timed out
 */
export async function validateEmbedWithBackend(
  url: string,
  externalSignal?: AbortSignal,
): Promise<BackendValidationResponse> {
  const trimmed = url.trim();
  if (!trimmed) {
    return {
      result: parseSocialEmbedUrl(url),
      validatedBy: 'client-fallback',
    };
  }

  const cached = embedValidationCache.get(trimmed);
  if (cached) {
    return cached;
  }

  const existingPromise = embedValidationInFlight.get(trimmed);
  if (existingPromise) {
    if (!externalSignal) return existingPromise;
    return new Promise<BackendValidationResponse>((resolve, reject) => {
      if (externalSignal.aborted) {
        reject(new DOMException('Validation aborted', 'AbortError'));
        return;
      }
      const onAbort = () => reject(new DOMException('Validation aborted', 'AbortError'));
      externalSignal.addEventListener('abort', onAbort, { once: true });
      existingPromise.then(
        (res) => {
          externalSignal.removeEventListener('abort', onAbort);
          resolve(res);
        },
        (err) => {
          externalSignal.removeEventListener('abort', onAbort);
          reject(err);
        },
      );
    });
  }

  const controller = new AbortController();
  let timedOut = false;
  const timeout = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, 3000);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      window.clearTimeout(timeout);
      throw new DOMException('Validation aborted', 'AbortError');
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const requestPromise = (async (): Promise<BackendValidationResponse> => {
    try {
      const res = await fetch(`${API_BASE_URL}/media/embeds/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: trimmed }),
        signal: controller.signal,
      });

      const json = (await res.json()) as {
        success?: boolean;
        data?: ParsedSocialEmbed;
        error?: { code?: string; message?: string };
      };

      let response: BackendValidationResponse;
      if (res.ok && json.success && json.data) {
        response = {
          result: { valid: true, data: json.data },
          validatedBy: 'backend',
        };
      } else {
        response = {
          result: {
            valid: false,
            code: json.error?.code || 'INVALID_EMBED_URL',
            message: json.error?.message || 'Invalid Instagram or YouTube URL.',
          },
          validatedBy: 'backend',
        };
      }

      setCachedEmbedValidation(trimmed, response);
      return response;
    } catch (err) {
      // Propagate caller-initiated cancellation so stale async updates are discarded
      if (externalSignal?.aborted && !timedOut) {
        throw err;
      }
      const fallback: BackendValidationResponse = {
        result: parseSocialEmbedUrl(trimmed),
        validatedBy: 'client-fallback',
      };
      // Cache offline fallback only if locally invalid; allow retry with backend if valid
      if (!fallback.result.valid) {
        setCachedEmbedValidation(trimmed, fallback);
      }
      return fallback;
    } finally {
      window.clearTimeout(timeout);
      externalSignal?.removeEventListener('abort', onExternalAbort);
      embedValidationInFlight.delete(trimmed);
    }
  })();

  embedValidationInFlight.set(trimmed, requestPromise);
  return requestPromise;
}

/**
 * Sends a validated Instagram or YouTube URL and its metadata to
 * `POST /api/media/embeds` for Neon `public.media_assets` persistence.
 */
export async function persistEmbedMetadataToNeon(payload: {
  url: string;
  category: string;
  title?: string | null;
  visibility?: 'public' | 'private';
  status?: 'draft' | 'published';
  displayOrder?: number;
}): Promise<PersistEmbedResult> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 3500);

  try {
    const res = await fetch(`${API_BASE_URL}/media/embeds`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const json = (await res.json()) as {
      success?: boolean;
      data?: { id?: string };
      error?: { code?: string; message?: string };
    };

    if (res.ok && json.success) {
      return {
        persisted: true,
        recordId: json.data?.id,
        message: 'Saved original URL and embed metadata to Neon.',
      };
    }

    if (res.status === 401) {
      return {
        persisted: false,
        authRequired: true,
        message:
          'Saved locally. Sign in with an active Studio Admin session to persist embed metadata to Neon.',
      };
    }

    if (
      res.status === 503 &&
      (json.error?.code === 'SCHEMA_NOT_MIGRATED' || json.error?.code === 'ADMIN_AUTH_UNAVAILABLE')
    ) {
      return {
        persisted: false,
        schemaPending: true,
        message:
          'Saved locally. Neon persistence will activate once 001_initial_neon_schema.sql is approved and executed.',
      };
    }

    return {
      persisted: false,
      message: json.error?.message || 'Unable to save embed metadata to backend.',
    };
  } catch {
    return {
      persisted: false,
      offlineFallback: true,
      message:
        'Saved locally (backend API unreachable at configured VITE_API_URL).',
    };
  } finally {
    window.clearTimeout(timeout);
  }
}

function sendMultipartWithProgress({
  method,
  url,
  formData,
  onProgress,
  signal,
}: {
  method: 'POST' | 'PUT';
  url: string;
  formData: FormData;
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}): Promise<R2UploadResult> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve({
        ok: false,
        cancelled: true,
        message: 'Upload cancelled.',
      });
      return;
    }

    const xhr = new XMLHttpRequest();
    xhr.open(method, url, true);
    xhr.withCredentials = true;

    let settled = false;
    const onAbort = () => {
      try {
        xhr.abort();
      } catch {
        // Ignore abort errors
      }
    };

    const finish = (result: R2UploadResult) => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener('abort', onAbort);
      resolve(result);
    };

    signal?.addEventListener('abort', onAbort, { once: true });

    let lastReportedPct = -1;
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        const pct = Math.min(100, Math.round((event.loaded / event.total) * 100));
        if (pct !== lastReportedPct) {
          lastReportedPct = pct;
          onProgress(pct);
        }
      }
    };

    xhr.onload = () => {
      let json: {
        success?: boolean;
        data?: R2MediaAssetRecord;
        error?: { code?: string; message?: string };
      } = {};
      try {
        json = JSON.parse(xhr.responseText || '{}');
      } catch {
        // Non-JSON response
      }

      if (xhr.status >= 200 && xhr.status < 300 && json.success && json.data) {
        onProgress?.(100);
        finish({
          ok: true,
          data: json.data,
          message: `Uploaded "${json.data.original_filename || 'file'}" to Cloudflare R2.`,
        });
        return;
      }

      if (xhr.status === 401) {
        finish({
          ok: false,
          authRequired: true,
          message:
            json.error?.message ||
            'Administrator authentication is required to upload files to Cloudflare R2.',
        });
        return;
      }

      if (
        xhr.status === 503 &&
        (json.error?.code === 'SCHEMA_NOT_MIGRATED' ||
          json.error?.code === 'ADMIN_AUTH_UNAVAILABLE')
      ) {
        finish({
          ok: false,
          schemaPending: true,
          message:
            json.error?.message ||
            'Neon database tables are not yet migrated. Approve and run 001_initial_neon_schema.sql first.',
        });
        return;
      }

      finish({
        ok: false,
        message: json.error?.message || `Upload failed with HTTP ${xhr.status}.`,
      });
    };

    xhr.onabort = () => {
      finish({
        ok: false,
        cancelled: true,
        message: 'Upload cancelled.',
      });
    };

    xhr.onerror = () => {
      finish({
        ok: false,
        offline: true,
        message: 'Could not reach the backend API server for Cloudflare R2 upload.',
      });
    };

    xhr.send(formData);
  });
}

const DIRECT_R2_MULTIPART_FALLBACK_MAX_BYTES = 4 * 1024 * 1024; // 4 MB (safely under Vercel 4.5 MB limit)

interface PresignedR2UploadData {
  uploadUrl: string;
  method: string;
  headers: Record<string, string>;
  objectKey: string;
  bucketName: string;
  category: string;
  filename: string;
  mimeType: string;
}

function putFileDirectToR2({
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
      resolve({ ok: false, cancelled: true, status: 0, message: 'Upload cancelled.' });
      return;
    }

    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl, true);
    // Presigned Cloudflare R2 URLs authenticate via query signature, never cookies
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

    let lastReportedPct = -1;
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        // Reserve 92..100% for post-upload server verification & Neon persistence
        const pct = Math.min(92, Math.round((event.loaded / event.total) * 92));
        if (pct !== lastReportedPct) {
          lastReportedPct = pct;
          onProgress(pct);
        }
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(94);
        finish({ ok: true, status: xhr.status, message: 'Uploaded bytes directly to Cloudflare R2.' });
        return;
      }
      finish({
        ok: false,
        status: xhr.status,
        message: `Direct Cloudflare R2 upload rejected with HTTP ${xhr.status}.`,
      });
    };

    xhr.onabort = () => {
      finish({ ok: false, cancelled: true, status: 0, message: 'Upload cancelled.' });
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

async function requestR2Presign({
  endpoint,
  body,
  signal,
}: {
  endpoint: string;
  body: Record<string, unknown>;
  signal?: AbortSignal;
}): Promise<{
  ok: boolean;
  data?: PresignedR2UploadData;
  status: number;
  authRequired?: boolean;
  schemaPending?: boolean;
  offline?: boolean;
  cancelled?: boolean;
  message: string;
}> {
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    });

    let json: {
      success?: boolean;
      data?: PresignedR2UploadData;
      error?: { code?: string; message?: string };
    } = {};
    try {
      json = (await res.json()) as typeof json;
    } catch {
      // Non-JSON response
    }

    if (res.ok && json.success && json.data?.uploadUrl && json.data?.objectKey) {
      return { ok: true, data: json.data, status: res.status, message: 'Presigned URL issued.' };
    }

    return {
      ok: false,
      status: res.status,
      authRequired: res.status === 401,
      schemaPending:
        res.status === 503 &&
        (json.error?.code === 'SCHEMA_NOT_MIGRATED' ||
          json.error?.code === 'ADMIN_AUTH_UNAVAILABLE'),
      message: json.error?.message || `Failed to prepare Cloudflare R2 upload (HTTP ${res.status}).`,
    };
  } catch (err) {
    if (signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
      return { ok: false, status: 0, cancelled: true, message: 'Upload cancelled.' };
    }
    return {
      ok: false,
      status: 0,
      offline: true,
      message: 'Could not reach the backend API server for Cloudflare R2 upload.',
    };
  }
}

/**
 * Uploads an image (JPEG/PNG/WebP/GIF, max 10 MB) or MP4 video (max 100 MB) to Cloudflare R2
 * using direct presigned PUT (`POST /api/media/r2/presign` -> direct R2 PUT -> `POST /api/media/r2/complete`),
 * bypassing Vercel's 4.5 MB function body limit while keeping R2 credentials strictly on the backend.
 */
export async function uploadFileToR2({
  file,
  category,
  title,
  visibility = 'private',
  status = 'draft',
  onProgress,
  signal,
}: {
  file: File;
  category: string;
  title?: string;
  visibility?: 'public' | 'private';
  status?: 'draft' | 'published';
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}): Promise<R2UploadResult> {
  const presign = await requestR2Presign({
    endpoint: `${API_BASE_URL}/media/r2/presign`,
    body: {
      category,
      filename: file.name,
      mimeType: file.type,
      sizeBytes: file.size,
    },
    signal,
  });

  if (!presign.ok || !presign.data) {
    // Only fall back to multipart if presign route is absent on an older local server
    if (presign.status === 404) {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('category', category);
      if (title) formData.append('title', title);
      formData.append('visibility', visibility);
      formData.append('status', status);
      return sendMultipartWithProgress({
        method: 'POST',
        url: `${API_BASE_URL}/media/r2/upload`,
        formData,
        onProgress,
        signal,
      });
    }
    return {
      ok: false,
      authRequired: presign.authRequired,
      schemaPending: presign.schemaPending,
      offline: presign.offline,
      cancelled: presign.cancelled,
      message: presign.message,
    };
  }

  const directPut = await putFileDirectToR2({
    uploadUrl: presign.data.uploadUrl,
    headers: presign.data.headers,
    file,
    onProgress,
    signal,
  });

  if (!directPut.ok) {
    if (directPut.cancelled) {
      return { ok: false, cancelled: true, message: 'Upload cancelled.' };
    }
    // For small files (<=4 MB), gracefully fall back to multipart if R2 CORS isn't enabled yet
    if (directPut.corsOrNetworkError && file.size <= DIRECT_R2_MULTIPART_FALLBACK_MAX_BYTES) {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('category', category);
      if (title) formData.append('title', title);
      formData.append('visibility', visibility);
      formData.append('status', status);
      return sendMultipartWithProgress({
        method: 'POST',
        url: `${API_BASE_URL}/media/r2/upload`,
        formData,
        onProgress,
        signal,
      });
    }
    return {
      ok: false,
      offline: directPut.corsOrNetworkError,
      message: directPut.message,
    };
  }

  try {
    const completeRes = await fetch(`${API_BASE_URL}/media/r2/complete`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        objectKey: presign.data.objectKey,
        originalFilename: file.name,
        category,
        title,
        visibility,
        status,
      }),
      signal,
    });

    const json = (await completeRes.json().catch(() => ({}))) as {
      success?: boolean;
      data?: R2MediaAssetRecord;
      error?: { code?: string; message?: string };
    };

    if (completeRes.ok && json.success && json.data) {
      onProgress?.(100);
      return {
        ok: true,
        data: json.data,
        message: `Uploaded "${json.data.original_filename || file.name}" to Cloudflare R2.`,
      };
    }

    return {
      ok: false,
      authRequired: completeRes.status === 401,
      schemaPending:
        completeRes.status === 503 &&
        (json.error?.code === 'SCHEMA_NOT_MIGRATED' ||
          json.error?.code === 'ADMIN_AUTH_UNAVAILABLE'),
      message: json.error?.message || `Upload verification failed (HTTP ${completeRes.status}).`,
    };
  } catch (err) {
    if (signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
      return { ok: false, cancelled: true, message: 'Upload cancelled.' };
    }
    return {
      ok: false,
      offline: true,
      message: 'Could not reach the backend API server to finalize Cloudflare R2 upload.',
    };
  }
}

/**
 * Replaces an existing R2 media asset using direct presigned Cloudflare R2 PUT
 * (`POST /api/media/r2/presign` -> direct R2 PUT -> `PUT /api/media/admin/:id/replace/complete`).
 */
export async function replaceR2MediaFile({
  mediaId,
  file,
  category,
  title,
  visibility,
  status,
  onProgress,
  signal,
}: {
  mediaId: string;
  file: File;
  category?: string;
  title?: string;
  visibility?: 'public' | 'private';
  status?: 'draft' | 'published';
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}): Promise<R2UploadResult> {
  const effectiveCategory = category || 'images';
  const presign = await requestR2Presign({
    endpoint: `${API_BASE_URL}/media/r2/presign`,
    body: {
      category: effectiveCategory,
      filename: file.name,
      mimeType: file.type,
      sizeBytes: file.size,
    },
    signal,
  });

  if (!presign.ok || !presign.data) {
    if (presign.status === 404) {
      const formData = new FormData();
      formData.append('file', file);
      if (category) formData.append('category', category);
      if (title) formData.append('title', title);
      if (visibility) formData.append('visibility', visibility);
      if (status) formData.append('status', status);
      return sendMultipartWithProgress({
        method: 'PUT',
        url: `${API_BASE_URL}/media/admin/${encodeURIComponent(mediaId)}/replace`,
        formData,
        onProgress,
        signal,
      });
    }
    return {
      ok: false,
      authRequired: presign.authRequired,
      schemaPending: presign.schemaPending,
      offline: presign.offline,
      cancelled: presign.cancelled,
      message: presign.message,
    };
  }

  const directPut = await putFileDirectToR2({
    uploadUrl: presign.data.uploadUrl,
    headers: presign.data.headers,
    file,
    onProgress,
    signal,
  });

  if (!directPut.ok) {
    if (directPut.cancelled) {
      return { ok: false, cancelled: true, message: 'Upload cancelled.' };
    }
    if (directPut.corsOrNetworkError && file.size <= DIRECT_R2_MULTIPART_FALLBACK_MAX_BYTES) {
      const formData = new FormData();
      formData.append('file', file);
      if (category) formData.append('category', category);
      if (title) formData.append('title', title);
      if (visibility) formData.append('visibility', visibility);
      if (status) formData.append('status', status);
      return sendMultipartWithProgress({
        method: 'PUT',
        url: `${API_BASE_URL}/media/admin/${encodeURIComponent(mediaId)}/replace`,
        formData,
        onProgress,
        signal,
      });
    }
    return {
      ok: false,
      offline: directPut.corsOrNetworkError,
      message: directPut.message,
    };
  }

  try {
    const completeRes = await fetch(
      `${API_BASE_URL}/media/admin/${encodeURIComponent(mediaId)}/replace/complete`,
      {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          objectKey: presign.data.objectKey,
          originalFilename: file.name,
          category,
          title,
          visibility,
          status,
        }),
        signal,
      },
    );

    const json = (await completeRes.json().catch(() => ({}))) as {
      success?: boolean;
      data?: R2MediaAssetRecord;
      error?: { code?: string; message?: string };
    };

    if (completeRes.ok && json.success && json.data) {
      onProgress?.(100);
      return {
        ok: true,
        data: json.data,
        message: `Replaced media with "${json.data.original_filename || file.name}" in Cloudflare R2.`,
      };
    }

    return {
      ok: false,
      authRequired: completeRes.status === 401,
      schemaPending:
        completeRes.status === 503 &&
        (json.error?.code === 'SCHEMA_NOT_MIGRATED' ||
          json.error?.code === 'ADMIN_AUTH_UNAVAILABLE'),
      message: json.error?.message || `Media replacement verification failed (HTTP ${completeRes.status}).`,
    };
  } catch (err) {
    if (signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
      return { ok: false, cancelled: true, message: 'Upload cancelled.' };
    }
    return {
      ok: false,
      offline: true,
      message: 'Could not reach the backend API server to finalize Cloudflare R2 replacement.',
    };
  }
}

/**
 * Lists all media assets (R2 uploads + Instagram/YouTube embeds, public + draft/private)
 * for an authenticated administrator via `GET /api/media/admin`.
 */
export async function listAdminMediaAssets(): Promise<{
  ok: boolean;
  data?: R2MediaAssetRecord[];
  authRequired?: boolean;
  schemaPending?: boolean;
  message: string;
}> {
  try {
    const res = await fetch(`${API_BASE_URL}/media/admin`, {
      method: 'GET',
      credentials: 'include',
    });
    const json = (await res.json()) as {
      success?: boolean;
      data?: R2MediaAssetRecord[];
      error?: { code?: string; message?: string };
    };
    if (res.ok && json.success && Array.isArray(json.data)) {
      return { ok: true, data: json.data, message: 'Loaded media assets.' };
    }
    return {
      ok: false,
      authRequired: res.status === 401,
      schemaPending:
        res.status === 503 &&
        (json.error?.code === 'SCHEMA_NOT_MIGRATED' ||
          json.error?.code === 'ADMIN_AUTH_UNAVAILABLE'),
      message: json.error?.message || `Failed to load media assets (HTTP ${res.status}).`,
    };
  } catch {
    return { ok: false, message: 'Could not reach backend API to list media assets.' };
  }
}

/**
 * Updates title, visibility, status (draft/published), displayOrder, or embed URL
 * on an existing Neon media_assets record via `PATCH /api/media/admin/:id`.
 */
export async function updateAdminMediaAsset(
  mediaId: string,
  updates: {
    title?: string | null;
    category?: string;
    visibility?: 'public' | 'private';
    status?: 'draft' | 'published';
    displayOrder?: number;
    url?: string;
  },
): Promise<{
  ok: boolean;
  data?: R2MediaAssetRecord;
  authRequired?: boolean;
  message: string;
}> {
  try {
    const res = await fetch(`${API_BASE_URL}/media/admin/${encodeURIComponent(mediaId)}`, {
      method: 'PATCH',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    const json = (await res.json()) as {
      success?: boolean;
      data?: R2MediaAssetRecord;
      error?: { message?: string };
    };
    if (res.ok && json.success && json.data) {
      return { ok: true, data: json.data, message: 'Updated media asset metadata.' };
    }
    return {
      ok: false,
      authRequired: res.status === 401,
      message: json.error?.message || `Update failed (HTTP ${res.status}).`,
    };
  } catch {
    return { ok: false, message: 'Could not reach backend API to update media asset.' };
  }
}

/**
 * Deletes an uploaded R2 media asset or embed record via `DELETE /api/media/admin/:id`.
 */
export async function deleteR2MediaAsset(
  mediaId: string,
): Promise<{ ok: boolean; authRequired?: boolean; message: string }> {
  try {
    const res = await fetch(`${API_BASE_URL}/media/admin/${encodeURIComponent(mediaId)}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    const json = (await res.json()) as {
      success?: boolean;
      error?: { message?: string };
    };
    if (res.ok && json.success) {
      return { ok: true, message: 'Deleted media from Cloudflare R2 and Neon.' };
    }
    return {
      ok: false,
      authRequired: res.status === 401,
      message: json.error?.message || `Delete failed (HTTP ${res.status}).`,
    };
  } catch {
    return { ok: false, message: 'Could not reach backend API to delete R2 media.' };
  }
}
