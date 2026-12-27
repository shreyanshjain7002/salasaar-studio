import {
  Suspense,
  lazy,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { AdminLoginGate } from '@/components/AdminLoginGate';
import { EmbeddedMediaPlayer } from '@/components/EmbeddedMediaPlayer';
import {
  AchievementMediaSourceField,
  inferAchievementMediaSourceMode,
  type AchievementMediaSourceMode,
} from '@/components/AchievementMediaSourceField';
import { emitDataRefresh, normalizeOfficialClientName } from '@/lib/data';
import {
  classifyMediaUrl,
  parseSocialEmbedUrl,
  validateDirectUploadFile,
  type ParsedSocialEmbed,
} from '@/utils/mediaEmbed';
import {
  deleteR2MediaAsset,
  getAdminMediaContentUrl,
  getCachedEmbedValidation,
  getPublicMediaContentPath,
  persistEmbedMetadataToNeon,
  replaceR2MediaFile,
  resolveMediaPreviewUrl,
  updateAdminMediaAsset,
  uploadFileToR2,
  validateEmbedWithBackend,
  type R2MediaAssetRecord,
} from '@/services/mediaApi';

const AdminAppearanceSection = lazy(() =>
  import('@/components/AdminAppearanceSection').then((m) => ({
    default: m.AdminAppearanceSection,
  })),
);
const AdminDashboardAnalyticsSection = lazy(() =>
  import('@/components/AdminDashboardAnalyticsSection').then((m) => ({
    default: m.AdminDashboardAnalyticsSection,
  })),
);
import {
  createAchievementApi,
  createClientApi,
  createClientHighlightApi,
  createClientProjectApi,
  createReelApi,
  createSocialLinkApi,
  deleteAchievementApi,
  deleteClientApi,
  deleteClientHighlightApi,
  deleteClientProjectApi,
  deleteReelApi,
  deleteSocialLinkApi,
  fetchAdminDashboard,
  getAdminSession,
  logoutAdmin,
  saveClientPrivateApi,
  saveContactDetailsApi,
  updateAchievementApi,
  updateClientApi,
  updateClientHighlightApi,
  updateClientProjectApi,
  updateReelApi,
  updateSocialLinkApi,
  type AdminDashboardSnapshot,
  type AdminSessionInfo,
  type ApiResult,
  type AuthenticatedAdmin,
  type NeonAchievementVideo,
  type NeonClient,
  type NeonClientProject,
  type NeonClientPublicHighlight,
  type NeonSocialLink,
  type NeonStudioReel,
} from '@/services/adminApi';

type MediaCategory =
  | 'client-logos'
  | 'client-projects'
  | 'growth-reels'
  | 'achievements'
  | 'thumbnails'
  | 'public-highlights';

const VIDEO_EMBED_CATEGORIES: ReadonlySet<MediaCategory> = new Set([
  'growth-reels',
  'client-projects',
  'achievements',
  'public-highlights',
]);

const SUPPORTED_PROJECT_PLATFORMS = [
  'Instagram',
  'YouTube',
  'Facebook',
  'LinkedIn',
  'Website',
  'Direct Upload (R2)',
  'Other',
] as const;

function getPlatformSelectOptions(currentValue: string): string[] {
  const trimmed = currentValue.trim();
  if (
    trimmed &&
    !SUPPORTED_PROJECT_PLATFORMS.some((p) => p.toLowerCase() === trimmed.toLowerCase())
  ) {
    return [trimmed, ...SUPPORTED_PROJECT_PLATFORMS];
  }
  return [...SUPPORTED_PROJECT_PLATFORMS];
}

function toDateInputValue(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw.slice(0, 10);
}

const EMPTY_SNAPSHOT: AdminDashboardSnapshot = {
  contactDetails: null,
  siteSettings: [],
  clients: [],
  clientProfiles: [],
  clientProjects: [],
  projectTimelines: [],
  clientPublicHighlights: [],
  reels: [],
  metrics: [],
  metricHistory: [],
  platformMetrics: [],
  achievements: [],
  socialLinks: [],
  mediaAssets: [],
};

async function prepareAndSyncMediaUrl(
  rawUrl: string,
  category: MediaCategory,
  title: string,
  isPublic: boolean,
  onFlash?: (msg: string) => void,
  onUnauthorized?: () => void,
  existingMediaAssetId?: string | null,
  existingMediaAssets?: readonly R2MediaAssetRecord[],
): Promise<{ ok: boolean; normalizedUrl: string | null; mediaAssetId?: string | null }> {
  const trimmed = rawUrl.trim();
  if (!trimmed) return { ok: true, normalizedUrl: null, mediaAssetId: null };

  const classified = classifyMediaUrl(trimmed);
  if (classified.kind === 'invalid_embed') {
    onFlash?.(classified.reason);
    return { ok: false, normalizedUrl: null };
  }

  if (classified.kind === 'instagram_embed' || classified.kind === 'youtube_embed') {
    const desiredVisibility = isPublic ? 'public' : 'private';
    const desiredStatus = isPublic ? 'published' : 'draft';

    // Reuse existing matching embed record instead of inserting duplicates on repeated saves
    const existingMatch = (existingMediaAssets ?? []).find((asset) => {
      if (asset.source_type !== classified.embed.sourceType || asset.category !== category) {
        return false;
      }
      if (existingMediaAssetId && asset.id === existingMediaAssetId) {
        return asset.external_media_id === classified.embed.externalMediaId;
      }
      return asset.external_media_id === classified.embed.externalMediaId;
    });

    if (existingMatch) {
      const needsMetaUpdate =
        existingMatch.visibility !== desiredVisibility ||
        existingMatch.status !== desiredStatus ||
        (title.trim() && existingMatch.title !== title.trim());

      if (needsMetaUpdate) {
        const updateRes = await updateAdminMediaAsset(existingMatch.id, {
          title: title.trim() || existingMatch.title,
          visibility: desiredVisibility,
          status: desiredStatus,
        });
        if (updateRes.authRequired) {
          onUnauthorized?.();
          return { ok: false, normalizedUrl: null };
        }
      }

      return {
        ok: true,
        normalizedUrl: classified.embed.sourceUrl,
        mediaAssetId: existingMatch.id,
      };
    }

    const syncRes = await persistEmbedMetadataToNeon({
      url: classified.embed.sourceUrl,
      category,
      title,
      visibility: desiredVisibility,
      status: desiredStatus,
    });
    if (syncRes.authRequired) {
      onUnauthorized?.();
      return { ok: false, normalizedUrl: null };
    }
    if (!syncRes.persisted) {
      onFlash?.(syncRes.message);
      return { ok: false, normalizedUrl: null };
    }
    return {
      ok: true,
      normalizedUrl: classified.embed.sourceUrl,
      mediaAssetId: syncRes.recordId ?? null,
    };
  }

  return { ok: true, normalizedUrl: trimmed };
}

type Tab =
  | 'contact'
  | 'appearance'
  | 'clients'
  | 'projects'
  | 'reels'
  | 'metrics'
  | 'achievements'
  | 'social'
  | 'storage';

const TABS: { id: Tab; label: string }[] = [
  { id: 'contact', label: 'Contact Details' },
  { id: 'appearance', label: 'Main Page Appearance' },
  { id: 'clients', label: 'Clients' },
  { id: 'projects', label: 'Client Projects' },
  { id: 'reels', label: 'Growth Reels' },
  { id: 'metrics', label: 'Metrics' },
  { id: 'achievements', label: 'Achievements' },
  { id: 'social', label: 'Social Links' },
  { id: 'storage', label: 'Media & R2' },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const ADMIN_LIST_PAGE_SIZE = 20;

function useDebouncedValue<T>(value: T, delayMs = 220): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

const ListPaginationBar = memo(function ListPaginationBar({
  search,
  onSearchChange,
  placeholder,
  totalFiltered,
  page,
  totalPages,
  onPageChange,
}: {
  search: string;
  onSearchChange: (v: string) => void;
  placeholder: string;
  totalFiltered: number;
  page: number;
  totalPages: number;
  onPageChange: (p: number) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border border-gold/20 bg-black/35 px-3 py-2">
      <input
        type="search"
        value={search}
        onChange={(e) => onSearchChange(e.target.value)}
        placeholder={placeholder}
        className="flex-1 min-w-[200px] bg-black/50 border border-gold/30 px-3 py-1.5 text-xs text-[#F5EBDD] placeholder:text-[#F5EBDD]/40 focus:border-gold/80 focus:outline-none"
      />
      <div className="flex items-center gap-2 text-[11px] text-[#F5EBDD]/75">
        <span>
          {totalFiltered} item{totalFiltered === 1 ? '' : 's'}
        </span>
        {totalPages > 1 && (
          <>
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => onPageChange(Math.max(1, page - 1))}
              className="btn-ghost !py-1 !px-2.5 !text-[10px] disabled:opacity-40"
            >
              Prev
            </button>
            <span className="text-gold">
              {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => onPageChange(Math.min(totalPages, page + 1))}
              className="btn-ghost !py-1 !px-2.5 !text-[10px] disabled:opacity-40"
            >
              Next
            </button>
          </>
        )}
      </div>
    </div>
  );
});

const Field = memo(function Field({
  label,
  value,
  onChange,
  type = 'text',
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
}) {
  return (
    <label className="block">
      <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
        {label}
      </span>
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full bg-black/50 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD] placeholder:text-[#F5EBDD]/35 focus:border-gold/80 focus:outline-none"
      />
    </label>
  );
});

const UploadField = memo(function UploadField({
  label,
  url,
  category,
  onChange,
  onMediaAssetChange,
  onFlash,
  onUnauthorized,
}: {
  label: string;
  url: string;
  category: MediaCategory;
  onChange: (v: string) => void;
  onMediaAssetChange?: (mediaId: string | null) => void;
  onFlash?: (msg: string) => void;
  onUnauthorized?: () => void;
}) {
  const [r2Uploading, setR2Uploading] = useState(false);
  const [r2Progress, setR2Progress] = useState(0);
  const [r2Record, setR2Record] = useState<R2MediaAssetRecord | null>(null);
  const [r2Status, setR2Status] = useState<
    | { kind: 'idle' }
    | { kind: 'success'; message: string }
    | { kind: 'error'; message: string }
  >({ kind: 'idle' });
  const [embedState, setEmbedState] = useState<
    | { status: 'idle' }
    | { status: 'checking' }
    | {
        status: 'valid';
        embed: ParsedSocialEmbed;
        validatedBy: 'backend' | 'client-fallback' | 'client-instant';
      }
    | { status: 'invalid'; message: string }
  >({ status: 'idle' });
  const [showEmbedPreview, setShowEmbedPreview] = useState(false);
  const [showDirectVideoPreview, setShowDirectVideoPreview] = useState(false);
  const uploadAbortRef = useRef<AbortController | null>(null);

  // Abort any active upload cleanly if the admin navigates away or unmounts this field
  useEffect(() => {
    return () => {
      uploadAbortRef.current?.abort();
      uploadAbortRef.current = null;
    };
  }, []);

  const supportsSocialEmbed = VIDEO_EMBED_CATEGORIES.has(category);
  const fileAccept = supportsSocialEmbed
    ? 'image/jpeg,image/png,image/webp,image/gif,video/mp4,.jpg,.jpeg,.png,.webp,.gif,.mp4'
    : 'image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif';

  useEffect(() => {
    // Collapse any open heavy iframe/video preview whenever the underlying URL changes
    setShowEmbedPreview(false);
    setShowDirectVideoPreview(false);

    if (!supportsSocialEmbed) {
      setEmbedState({ status: 'idle' });
      return;
    }

    const trimmed = url.trim();
    if (!trimmed || trimmed.startsWith('/') || trimmed.startsWith('blob:')) {
      setEmbedState({ status: 'idle' });
      return;
    }

    if (
      /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(trimmed) ||
      /\.r2\.dev\//i.test(trimmed) ||
      /\/api\/media\/(?:admin\/)?[^/]+\/content$/i.test(trimmed)
    ) {
      setEmbedState({ status: 'idle' });
      return;
    }

    // 1. Instant 0ms cache hit — never re-validate the same URL over the network
    const cached = getCachedEmbedValidation(trimmed);
    if (cached) {
      if (cached.result.valid) {
        setEmbedState({
          status: 'valid',
          embed: cached.result.data,
          validatedBy: cached.validatedBy,
        });
      } else {
        setEmbedState({ status: 'invalid', message: cached.result.message });
      }
      return;
    }

    // 2. Instant 0ms client-side validation so UI responds immediately without waiting on network
    const instant = parseSocialEmbedUrl(trimmed);
    if (instant.valid) {
      setEmbedState({ status: 'valid', embed: instant.data, validatedBy: 'client-instant' });
    } else {
      setEmbedState({ status: 'invalid', message: instant.message });
      return;
    }

    // 3. Debounced, cancellable authoritative backend verification (cached per URL)
    const abortController = new AbortController();
    const timer = window.setTimeout(() => {
      void validateEmbedWithBackend(trimmed, abortController.signal)
        .then(({ result, validatedBy }) => {
          if (abortController.signal.aborted) return;
          if (result.valid) {
            setEmbedState({ status: 'valid', embed: result.data, validatedBy });
          } else {
            setEmbedState({ status: 'invalid', message: result.message });
          }
        })
        .catch(() => {
          // Aborted by newer keystroke or unmount; ignore cleanly
        });
    }, 350);

    return () => {
      window.clearTimeout(timer);
      abortController.abort();
    };
  }, [url, supportsSocialEmbed]);

  const handleCancelUpload = () => {
    uploadAbortRef.current?.abort();
  };

  const handleR2Upload = async (file: File, replaceExisting: boolean) => {
    if (r2Uploading) return;
    const check = validateDirectUploadFile(file);
    if (!check.valid) {
      setR2Status({ kind: 'error', message: check.message });
      onFlash?.(check.message);
      return;
    }

    const controller = new AbortController();
    uploadAbortRef.current = controller;
    setR2Uploading(true);
    setR2Progress(0);
    setR2Status({ kind: 'idle' });

    const res =
      replaceExisting && r2Record?.id
        ? await replaceR2MediaFile({
            mediaId: r2Record.id,
            file,
            category,
            title: label,
            visibility: 'public',
            status: 'published',
            onProgress: setR2Progress,
            signal: controller.signal,
          })
        : await uploadFileToR2({
            file,
            category,
            title: label,
            visibility: 'public',
            status: 'published',
            onProgress: setR2Progress,
            signal: controller.signal,
          });

    if (uploadAbortRef.current === controller) {
      uploadAbortRef.current = null;
    }
    setR2Uploading(false);

    if (res.cancelled) {
      setR2Status({ kind: 'error', message: 'Upload cancelled.' });
      onFlash?.('Upload cancelled.');
      return;
    }

    if (res.authRequired) {
      onUnauthorized?.();
      return;
    }

    if (res.ok && res.data) {
      setR2Record(res.data);
      const isPublicPublished =
        res.data.visibility === 'public' && res.data.status === 'published';
      const nextUrl =
        res.data.public_url ||
        (isPublicPublished
          ? getPublicMediaContentPath(res.data.id)
          : getAdminMediaContentUrl(res.data.id));
      onChange(nextUrl);
      onMediaAssetChange?.(res.data.id);
      const statusMsg = `${replaceExisting ? 'Replaced' : 'Uploaded'} "${res.data.original_filename || file.name}" in Cloudflare R2 (${res.data.status} · ${res.data.visibility}).`;
      setR2Status({ kind: 'success', message: statusMsg });
      onFlash?.(statusMsg);
    } else {
      setR2Status({ kind: 'error', message: res.message });
      onFlash?.(res.message);
    }
  };

  const handleDeleteMedia = async () => {
    if (!url && !r2Record) return;
    if (!window.confirm(`Delete current media for "${label}"? This cannot be undone.`)) {
      return;
    }

    if (r2Record?.id) {
      const res = await deleteR2MediaAsset(r2Record.id);
      if (res.authRequired) {
        onUnauthorized?.();
        return;
      }
      if (!res.ok) {
        setR2Status({ kind: 'error', message: res.message });
        onFlash?.(res.message);
        return;
      }
      setR2Record(null);
      onChange('');
      onMediaAssetChange?.(null);
      setR2Status({ kind: 'success', message: res.message });
      onFlash?.(res.message);
      return;
    }

    onChange('');
    onMediaAssetChange?.(null);
    setR2Status({ kind: 'success', message: 'Media cleared from field.' });
    onFlash?.('Media cleared.');
  };

  const previewUrl = resolveMediaPreviewUrl(url);
  const isPreviewImage =
    Boolean(previewUrl) &&
    ((r2Record?.mime_type?.startsWith('image/') ?? false) ||
      !supportsSocialEmbed ||
      /\.(jpe?g|png|webp|gif)(\?.*)?$/i.test(previewUrl || ''));
  const isPreviewDirectVideo =
    Boolean(previewUrl) &&
    embedState.status === 'idle' &&
    !isPreviewImage &&
    (r2Record?.mime_type === 'video/mp4' ||
      /\.(mp4|webm|mov)(\?.*)?$/i.test(previewUrl || '') ||
      /\/api\/media\/(?:admin\/)?[^/]+\/content$/i.test(previewUrl || ''));

  return (
    <div className="block space-y-2">
      <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
        {label}
      </span>
      <div className="flex flex-wrap gap-2">
        <input
          type="text"
          value={url}
          onChange={(e) => {
            setR2Record(null);
            onMediaAssetChange?.(null);
            onChange(e.target.value);
          }}
          placeholder={
            supportsSocialEmbed
              ? 'Paste Instagram Reel / YouTube URL, or upload MP4/image to R2'
              : 'Upload image to Cloudflare R2 or paste media URL'
          }
          className="flex-1 min-w-[200px] bg-black/50 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD] placeholder:text-[#F5EBDD]/35 focus:border-gold/80 focus:outline-none"
        />
        <label
          className={`btn-gold !px-3 !py-2 !text-xs cursor-pointer ${r2Uploading ? 'opacity-50 pointer-events-none' : ''}`}
        >
          {r2Uploading ? `Uploading ${r2Progress}%` : r2Record ? 'Replace R2' : 'Upload to R2'}
          <input
            type="file"
            className="hidden"
            accept={fileAccept}
            disabled={r2Uploading}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleR2Upload(f, Boolean(r2Record));
              e.target.value = '';
            }}
          />
        </label>
        {r2Uploading && (
          <button
            type="button"
            onClick={handleCancelUpload}
            className="btn-ghost !px-3 !py-2 !text-xs !border-red-400/50 !text-red-300"
          >
            Cancel
          </button>
        )}
        {!r2Uploading && (url || r2Record) && (
          <button
            type="button"
            onClick={() => void handleDeleteMedia()}
            className="btn-ghost !px-3 !py-2 !text-xs !border-red-400/50 !text-red-300"
          >
            Delete
          </button>
        )}
      </div>

      {r2Uploading && (
        <div className="space-y-1">
          <div className="w-full h-1.5 bg-black/60 border border-gold/30 overflow-hidden rounded-sm">
            <div
              className="h-full bg-gradient-to-r from-[#D4A63D] to-[#F3CD75] transition-all duration-150"
              style={{ width: `${r2Progress}%` }}
            />
          </div>
          <p className="text-[10px] uppercase tracking-[0.2em] text-[#F3CD75]">
            Uploading directly to Cloudflare R2… {r2Progress}%
          </p>
        </div>
      )}

      {r2Status.kind === 'error' && (
        <div className="border border-red-400/50 bg-red-950/40 px-3 py-2 text-xs text-red-200 rounded-sm">
          {r2Status.message}
        </div>
      )}
      {r2Status.kind === 'success' && (
        <div className="border border-gold/45 bg-gold/10 px-3 py-2 text-xs text-[#F3CD75] rounded-sm flex flex-wrap items-center justify-between gap-2">
          <span>{r2Status.message}</span>
          {r2Record && (
            <span className="text-[10px] uppercase tracking-[0.18em] text-[#F5EBDD]/80">
              {r2Record.mime_type} ·{' '}
              {r2Record.size_bytes ? formatBytes(r2Record.size_bytes) : ''} · {r2Record.status}
            </span>
          )}
        </div>
      )}

      {supportsSocialEmbed && embedState.status === 'checking' && (
        <p className="text-[11px] text-[#F3CD75]/80">Validating embed URL…</p>
      )}

      {supportsSocialEmbed && embedState.status === 'invalid' && (
        <div className="border border-red-400/50 bg-red-950/40 px-3 py-2 text-xs text-red-200 rounded-sm">
          {embedState.message}
        </div>
      )}

      {supportsSocialEmbed && embedState.status === 'valid' && (
        <div className="border border-gold/40 bg-black/45 p-3 space-y-2.5 rounded-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="space-y-0.5">
              <span className="text-[#F3CD75] font-medium uppercase tracking-[0.2em] block">
                ✓ {embedState.embed.embedMetadata.providerLabel} detected (
                {embedState.embed.aspectRatio})
              </span>
              <span className="text-[#F5EBDD]/65 text-[10px] block">
                {embedState.validatedBy === 'backend'
                  ? 'Verified by backend API · Official embed (not copied to R2)'
                  : embedState.validatedBy === 'client-instant'
                    ? 'Format verified · Confirming with backend API…'
                    : 'Validated locally · Official embed (not copied to R2)'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowEmbedPreview((v) => !v)}
              className="btn-ghost !py-1 !px-3 !text-[10px] uppercase tracking-[0.18em]"
            >
              {showEmbedPreview ? 'Hide Embed Preview' : 'Preview Embed'}
            </button>
          </div>
          {showEmbedPreview && (
            <EmbeddedMediaPlayer
              url={embedState.embed.sourceUrl}
              title={`${label} Preview`}
              compact
            />
          )}
        </div>
      )}

      {previewUrl && isPreviewImage && embedState.status === 'idle' && (
        <div className="border border-gold/30 bg-black/40 p-2 inline-flex items-center gap-3 rounded-sm">
          <img
            src={previewUrl}
            alt={`${label} preview`}
            loading="lazy"
            decoding="async"
            className="h-16 w-24 object-cover border border-gold/30 bg-black rounded-sm"
          />
          <div className="text-[11px] text-[#F5EBDD]/80 space-y-0.5">
            <p className="text-[#F3CD75] uppercase tracking-[0.18em] text-[10px]">
              {r2Record ? `Cloudflare R2 · ${r2Record.status}` : 'Saved Media'}
            </p>
            <a
              href={previewUrl}
              target="_blank"
              rel="noreferrer"
              className="text-[10px] text-gold/80 underline"
            >
              Open full image
            </a>
          </div>
        </div>
      )}

      {previewUrl && isPreviewDirectVideo && (
        <div className="border border-gold/30 bg-black/40 p-2.5 rounded-sm space-y-2 max-w-md">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="text-[#F3CD75] uppercase tracking-[0.18em] text-[10px]">
              Direct R2 Video Attached
            </span>
            <button
              type="button"
              onClick={() => setShowDirectVideoPreview((v) => !v)}
              className="btn-ghost !py-1 !px-2.5 !text-[10px] uppercase tracking-[0.16em]"
            >
              {showDirectVideoPreview ? 'Hide Preview' : 'Preview Video'}
            </button>
          </div>
          {showDirectVideoPreview && (
            <EmbeddedMediaPlayer url={previewUrl} title={`${label} Preview`} compact />
          )}
        </div>
      )}
    </div>
  );
});

export function AdminDashboard({ onExit }: { onExit: () => void }) {
  const [authState, setAuthState] = useState<'checking' | 'unauthenticated' | 'authenticated'>(
    'checking',
  );
  const [admin, setAdmin] = useState<AuthenticatedAdmin | null>(null);
  const [sessionInfo, setSessionInfo] = useState<AdminSessionInfo | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  const [tab, setTab] = useState<Tab>('contact');
  const [data, setData] = useState<AdminDashboardSnapshot>(EMPTY_SNAPSHOT);
  const [loadingData, setLoadingData] = useState(false);
  const [schemaNotice, setSchemaNotice] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Search & pagination state for growing lists (debounced)
  const [projectSearch, setProjectSearch] = useState('');
  const [projectPage, setProjectPage] = useState(1);
  const [achievementSearch, setAchievementSearch] = useState('');
  const [achievementPage, setAchievementPage] = useState(1);
  const [mediaSearch, setMediaSearch] = useState('');
  const [mediaPage, setMediaPage] = useState(1);

  const debouncedProjectSearch = useDebouncedValue(projectSearch, 200);
  const debouncedAchievementSearch = useDebouncedValue(achievementSearch, 200);
  const debouncedMediaSearch = useDebouncedValue(mediaSearch, 200);

  const flashTimerRef = useRef<number | null>(null);
  const busyActionRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
        flashTimerRef.current = null;
      }
    };
  }, []);

  const flash = useCallback((msg: string) => {
    setNotice(msg);
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    flashTimerRef.current = window.setTimeout(() => {
      setNotice((curr) => (curr === msg ? null : curr));
      flashTimerRef.current = null;
    }, 5500);
  }, []);

  const runWithSubmitLock = useCallback(
    async (actionKey: string, task: () => Promise<void>) => {
      if (busyActionRef.current === actionKey) return;
      busyActionRef.current = actionKey;
      setBusyAction(actionKey);
      try {
        await task();
      } finally {
        if (busyActionRef.current === actionKey) {
          busyActionRef.current = null;
          setBusyAction(null);
        }
      }
    },
    [],
  );

  const handleSessionExpired = useCallback(() => {
    setAdmin(null);
    setSessionInfo(null);
    setData(EMPTY_SNAPSHOT);
    setSessionNotice('Your administrator session expired or was revoked. Please sign in again.');
    setAuthState('unauthenticated');
  }, []);

  const handleApiOutcome = useCallback(
    <T,>(res: ApiResult<T>, successMessage?: string): boolean => {
      if (res.sessionExpired) {
        handleSessionExpired();
        return false;
      }
      if (!res.ok) {
        flash(res.message);
        return false;
      }
      if (successMessage) flash(successMessage);
      return true;
    },
    [flash, handleSessionExpired],
  );

  const loadDashboard = useCallback(
    async (options: { notifyPublic?: boolean; force?: boolean } = {}) => {
      setLoadingData(true);
      const res = await fetchAdminDashboard({ force: options.force });
      setLoadingData(false);

      if (res.sessionExpired) {
        handleSessionExpired();
        return;
      }

      if (res.ok && res.data) {
        setSchemaNotice(null);
        setData({
          ...res.data,
          clients: res.data.clients.map((c) => {
            const officialName = normalizeOfficialClientName(c);
            return officialName !== c.name ? { ...c, name: officialName } : c;
          }),
        });
        // Only invalidate & refresh the public portfolio cache after an actual write mutation
        if (options.notifyPublic) {
          emitDataRefresh();
        }
        return;
      }

      if (res.schemaPending) {
        setSchemaNotice(res.message);
        return;
      }

      flash(res.message);
    },
    [flash, handleSessionExpired],
  );

  const reloadAfterMutation = useCallback(
    () => loadDashboard({ notifyPublic: true, force: true }),
    [loadDashboard],
  );

  // Restore valid server-side session on mount / page refresh
  useEffect(() => {
    let cancelled = false;
    void getAdminSession().then((res) => {
      if (cancelled) return;
      if (res.ok && res.data) {
        setAdmin(res.data.admin);
        setSessionInfo(res.data.session);
        setSessionNotice(null);
        setAuthState('authenticated');
        return;
      }
      if (res.schemaPending) {
        setSessionNotice(
          'Neon database schema is pending approval/migration (001_initial_neon_schema.sql).',
        );
      }
      setAuthState('unauthenticated');
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (authState === 'authenticated') {
      void loadDashboard();
    }
  }, [authState, loadDashboard]);

  const handleLogout = async () => {
    await logoutAdmin();
    setAdmin(null);
    setSessionInfo(null);
    setData(EMPTY_SNAPSHOT);
    setSessionNotice('You have been signed out securely.');
    setAuthState('unauthenticated');
  };

  // Contact details draft (Container 07)
  const [contactDraft, setContactDraft] = useState({
    contact_name: 'Hardik Sharda',
    phone: '',
    email: '',
    whatsapp_url: '',
  });

  useEffect(() => {
    if (data.contactDetails) {
      setContactDraft({
        contact_name: data.contactDetails.contact_name,
        phone: data.contactDetails.phone,
        email: data.contactDetails.email,
        whatsapp_url: data.contactDetails.whatsapp_url ?? '',
      });
    }
  }, [data.contactDetails]);

  // Clients, private journeys & public highlights drafts
  const [newClient, setNewClient] = useState({ name: '', slug: '', industry: '', onboarding: '' });
  const [clientJourneyDraft, setClientJourneyDraft] = useState<Record<string, string>>({});
  const [newHighlight, setNewHighlight] = useState({
    client_id: '',
    client_project_id: '',
    title: '',
    description: '',
    highlight_type: 'milestone' as NeonClientPublicHighlight['highlight_type'],
    display_date: '',
    is_public: false,
    is_published: false,
  });

  // Client Projects drafts
  const [newProject, setNewProject] = useState({
    client_id: '',
    project_name: '',
    project_description: '',
    platform: 'Instagram',
    first_video_url: '',
    video_media_id: null as string | null,
    thumbnail_url: '',
    thumbnail_media_id: null as string | null,
    published_at: new Date().toISOString().slice(0, 10),
    is_published: false,
  });

  const activeClients = useMemo(
    () => data.clients.filter((c) => c.is_active),
    [data.clients],
  );

  const clientNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of data.clients) map.set(c.id, c.name);
    return map;
  }, [data.clients]);

  const filteredProjects = useMemo(() => {
    const q = debouncedProjectSearch.trim().toLowerCase();
    if (!q) return data.clientProjects;
    return data.clientProjects.filter((p) => {
      const cname = clientNameById.get(p.client_id) ?? '';
      return (
        p.project_name.toLowerCase().includes(q) ||
        (p.platform ?? '').toLowerCase().includes(q) ||
        cname.toLowerCase().includes(q)
      );
    });
  }, [data.clientProjects, debouncedProjectSearch, clientNameById]);

  const filteredAchievements = useMemo(() => {
    const q = debouncedAchievementSearch.trim().toLowerCase();
    if (!q) return data.achievements;
    return data.achievements.filter((a) => {
      const cname = a.client_id ? (clientNameById.get(a.client_id) ?? '') : '';
      return (
        a.title.toLowerCase().includes(q) ||
        (a.campaign_name ?? '').toLowerCase().includes(q) ||
        (a.platform ?? '').toLowerCase().includes(q) ||
        cname.toLowerCase().includes(q)
      );
    });
  }, [data.achievements, debouncedAchievementSearch, clientNameById]);

  const filteredMediaAssets = useMemo(() => {
    const q = debouncedMediaSearch.trim().toLowerCase();
    if (!q) return data.mediaAssets;
    return data.mediaAssets.filter((m) =>
      `${m.title ?? ''} ${m.original_filename ?? ''} ${m.category} ${m.source_type} ${m.provider} ${m.status}`
        .toLowerCase()
        .includes(q),
    );
  }, [data.mediaAssets, debouncedMediaSearch]);

  const projectTotalPages = Math.max(1, Math.ceil(filteredProjects.length / ADMIN_LIST_PAGE_SIZE));
  const safeProjectPage = Math.min(projectPage, projectTotalPages);
  const visibleProjects = useMemo(
    () =>
      filteredProjects.slice(
        (safeProjectPage - 1) * ADMIN_LIST_PAGE_SIZE,
        safeProjectPage * ADMIN_LIST_PAGE_SIZE,
      ),
    [filteredProjects, safeProjectPage],
  );

  const achievementTotalPages = Math.max(
    1,
    Math.ceil(filteredAchievements.length / ADMIN_LIST_PAGE_SIZE),
  );
  const safeAchievementPage = Math.min(achievementPage, achievementTotalPages);
  const visibleAchievements = useMemo(
    () =>
      filteredAchievements.slice(
        (safeAchievementPage - 1) * ADMIN_LIST_PAGE_SIZE,
        safeAchievementPage * ADMIN_LIST_PAGE_SIZE,
      ),
    [filteredAchievements, safeAchievementPage],
  );

  const mediaTotalPages = Math.max(1, Math.ceil(filteredMediaAssets.length / ADMIN_LIST_PAGE_SIZE));
  const safeMediaPage = Math.min(mediaPage, mediaTotalPages);
  const visibleMediaAssets = useMemo(
    () =>
      filteredMediaAssets.slice(
        (safeMediaPage - 1) * ADMIN_LIST_PAGE_SIZE,
        safeMediaPage * ADMIN_LIST_PAGE_SIZE,
      ),
    [filteredMediaAssets, safeMediaPage],
  );

  useEffect(() => {
    const active = data.clients.filter((c) => c.is_active);
    const validClientIds = new Set(active.map((c) => c.id));
    if (!newProject.client_id || !validClientIds.has(newProject.client_id)) {
      const nextClientId = active[0]?.id ?? '';
      if (newProject.client_id !== nextClientId) {
        setNewProject((p) => ({ ...p, client_id: nextClientId }));
      }
    }
    if (!newHighlight.client_id || !validClientIds.has(newHighlight.client_id)) {
      const nextHighlightClientId = active[0]?.id ?? '';
      if (newHighlight.client_id !== nextHighlightClientId) {
        setNewHighlight((h) => ({ ...h, client_id: nextHighlightClientId }));
      }
    }
  }, [data.clients, newProject.client_id, newHighlight.client_id]);

  // Reels drafts
  const [newReel, setNewReel] = useState({
    title: '',
    description: '',
    project_reference: '',
    project_id: '',
    video_url: '',
    video_media_id: null as string | null,
    thumbnail_url: '',
    thumbnail_media_id: null as string | null,
  });

  // Achievements drafts
  const [newVideoMode, setNewVideoMode] = useState<AchievementMediaSourceMode>('r2_native');
  const [newVideo, setNewVideo] = useState({
    client_id: '',
    campaign_name: '',
    title: '',
    platform: 'Instagram',
    video_url: '',
    video_media_id: null as string | null,
    thumbnail_url: '',
    thumbnail_media_id: null as string | null,
    total_views: 0,
    reach: 0,
    is_published: false,
  });

  // Social Links drafts
  const [newSocial, setNewSocial] = useState({ platform: '', label: '', url: '' });

  // Standalone Media Embed creator inside Media & R2 tab
  const [newEmbed, setNewEmbed] = useState({
    url: '',
    title: '',
    category: 'growth-reels' as MediaCategory,
    visibility: 'private' as 'public' | 'private',
    status: 'draft' as 'draft' | 'published',
  });

  // Gate 1: Verifying existing cookie session
  if (authState === 'checking') {
    return (
      <div className="min-h-screen bg-[#0a0203] text-[#F5EBDD] flex items-center justify-center p-6">
        <div className="panel px-8 py-6 text-center space-y-2">
          <p className="text-[10px] uppercase tracking-[0.35em] text-gold/80">SALASAR STUDIO</p>
          <p className="font-display text-xl text-gold">Verifying Administrator Session…</p>
        </div>
      </div>
    );
  }

  // Gate 2: Unauthenticated -> redirect to AdminLoginGate (zero protected data rendered)
  if (authState !== 'authenticated' || !admin) {
    return (
      <AdminLoginGate
        sessionNotice={sessionNotice}
        onAuthenticated={(authedAdmin, session) => {
          setAdmin(authedAdmin);
          setSessionInfo(session);
          setSessionNotice(null);
          setAuthState('authenticated');
        }}
        onExit={onExit}
      />
    );
  }

  const saveContact = async (e: FormEvent) => {
    e.preventDefault();
    await runWithSubmitLock('save-contact', async () => {
      const res = await saveContactDetailsApi({
        contactName: contactDraft.contact_name.trim() || 'Hardik Sharda',
        phone: contactDraft.phone.trim(),
        email: contactDraft.email.trim(),
        whatsappUrl: contactDraft.whatsapp_url.trim() || null,
      });
      if (handleApiOutcome(res, 'Contact details saved to Neon.')) {
        await reloadAfterMutation();
      }
    });
  };

  const saveClientJourney = async (clientId: string) => {
    const raw = clientJourneyDraft[clientId];
    if (!raw?.trim()) return flash('Enter JSON journey data before saving.');
    try {
      const payload = JSON.parse(raw) as {
        onboarding_date?: string;
        first_project_video_url?: string;
        video_thumbnail_url?: string;
        social_stats?: Record<string, string | number>;
        timelines?: { title: string; milestone_date?: string; description?: string }[];
      };
      const res = await saveClientPrivateApi(clientId, {
        profile: {
          onboardingDate: payload.onboarding_date || null,
          firstProjectVideoUrl: payload.first_project_video_url || null,
          videoThumbnailUrl: payload.video_thumbnail_url || null,
          socialStats: payload.social_stats ?? {},
        },
        timelines: Array.isArray(payload.timelines)
          ? payload.timelines.map((t, idx) => ({
              title: t.title,
              milestoneDate: t.milestone_date || null,
              description: t.description || null,
              displayOrder: idx,
            }))
          : null,
      });
      if (handleApiOutcome(res, 'Private client profile & timeline saved to Neon.')) {
        setClientJourneyDraft((c) => ({ ...c, [clientId]: '' }));
        await reloadAfterMutation();
      }
    } catch (err) {
      flash(`Invalid JSON: ${err instanceof Error ? err.message : 'Check syntax.'}`);
    }
  };

  const handleAddClient = async (e: FormEvent) => {
    e.preventDefault();
    if (!newClient.name.trim()) return flash('Client name is required.');
    await runWithSubmitLock('add-client', async () => {
      const res = await createClientApi({
        name: newClient.name.trim(),
        slug: newClient.slug.trim() || undefined,
        industry: newClient.industry.trim() || null,
        onboardingDate: newClient.onboarding || null,
      });
      if (handleApiOutcome(res, 'Client and private profile created in Neon.')) {
        setNewClient({ name: '', slug: '', industry: '', onboarding: '' });
        await reloadAfterMutation();
      }
    });
  };

  return (
    <div className="min-h-screen bg-[#0a0203] text-[#F5EBDD]">
      <header className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-gold/25 bg-black/60">
        <div>
          <p className="text-[10px] uppercase tracking-[0.35em] text-gold/80">
            Studio Admin · {admin.fullName} ({admin.role})
          </p>
          <h1 className="font-display text-2xl text-gold">SALASAR STUDIO Manager</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {notice && (
            <p className="text-xs text-[#F3CD75] bg-gold/15 border border-gold/40 px-3 py-1.5 max-w-md">
              {notice}
            </p>
          )}
          <button
            type="button"
            onClick={() => void loadDashboard({ force: true })}
            disabled={loadingData}
            className="btn-ghost !py-2 !px-3 !text-xs"
          >
            {loadingData ? 'Syncing…' : 'Refresh'}
          </button>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="btn-ghost !py-2 !px-3 !text-xs !border-red-400/50 !text-red-200"
          >
            Sign Out
          </button>
          <button type="button" onClick={onExit} className="btn-ghost !py-2 !px-4 !text-xs">
            Back to portfolio
          </button>
        </div>
      </header>

      <div className="px-6 py-2.5 bg-[#4A0D16]/60 border-b border-gold/25 text-xs text-[#F5EBDD]/85 flex flex-wrap items-center justify-between gap-2">
        <span>
          <strong className="text-gold">Neon PostgreSQL + Cloudflare R2 Mode:</strong> Authenticated
          as <code className="text-[#F3CD75]">{admin.email}</code>. All edits persist directly to
          Neon via server-side parameterized queries and R2 uploads store in{' '}
          <code className="text-[#F3CD75]">salasar-studio-assets</code>.
          {sessionInfo?.expiresAt ? ` Session expires ${new Date(sessionInfo.expiresAt).toLocaleString()}.` : ''}
        </span>
      </div>

      {schemaNotice && (
        <div className="px-6 py-3 bg-red-950/60 border-b border-red-400/40 text-xs text-red-200">
          {schemaNotice}
        </div>
      )}

      <nav
        className="flex gap-1 px-6 pt-4 overflow-x-auto no-scrollbar border-b border-gold/15"
        aria-label="Admin sections"
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 text-xs uppercase tracking-widest whitespace-nowrap border-b-2 transition-colors ${
              tab === t.id
                ? 'border-gold text-gold'
                : 'border-transparent text-[#F5EBDD]/65 hover:text-[#F5EBDD]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </nav>

      <main className="max-w-4xl mx-auto p-6 space-y-6">
        {/* ==================== CONTACT DETAILS (Container 07) ==================== */}
        {tab === 'contact' && (
          <form onSubmit={saveContact} className="panel p-6 space-y-4">
            <div>
              <h2 className="font-display text-xl text-gold">Contact details (Container 07)</h2>
              <p className="text-xs text-[#F5EBDD]/65 mt-1">
                Containers 01 (The Studio), 02 (Work &amp; Services), and 04 (Our Process) are
                finalized static frontend modules and operate independently of Neon.
              </p>
            </div>
            <Field
              label="Contact name"
              value={contactDraft.contact_name}
              onChange={(v) => setContactDraft((c) => ({ ...c, contact_name: v }))}
            />
            <Field
              label="Phone number"
              value={contactDraft.phone}
              onChange={(v) => setContactDraft((c) => ({ ...c, phone: v }))}
            />
            <Field
              label="Email address"
              type="email"
              value={contactDraft.email}
              onChange={(v) => setContactDraft((c) => ({ ...c, email: v }))}
            />
            <Field
              label="WhatsApp URL (optional)"
              value={contactDraft.whatsapp_url}
              placeholder="https://wa.me/91..."
              onChange={(v) => setContactDraft((c) => ({ ...c, whatsapp_url: v }))}
            />
            <button type="submit" disabled={busyAction === 'save-contact'} className="btn-gold">
              {busyAction === 'save-contact' ? 'Saving…' : 'Save contact details'}
            </button>
          </form>
        )}

        {/* ==================== MAIN PAGE APPEARANCE ==================== */}
        {tab === 'appearance' && (
          <Suspense
            fallback={
              <section className="panel p-6 text-xs text-gold/80 uppercase tracking-[0.25em]">
                Loading Main Page Appearance manager…
              </section>
            }
          >
            <AdminAppearanceSection onFlash={flash} onUnauthorized={handleSessionExpired} />
          </Suspense>
        )}

        {/* ==================== CLIENTS, PRIVATE PROFILES & PUBLIC HIGHLIGHTS ==================== */}
        {tab === 'clients' && (
          <>
            <section className="panel p-6">
              <h2 className="font-display text-xl text-gold mb-4">
                Add a client ({data.clients.length} in Neon)
              </h2>
              <form onSubmit={handleAddClient} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field
                  label="Client name"
                  value={newClient.name}
                  onChange={(v) => setNewClient((c) => ({ ...c, name: v }))}
                />
                <Field
                  label="Industry (optional)"
                  value={newClient.industry}
                  onChange={(v) => setNewClient((c) => ({ ...c, industry: v }))}
                />
                <Field
                  label="Custom slug (optional)"
                  value={newClient.slug}
                  onChange={(v) => setNewClient((c) => ({ ...c, slug: v }))}
                />
                <Field
                  label="Onboarding date (Private)"
                  type="date"
                  value={newClient.onboarding}
                  onChange={(v) => setNewClient((c) => ({ ...c, onboarding: v }))}
                />
                <div className="sm:col-span-2">
                  <button type="submit" className="btn-gold">
                    Add client
                  </button>
                </div>
              </form>
            </section>

            {data.clients.map((c) => {
              const existingProfile = data.clientProfiles.find((p) => p.client_id === c.id);
              const existingTimelines = data.projectTimelines.filter((t) => t.client_id === c.id);
              return (
                <ClientCardEditor
                  key={c.id}
                  client={c}
                  existingProfile={existingProfile ?? null}
                  existingTimelines={existingTimelines}
                  journeyDraft={clientJourneyDraft[c.id]}
                  onJourneyDraftChange={(val) =>
                    setClientJourneyDraft((d) => ({ ...d, [c.id]: val }))
                  }
                  onSaveJourney={() => void saveClientJourney(c.id)}
                  onOutcome={handleApiOutcome}
                  onReload={reloadAfterMutation}
                  onFlash={flash}
                  onUnauthorized={handleSessionExpired}
                />
              );
            })}

            {/* Curated Container 05 Public Client Highlights (Explicitly separated from private profiles/timelines) */}
            <section className="panel p-6 space-y-4">
              <div>
                <h2 className="font-display text-xl text-gold">
                  Public Client Highlights — Container 05 ({data.clientPublicHighlights.length})
                </h2>
                <p className="text-xs text-[#F5EBDD]/70 mt-1">
                  Only highlights marked both <strong>Public</strong> and <strong>Published</strong>{' '}
                  appear in the public portfolio. Private client onboarding dates, social stats, and
                  internal timelines are never copied here automatically.
                </p>
              </div>

              <div className="border-b border-gold/20 pb-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block">
                    <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
                      Client
                    </span>
                    <select
                      value={newHighlight.client_id}
                      onChange={(e) =>
                        setNewHighlight((h) => ({ ...h, client_id: e.target.value }))
                      }
                      className="w-full bg-black/60 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD]"
                    >
                      <option value="">Select client</option>
                      {data.clients.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Field
                    label="Highlight title"
                    value={newHighlight.title}
                    onChange={(v) => setNewHighlight((h) => ({ ...h, title: v }))}
                  />
                  <label className="block">
                    <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
                      Highlight type
                    </span>
                    <select
                      value={newHighlight.highlight_type}
                      onChange={(e) =>
                        setNewHighlight((h) => ({
                          ...h,
                          highlight_type: e.target
                            .value as NeonClientPublicHighlight['highlight_type'],
                        }))
                      }
                      className="w-full bg-black/60 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD]"
                    >
                      <option value="milestone">Milestone</option>
                      <option value="campaign">Campaign</option>
                      <option value="reel">Reel</option>
                      <option value="case_study">Case Study</option>
                      <option value="launch">Launch</option>
                      <option value="award">Award</option>
                      <option value="other">Other</option>
                    </select>
                  </label>
                  <Field
                    label="Display date (optional)"
                    type="date"
                    value={newHighlight.display_date}
                    onChange={(v) => setNewHighlight((h) => ({ ...h, display_date: v }))}
                  />
                </div>
                <Field
                  label="Curated public description"
                  value={newHighlight.description}
                  onChange={(v) => setNewHighlight((h) => ({ ...h, description: v }))}
                />
                <div className="flex flex-wrap gap-4 text-xs">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={newHighlight.is_public}
                      onChange={(e) =>
                        setNewHighlight((h) => ({ ...h, is_public: e.target.checked }))
                      }
                      className="accent-[#F5C52E]"
                    />
                    Approved as Public
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={newHighlight.is_published}
                      onChange={(e) =>
                        setNewHighlight((h) => ({ ...h, is_published: e.target.checked }))
                      }
                      className="accent-[#F5C52E]"
                    />
                    Published
                  </label>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    if (!newHighlight.client_id || !newHighlight.title.trim()) {
                      return flash('Client and highlight title are required.');
                    }
                    const res = await createClientHighlightApi({
                      clientId: newHighlight.client_id,
                      title: newHighlight.title.trim(),
                      description: newHighlight.description.trim() || null,
                      highlightType: newHighlight.highlight_type,
                      displayDate: newHighlight.display_date || null,
                      displayOrder: data.clientPublicHighlights.length + 1,
                      isPublic: newHighlight.is_public,
                      isPublished: newHighlight.is_published,
                    });
                    if (handleApiOutcome(res, 'Public highlight saved to Neon.')) {
                      setNewHighlight((h) => ({
                        ...h,
                        title: '',
                        description: '',
                        display_date: '',
                        is_public: false,
                        is_published: false,
                      }));
                      await reloadAfterMutation();
                    }
                  }}
                  className="btn-gold !py-2 !px-4 !text-xs"
                >
                  Add public highlight
                </button>
              </div>

              <div className="space-y-2">
                {data.clientPublicHighlights.map((hl) => (
                  <div
                    key={hl.id}
                    className="border border-gold/25 bg-black/35 p-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="text-xs space-y-0.5">
                      <p className="text-[#F5EBDD] font-medium">
                        {hl.title}{' '}
                        <span className="text-gold/80 uppercase text-[10px]">
                          ({hl.highlight_type})
                        </span>
                      </p>
                      <p className="text-[#F5EBDD]/60">
                        {data.clients.find((c) => c.id === hl.client_id)?.name ?? hl.client_id} ·{' '}
                        {hl.is_public ? 'Public' : 'Private'} ·{' '}
                        {hl.is_published ? 'Published' : 'Draft'}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const nextState = !(hl.is_public && hl.is_published);
                          const res = await updateClientHighlightApi(hl.id, {
                            isPublic: nextState,
                            isPublished: nextState,
                          });
                          if (
                            handleApiOutcome(
                              res,
                              nextState
                                ? 'Highlight published to Container 05.'
                                : 'Highlight unpublished.',
                            )
                          ) {
                            await reloadAfterMutation();
                          }
                        }}
                        className="btn-gold !py-1 !px-3 !text-[10px]"
                      >
                        {hl.is_public && hl.is_published ? 'Unpublish' : 'Publish Publicly'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!window.confirm(`Delete highlight "${hl.title}"?`)) return;
                          const res = await deleteClientHighlightApi(hl.id);
                          if (handleApiOutcome(res, 'Public highlight deleted.')) {
                            await reloadAfterMutation();
                          }
                        }}
                        className="btn-ghost !py-1 !px-3 !text-[10px] !border-red-400/50 !text-red-300"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}

        {/* ==================== CLIENT PROJECTS ==================== */}
        {tab === 'projects' && (
          <section className="panel p-6 space-y-5">
            <h2 className="font-display text-xl text-gold">
              Client projects ({data.clientProjects.length})
            </h2>
            <div className="border-b border-gold/20 pb-5 space-y-3">
              <h3 className="text-xs uppercase tracking-widest text-gold/80">Add client project</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* 1. Client — dynamically populated from actual active Neon client records */}
                <label className="block">
                  <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
                    Client
                  </span>
                  <select
                    aria-label="Client"
                    value={newProject.client_id}
                    onChange={(e) => setNewProject((p) => ({ ...p, client_id: e.target.value }))}
                    className="w-full bg-black/60 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD] focus:border-gold/80 focus:outline-none"
                  >
                    <option value="">
                      {activeClients.length > 0
                        ? 'Select client'
                        : 'No active clients in Neon yet — add one in Clients tab'}
                    </option>
                    {activeClients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>

                {/* 2. Platform — supported platforms (Instagram, YouTube, etc.), separate from Client */}
                <label className="block">
                  <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
                    Platform
                  </span>
                  <select
                    aria-label="Platform"
                    value={newProject.platform}
                    onChange={(e) => setNewProject((p) => ({ ...p, platform: e.target.value }))}
                    className="w-full bg-black/60 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD] focus:border-gold/80 focus:outline-none"
                  >
                    <option value="">Select platform (optional)</option>
                    {getPlatformSelectOptions(newProject.platform).map((plat) => (
                      <option key={plat} value={plat}>
                        {plat}
                      </option>
                    ))}
                  </select>
                </label>

                {/* 3. Project Name */}
                <Field
                  label="Project Name"
                  value={newProject.project_name}
                  onChange={(v) => setNewProject((p) => ({ ...p, project_name: v }))}
                />

                {/* 4. Published Date */}
                <Field
                  label="Published Date"
                  type="date"
                  value={newProject.published_at}
                  onChange={(v) => setNewProject((p) => ({ ...p, published_at: v }))}
                />
              </div>

              {/* 5. Description */}
              <Field
                label="Description"
                value={newProject.project_description}
                onChange={(v) => setNewProject((p) => ({ ...p, project_description: v }))}
              />

              {/* 6. Project Video — platform URL (Instagram / YouTube) or Cloudflare R2 upload */}
              <UploadField
                label="Project Video (Platform URL or Cloudflare R2 upload)"
                category="client-projects"
                url={newProject.first_video_url}
                onChange={(v) => setNewProject((p) => ({ ...p, first_video_url: v }))}
                onMediaAssetChange={(id) => setNewProject((p) => ({ ...p, video_media_id: id }))}
                onFlash={flash}
                onUnauthorized={handleSessionExpired}
              />

              {/* 7. Project Thumbnail — image URL or Cloudflare R2 upload */}
              <UploadField
                label="Project Thumbnail (Image URL or Cloudflare R2 upload)"
                category="thumbnails"
                url={newProject.thumbnail_url}
                onChange={(v) => setNewProject((p) => ({ ...p, thumbnail_url: v }))}
                onMediaAssetChange={(id) =>
                  setNewProject((p) => ({ ...p, thumbnail_media_id: id }))
                }
                onFlash={flash}
                onUnauthorized={handleSessionExpired}
              />

              {/* 8. Publication Status */}
              <label className="block max-w-xs">
                <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
                  Publication Status
                </span>
                <select
                  aria-label="Publication Status"
                  value={newProject.is_published ? 'published' : 'draft'}
                  onChange={(e) =>
                    setNewProject((p) => ({ ...p, is_published: e.target.value === 'published' }))
                  }
                  className="w-full bg-black/60 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD] focus:border-gold/80 focus:outline-none"
                >
                  <option value="draft">Draft (Hidden from public portfolio)</option>
                  <option value="published">Published (Visible in public portfolio)</option>
                </select>
              </label>

              <button
                type="button"
                disabled={busyAction === 'add-project'}
                onClick={() =>
                  void runWithSubmitLock('add-project', async () => {
                    const selectedClient = activeClients.find((c) => c.id === newProject.client_id);
                    if (!selectedClient) {
                      return flash(
                        'Select a valid client record from Neon before adding a project.',
                      );
                    }
                    if (!newProject.project_name.trim()) {
                      return flash('Project name is required.');
                    }
                    const prepared = await prepareAndSyncMediaUrl(
                      newProject.first_video_url,
                      'client-projects',
                      newProject.project_name.trim(),
                      newProject.is_published,
                      flash,
                      handleSessionExpired,
                      newProject.video_media_id,
                      data.mediaAssets,
                    );
                    if (!prepared.ok) return;
                    const res = await createClientProjectApi({
                      clientId: selectedClient.id,
                      projectName: newProject.project_name.trim(),
                      projectDescription: newProject.project_description.trim() || null,
                      platform: newProject.platform.trim() || null,
                      firstVideoUrl: prepared.normalizedUrl,
                      videoMediaId: prepared.mediaAssetId ?? newProject.video_media_id ?? null,
                      thumbnailUrl: newProject.thumbnail_url.trim() || null,
                      thumbnailMediaId: newProject.thumbnail_media_id ?? null,
                      publishedAt: newProject.published_at || null,
                      isPublished: newProject.is_published,
                    });
                    if (handleApiOutcome(res, 'Client project saved to Neon.')) {
                      setNewProject((p) => ({
                        ...p,
                        project_name: '',
                        project_description: '',
                        first_video_url: '',
                        video_media_id: null,
                        thumbnail_url: '',
                        thumbnail_media_id: null,
                        is_published: false,
                      }));
                      await reloadAfterMutation();
                    }
                  })
                }
                className="btn-gold disabled:opacity-50"
              >
                {busyAction === 'add-project' ? 'Saving project…' : 'Add project'}
              </button>
            </div>

            {data.clientProjects.length === 0 ? (
              <p className="text-xs text-[#F5EBDD]/60">No client projects recorded yet.</p>
            ) : (
              <div className="space-y-3">
                <ListPaginationBar
                  search={projectSearch}
                  onSearchChange={(v) => {
                    setProjectSearch(v);
                    setProjectPage(1);
                  }}
                  placeholder="Search client projects by name, client, or platform…"
                  totalFiltered={filteredProjects.length}
                  page={safeProjectPage}
                  totalPages={projectTotalPages}
                  onPageChange={setProjectPage}
                />
                {visibleProjects.map((proj) => (
                  <ClientProjectEditor
                    key={proj.id}
                    project={proj}
                    clients={data.clients}
                    mediaAssets={data.mediaAssets}
                    onOutcome={handleApiOutcome}
                    onReload={reloadAfterMutation}
                    onFlash={flash}
                    onUnauthorized={handleSessionExpired}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {/* ==================== GROWTH REELS ==================== */}
        {tab === 'reels' && (
          <section className="panel p-6 space-y-4">
            <h2 className="font-display text-xl text-gold">
              Behind-the-scenes reels ({data.reels.length})
            </h2>
            {data.reels.map((r) => (
              <ReelEditor
                key={r.id}
                reel={r}
                projects={data.clientProjects}
                mediaAssets={data.mediaAssets}
                onOutcome={handleApiOutcome}
                onReload={reloadAfterMutation}
                onFlash={flash}
                onUnauthorized={handleSessionExpired}
              />
            ))}
            <div className="border-t border-gold/20 pt-4 space-y-3">
              <h3 className="text-sm uppercase tracking-widest text-gold/80">Add reel</h3>
              <Field
                label="Title"
                value={newReel.title}
                onChange={(v) => setNewReel((r) => ({ ...r, title: v }))}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field
                  label="Project reference (optional)"
                  value={newReel.project_reference}
                  onChange={(v) => setNewReel((r) => ({ ...r, project_reference: v }))}
                />
                <label className="block">
                  <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
                    Linked Client Project (optional)
                  </span>
                  <select
                    value={newReel.project_id}
                    onChange={(e) => setNewReel((r) => ({ ...r, project_id: e.target.value }))}
                    className="w-full bg-black/60 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD]"
                  >
                    <option value="">None</option>
                    {data.clientProjects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.project_name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <Field
                label="Description"
                value={newReel.description}
                onChange={(v) => setNewReel((r) => ({ ...r, description: v }))}
              />
              <UploadField
                label="Video (Instagram Reel, YouTube URL, or Cloudflare R2 MP4)"
                category="growth-reels"
                url={newReel.video_url}
                onChange={(v) => setNewReel((r) => ({ ...r, video_url: v }))}
                onMediaAssetChange={(id) => setNewReel((r) => ({ ...r, video_media_id: id }))}
                onFlash={flash}
                onUnauthorized={handleSessionExpired}
              />
              <UploadField
                label="Thumbnail"
                category="thumbnails"
                url={newReel.thumbnail_url}
                onChange={(v) => setNewReel((r) => ({ ...r, thumbnail_url: v }))}
                onMediaAssetChange={(id) =>
                  setNewReel((r) => ({ ...r, thumbnail_media_id: id }))
                }
                onFlash={flash}
                onUnauthorized={handleSessionExpired}
              />
              <button
                type="button"
                onClick={async () => {
                  if (!newReel.title.trim()) return flash('Title is required.');
                  const prepared = await prepareAndSyncMediaUrl(
                    newReel.video_url,
                    'growth-reels',
                    newReel.title.trim(),
                    true,
                    flash,
                    handleSessionExpired,
                  );
                  if (!prepared.ok) return;
                  const res = await createReelApi({
                    title: newReel.title.trim(),
                    description: newReel.description.trim() || null,
                    projectReference: newReel.project_reference.trim() || null,
                    projectId: newReel.project_id || null,
                    videoUrl: prepared.normalizedUrl,
                    videoMediaId: prepared.mediaAssetId ?? newReel.video_media_id ?? null,
                    thumbnailUrl: newReel.thumbnail_url.trim() || null,
                    thumbnailMediaId: newReel.thumbnail_media_id ?? null,
                    displayOrder: data.reels.length + 1,
                    isActive: true,
                  });
                  if (handleApiOutcome(res, 'Growth reel saved to Neon.')) {
                    setNewReel({
                      title: '',
                      description: '',
                      project_reference: '',
                      project_id: '',
                      video_url: '',
                      video_media_id: null,
                      thumbnail_url: '',
                      thumbnail_media_id: null,
                    });
                    await reloadAfterMutation();
                  }
                }}
                className="btn-gold"
              >
                Add reel
              </button>
            </div>
          </section>
        )}

        {/* ==================== METRICS & DASHBOARD ANALYTICS (Container 06) ==================== */}
        {tab === 'metrics' && (
          <Suspense
            fallback={
              <section className="panel p-6 text-xs text-gold/80 uppercase tracking-[0.25em]">
                Loading Dashboard Analytics Manager…
              </section>
            }
          >
            <AdminDashboardAnalyticsSection
              data={data}
              onOutcome={handleApiOutcome}
              onReload={reloadAfterMutation}
              onFlash={flash}
            />
          </Suspense>
        )}

        {/* ==================== ACHIEVEMENTS ==================== */}
        {tab === 'achievements' && (
          <section className="panel p-6 space-y-4">
            <h2 className="font-display text-xl text-gold">
              Achievement videos ({data.achievements.length})
            </h2>
            <p className="text-xs text-[#F5EBDD]/65">
              The portfolio displays the three highest-viewed published videos automatically.
            </p>
            {data.achievements.length > 0 && (
              <ListPaginationBar
                search={achievementSearch}
                onSearchChange={(v) => {
                  setAchievementSearch(v);
                  setAchievementPage(1);
                }}
                placeholder="Search achievement videos by title, campaign, client, or platform…"
                totalFiltered={filteredAchievements.length}
                page={safeAchievementPage}
                totalPages={achievementTotalPages}
                onPageChange={setAchievementPage}
              />
            )}
            {visibleAchievements.map((v) => (
              <AchievementEditor
                key={v.id}
                video={v}
                clients={data.clients}
                mediaAssets={data.mediaAssets}
                onOutcome={handleApiOutcome}
                onReload={reloadAfterMutation}
                onFlash={flash}
                onUnauthorized={handleSessionExpired}
              />
            ))}
            <div className="border-t border-gold/20 pt-4 space-y-3">
              <h3 className="text-sm uppercase tracking-widest text-gold/80">
                Add achievement video
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field
                  label="Title"
                  value={newVideo.title}
                  onChange={(n) => setNewVideo((x) => ({ ...x, title: n }))}
                />
                <label className="block">
                  <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
                    Client (optional)
                  </span>
                  <select
                    value={newVideo.client_id}
                    onChange={(e) => setNewVideo((x) => ({ ...x, client_id: e.target.value }))}
                    className="w-full bg-black/60 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD]"
                  >
                    <option value="">None</option>
                    {data.clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <Field
                  label="Campaign name (optional)"
                  value={newVideo.campaign_name}
                  onChange={(v) => setNewVideo((x) => ({ ...x, campaign_name: v }))}
                />
                <Field
                  label="Platform (e.g. Instagram)"
                  value={newVideo.platform}
                  onChange={(p) => setNewVideo((x) => ({ ...x, platform: p }))}
                />
                <Field
                  label="Total views"
                  type="number"
                  value={String(newVideo.total_views)}
                  onChange={(n) =>
                    setNewVideo((x) => ({ ...x, total_views: parseInt(n, 10) || 0 }))
                  }
                />
                <Field
                  label="Reach (optional)"
                  type="number"
                  value={String(newVideo.reach)}
                  onChange={(n) => setNewVideo((x) => ({ ...x, reach: parseInt(n, 10) || 0 }))}
                />
              </div>
              <AchievementMediaSourceField
                achievementTitle={newVideo.title}
                videoUrl={newVideo.video_url}
                videoMediaId={newVideo.video_media_id}
                thumbnailUrl={newVideo.thumbnail_url}
                mediaAssets={data.mediaAssets}
                mode={newVideoMode}
                onModeChange={setNewVideoMode}
                onVideoUrlChange={(v) => setNewVideo((x) => ({ ...x, video_url: v }))}
                onVideoMediaIdChange={(id) =>
                  setNewVideo((x) => ({ ...x, video_media_id: id }))
                }
                onFlash={flash}
                onUnauthorized={handleSessionExpired}
              />
              <UploadField
                label="Thumbnail (Separate Image Upload)"
                category="thumbnails"
                url={newVideo.thumbnail_url}
                onChange={(v) => setNewVideo((x) => ({ ...x, thumbnail_url: v }))}
                onMediaAssetChange={(id) =>
                  setNewVideo((x) => ({ ...x, thumbnail_media_id: id }))
                }
                onFlash={flash}
                onUnauthorized={handleSessionExpired}
              />
              <label className="flex items-center gap-2 text-sm text-[#F5EBDD]/85">
                <input
                  type="checkbox"
                  checked={newVideo.is_published}
                  onChange={(e) => setNewVideo((x) => ({ ...x, is_published: e.target.checked }))}
                  className="accent-[#F5C52E]"
                />
                Published (visible in portfolio)
              </label>
              <button
                type="button"
                disabled={busyAction === 'add-achievement'}
                onClick={() =>
                  void runWithSubmitLock('add-achievement', async () => {
                    if (!newVideo.title.trim()) return flash('Title is required.');

                    let resolvedVideoUrl: string | null = newVideo.video_url.trim() || null;
                    let resolvedVideoMediaId: string | null = newVideo.video_media_id ?? null;

                    if (newVideoMode === 'r2_native') {
                      if (!resolvedVideoMediaId) {
                        return flash(
                          'Upload an MP4 video to Cloudflare R2 first, or switch to Instagram Embed mode.',
                        );
                      }
                      if (newVideo.is_published) {
                        const r2Meta = data.mediaAssets.find((m) => m.id === resolvedVideoMediaId);
                        if (r2Meta && (r2Meta.visibility !== 'public' || r2Meta.status !== 'published')) {
                          const syncRes = await updateAdminMediaAsset(resolvedVideoMediaId, {
                            visibility: 'public',
                            status: 'published',
                          });
                          if (syncRes.authRequired) {
                            handleSessionExpired();
                            return;
                          }
                        }
                      }
                    } else {
                      const prepared = await prepareAndSyncMediaUrl(
                        newVideo.video_url,
                        'achievements',
                        newVideo.title.trim(),
                        newVideo.is_published,
                        flash,
                        handleSessionExpired,
                        newVideo.video_media_id,
                        data.mediaAssets,
                      );
                      if (!prepared.ok) return;
                      resolvedVideoUrl = prepared.normalizedUrl;
                      resolvedVideoMediaId = prepared.mediaAssetId ?? null;
                    }

                    if (newVideo.is_published && newVideo.thumbnail_media_id) {
                      const thumbMeta = data.mediaAssets.find(
                        (m) => m.id === newVideo.thumbnail_media_id,
                      );
                      if (thumbMeta && (thumbMeta.visibility !== 'public' || thumbMeta.status !== 'published')) {
                        const thumbSync = await updateAdminMediaAsset(newVideo.thumbnail_media_id, {
                          visibility: 'public',
                          status: 'published',
                        });
                        if (thumbSync.authRequired) {
                          handleSessionExpired();
                          return;
                        }
                      }
                    }

                    const res = await createAchievementApi({
                      clientId: newVideo.client_id || null,
                      campaignName: newVideo.campaign_name.trim() || null,
                      title: newVideo.title.trim(),
                      platform: newVideo.platform.trim() || null,
                      totalViews: newVideo.total_views,
                      reach: newVideo.reach > 0 ? newVideo.reach : null,
                      videoUrl: resolvedVideoUrl,
                      videoMediaId: resolvedVideoMediaId,
                      thumbnailUrl: newVideo.thumbnail_url.trim() || null,
                      thumbnailMediaId: newVideo.thumbnail_media_id ?? null,
                      isPublished: newVideo.is_published,
                    });
                    if (handleApiOutcome(res, 'Achievement video saved to Neon.')) {
                      setNewVideoMode('r2_native');
                      setNewVideo({
                        client_id: '',
                        campaign_name: '',
                        title: '',
                        platform: 'Instagram',
                        video_url: '',
                        video_media_id: null,
                        thumbnail_url: '',
                        thumbnail_media_id: null,
                        total_views: 0,
                        reach: 0,
                        is_published: false,
                      });
                      await reloadAfterMutation();
                    }
                  })
                }
                className="btn-gold disabled:opacity-50"
              >
                {busyAction === 'add-achievement' ? 'Saving video…' : 'Add video'}
              </button>
            </div>
          </section>
        )}

        {/* ==================== SOCIAL LINKS ==================== */}
        {tab === 'social' && (
          <section className="panel p-6 space-y-4">
            <h2 className="font-display text-xl text-gold">
              Social media URLs ({data.socialLinks.length})
            </h2>
            {data.socialLinks.map((s) => (
              <SocialLinkRow
                key={s.id}
                link={s}
                onOutcome={handleApiOutcome}
                onReload={reloadAfterMutation}
              />
            ))}
            <div className="border-t border-gold/20 pt-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <Field
                label="New platform key"
                placeholder="linkedin"
                value={newSocial.platform}
                onChange={(v) => setNewSocial((x) => ({ ...x, platform: v }))}
              />
              <Field
                label="Label"
                placeholder="LinkedIn"
                value={newSocial.label}
                onChange={(v) => setNewSocial((x) => ({ ...x, label: v }))}
              />
              <Field
                label="URL"
                placeholder="https://..."
                value={newSocial.url}
                onChange={(v) => setNewSocial((x) => ({ ...x, url: v }))}
              />
              <div className="sm:col-span-3">
                <button
                  type="button"
                  onClick={async () => {
                    const key = newSocial.platform.trim().toLowerCase();
                    if (!key) return flash('Platform key is required.');
                    const res = await createSocialLinkApi({
                      platform: key,
                      label: newSocial.label.trim() || key,
                      url: newSocial.url.trim() || null,
                      displayOrder: data.socialLinks.length + 1,
                      isActive: true,
                    });
                    if (handleApiOutcome(res, 'Social link saved to Neon.')) {
                      setNewSocial({ platform: '', label: '', url: '' });
                      await reloadAfterMutation();
                    }
                  }}
                  className="btn-gold !py-2 !px-4 !text-xs"
                >
                  Add social link
                </button>
              </div>
            </div>
          </section>
        )}

        {/* ==================== MEDIA & CLOUDFLARE R2 MANAGER ==================== */}
        {tab === 'storage' && (
          <div className="space-y-6">
            <section className="panel p-6 space-y-4">
              <h2 className="font-display text-xl text-gold">
                Add Instagram Reel or YouTube Embed
              </h2>
              <p className="text-xs text-[#F5EBDD]/70">
                Social embeds are validated on the backend and stored in Neon as official embed
                records — never downloaded or copied into Cloudflare R2 and never subject to R2
                upload size limits.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field
                  label="Title"
                  value={newEmbed.title}
                  onChange={(v) => setNewEmbed((x) => ({ ...x, title: v }))}
                />
                <label className="block">
                  <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
                    Portfolio section
                  </span>
                  <select
                    value={newEmbed.category}
                    onChange={(e) =>
                      setNewEmbed((x) => ({ ...x, category: e.target.value as MediaCategory }))
                    }
                    className="w-full bg-black/60 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD]"
                  >
                    <option value="growth-reels">Growth Reels</option>
                    <option value="client-projects">Client Projects</option>
                    <option value="achievements">Achievements</option>
                    <option value="public-highlights">Public Client Highlights</option>
                  </select>
                </label>
              </div>
              <UploadField
                label="Instagram Reel or YouTube URL (live preview before saving)"
                category={newEmbed.category}
                url={newEmbed.url}
                onChange={(v) => setNewEmbed((x) => ({ ...x, url: v }))}
                onFlash={flash}
                onUnauthorized={handleSessionExpired}
              />
              <div className="flex flex-wrap gap-4 text-xs">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={newEmbed.visibility === 'public'}
                    onChange={(e) =>
                      setNewEmbed((x) => ({
                        ...x,
                        visibility: e.target.checked ? 'public' : 'private',
                      }))
                    }
                    className="accent-[#F5C52E]"
                  />
                  Public visibility
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={newEmbed.status === 'published'}
                    onChange={(e) =>
                      setNewEmbed((x) => ({
                        ...x,
                        status: e.target.checked ? 'published' : 'draft',
                      }))
                    }
                    className="accent-[#F5C52E]"
                  />
                  Published
                </label>
              </div>
              <button
                type="button"
                onClick={async () => {
                  if (!newEmbed.url.trim()) return flash('Paste an Instagram or YouTube URL first.');
                  const res = await persistEmbedMetadataToNeon({
                    url: newEmbed.url.trim(),
                    category: newEmbed.category,
                    title: newEmbed.title.trim() || null,
                    visibility: newEmbed.visibility,
                    status: newEmbed.status,
                  });
                  if (res.authRequired) return handleSessionExpired();
                  flash(res.message);
                  if (res.persisted) {
                    setNewEmbed({
                      url: '',
                      title: '',
                      category: 'growth-reels',
                      visibility: 'private',
                      status: 'draft',
                    });
                    await reloadAfterMutation();
                  }
                }}
                className="btn-gold !py-2 !px-4 !text-xs"
              >
                Save Embed Record
              </button>
            </section>

            <section className="panel p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-xl text-gold">
                    Neon Media Registry &amp; Cloudflare R2 Assets ({data.mediaAssets.length})
                  </h2>
                  <p className="text-xs text-[#F5EBDD]/70 mt-1">
                    Images max 10 MB · MP4 videos max 100 MB · Official Instagram &amp; YouTube
                    embeds managed separately with draft/published controls.
                  </p>
                </div>
              </div>

              {data.mediaAssets.length === 0 ? (
                <p className="text-xs text-[#F5EBDD]/60">
                  No media assets recorded in Neon yet. Upload images/MP4 files to Cloudflare R2 or
                  add Instagram/YouTube embeds above.
                </p>
              ) : (
                <div className="space-y-3">
                  <ListPaginationBar
                    search={mediaSearch}
                    onSearchChange={(v) => {
                      setMediaSearch(v);
                      setMediaPage(1);
                    }}
                    placeholder="Search media by title, filename, category, provider, or status…"
                    totalFiltered={filteredMediaAssets.length}
                    page={safeMediaPage}
                    totalPages={mediaTotalPages}
                    onPageChange={setMediaPage}
                  />
                  {visibleMediaAssets.map((asset) => (
                    <MediaAssetRow
                      key={asset.id}
                      asset={asset}
                      onFlash={flash}
                      onUnauthorized={handleSessionExpired}
                      onReload={reloadAfterMutation}
                    />
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}

// ============================================================================
// SUB-EDITORS (ALL PERSISTING DIRECTLY TO NEON VIA /api/admin/*)
// ============================================================================

const ClientCardEditor = memo(function ClientCardEditor({
  client,
  existingProfile,
  existingTimelines,
  journeyDraft,
  onJourneyDraftChange,
  onSaveJourney,
  onOutcome,
  onReload,
  onFlash,
  onUnauthorized,
}: {
  client: NeonClient;
  existingProfile: {
    onboarding_date: string | null;
    first_project_video_url: string | null;
    video_thumbnail_url: string | null;
    social_stats: Record<string, string | number>;
  } | null;
  existingTimelines: { title: string; milestone_date: string | null; description: string | null }[];
  journeyDraft?: string;
  onJourneyDraftChange: (v: string) => void;
  onSaveJourney: () => void;
  onOutcome: <T>(res: ApiResult<T>, successMessage?: string) => boolean;
  onReload: () => Promise<void>;
  onFlash: (msg: string) => void;
  onUnauthorized: () => void;
}) {
  const [name, setName] = useState(client.name);
  const [industry, setIndustry] = useState(client.industry ?? '');
  const [logoUrl, setLogoUrl] = useState(client.logo_url ?? '');
  const [logoMediaId, setLogoMediaId] = useState<string | null>(client.logo_media_id ?? null);

  return (
    <section className="panel p-6 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-lg text-gold">{client.name}</h3>
          <span className="text-[10px] uppercase tracking-widest text-[#F5EBDD]/55">
            {client.slug} {client.industry ? `· ${client.industry}` : ''}
          </span>
        </div>
        <button
          type="button"
          onClick={async () => {
            if (!window.confirm(`Delete client "${client.name}" and its private records?`)) return;
            const res = await deleteClientApi(client.id);
            if (onOutcome(res, `Removed ${client.name}.`)) await onReload();
          }}
          className="btn-ghost !py-1.5 !px-3 !text-[10px] !border-red-400/50 !text-red-300"
        >
          Delete Client
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="Client name" value={name} onChange={setName} />
        <Field label="Industry" value={industry} onChange={setIndustry} />
      </div>

      <UploadField
        label="Client logo"
        category="client-logos"
        url={logoUrl}
        onChange={setLogoUrl}
        onMediaAssetChange={setLogoMediaId}
        onFlash={onFlash}
        onUnauthorized={onUnauthorized}
      />

      <button
        type="button"
        onClick={async () => {
          const res = await updateClientApi(client.id, {
            name: name.trim() || client.name,
            industry: industry.trim() || null,
            logoUrl: logoUrl.trim() || null,
            logoMediaId,
          });
          if (onOutcome(res, `Updated ${client.name} in Neon.`)) await onReload();
        }}
        className="btn-gold !py-1.5 !px-4 !text-xs"
      >
        Save client details
      </button>

      <div className="border-t border-gold/20 pt-3 space-y-2">
        <p className="text-[10px] uppercase tracking-[0.22em] text-[#F3CD75]">
          Private Client Profile &amp; Internal Timelines (Admin-Only · Never Exposed Publicly)
        </p>
        <Field
          label="Private Journey JSON (onboarding_date, first_project_video_url, social_stats, timelines)"
          value={
            journeyDraft ??
            (existingProfile || existingTimelines.length > 0
              ? JSON.stringify({
                  onboarding_date: existingProfile?.onboarding_date ?? '',
                  first_project_video_url: existingProfile?.first_project_video_url ?? '',
                  video_thumbnail_url: existingProfile?.video_thumbnail_url ?? '',
                  social_stats: existingProfile?.social_stats ?? {},
                  timelines: existingTimelines.map((t) => ({
                    title: t.title,
                    milestone_date: t.milestone_date ?? '',
                    description: t.description ?? '',
                  })),
                })
              : '')
          }
          onChange={onJourneyDraftChange}
        />
        <button type="button" onClick={onSaveJourney} className="btn-gold !py-2 !px-4 !text-xs">
          Save private journey
        </button>
      </div>
    </section>
  );
});

const ClientProjectEditor = memo(function ClientProjectEditor({
  project,
  clients,
  mediaAssets,
  onOutcome,
  onReload,
  onFlash,
  onUnauthorized,
}: {
  project: NeonClientProject;
  clients: NeonClient[];
  mediaAssets: R2MediaAssetRecord[];
  onOutcome: <T>(res: ApiResult<T>, successMessage?: string) => boolean;
  onReload: () => Promise<void>;
  onFlash: (msg: string) => void;
  onUnauthorized: () => void;
}) {
  const [clientId, setClientId] = useState(project.client_id);
  const [platform, setPlatform] = useState(project.platform ?? '');
  const [name, setName] = useState(project.project_name);
  const [publishedAt, setPublishedAt] = useState(toDateInputValue(project.published_at));
  const [desc, setDesc] = useState(project.project_description ?? '');
  const [video, setVideo] = useState(project.first_video_url ?? '');
  const [videoMediaId, setVideoMediaId] = useState<string | null>(project.video_media_id ?? null);
  const [thumb, setThumb] = useState(project.thumbnail_url ?? '');
  const [thumbMediaId, setThumbMediaId] = useState<string | null>(
    project.thumbnail_media_id ?? null,
  );
  const [published, setPublished] = useState(project.is_published);

  const clientName = clients.find((c) => c.id === clientId)?.name ?? clientId;

  return (
    <div className="border border-gold/25 p-4 space-y-3 bg-black/30">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs uppercase tracking-widest text-gold">
          {clientName}
          {platform ? ` · ${platform}` : ''}
        </p>
        <button
          type="button"
          onClick={async () => {
            if (!window.confirm(`Delete project "${project.project_name}"?`)) return;
            const res = await deleteClientProjectApi(project.id);
            if (onOutcome(res, 'Project deleted from Neon.')) await onReload();
          }}
          className="btn-ghost !py-1 !px-3 !text-[10px] !border-red-400/50 !text-red-300"
        >
          Delete
        </button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* 1. Client — dynamically populated from actual Neon client records */}
        <label className="block">
          <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
            Client
          </span>
          <select
            aria-label="Client"
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            className="w-full bg-black/60 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD] focus:border-gold/80 focus:outline-none"
          >
            {!clients.some((c) => c.id === clientId) && (
              <option value={clientId}>{clientName}</option>
            )}
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>

        {/* 2. Platform — supported platforms (Instagram, YouTube, etc.) */}
        <label className="block">
          <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
            Platform
          </span>
          <select
            aria-label="Platform"
            value={platform}
            onChange={(e) => setPlatform(e.target.value)}
            className="w-full bg-black/60 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD] focus:border-gold/80 focus:outline-none"
          >
            <option value="">Select platform (optional)</option>
            {getPlatformSelectOptions(platform).map((plat) => (
              <option key={plat} value={plat}>
                {plat}
              </option>
            ))}
          </select>
        </label>

        {/* 3. Project Name */}
        <Field label="Project Name" value={name} onChange={setName} />

        {/* 4. Published Date */}
        <Field
          label="Published Date"
          type="date"
          value={publishedAt}
          onChange={setPublishedAt}
        />
      </div>

      {/* 5. Description */}
      <Field label="Description" value={desc} onChange={setDesc} />

      {/* 6. Project Video */}
      <UploadField
        label="Project Video (Platform URL or Cloudflare R2 upload)"
        category="client-projects"
        url={video}
        onChange={setVideo}
        onMediaAssetChange={setVideoMediaId}
        onFlash={onFlash}
        onUnauthorized={onUnauthorized}
      />

      {/* 7. Project Thumbnail */}
      <UploadField
        label="Project Thumbnail (Image URL or Cloudflare R2 upload)"
        category="thumbnails"
        url={thumb}
        onChange={setThumb}
        onMediaAssetChange={setThumbMediaId}
        onFlash={onFlash}
        onUnauthorized={onUnauthorized}
      />

      {/* 8. Publication Status */}
      <label className="block max-w-xs">
        <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
          Publication Status
        </span>
        <select
          aria-label="Publication Status"
          value={published ? 'published' : 'draft'}
          onChange={(e) => setPublished(e.target.value === 'published')}
          className="w-full bg-black/60 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD] focus:border-gold/80 focus:outline-none"
        >
          <option value="draft">Draft (Hidden from public portfolio)</option>
          <option value="published">Published (Visible in public portfolio)</option>
        </select>
      </label>

      <button
        type="button"
        onClick={async () => {
          const validClient = clients.find((c) => c.id === clientId);
          if (!validClient) {
            return onFlash('Select a valid client record from Neon.');
          }
          const prepared = await prepareAndSyncMediaUrl(
            video,
            'client-projects',
            name.trim() || project.project_name,
            published,
            onFlash,
            onUnauthorized,
            videoMediaId,
            mediaAssets,
          );
          if (!prepared.ok) return;
          const res = await updateClientProjectApi(project.id, {
            clientId: validClient.id,
            projectName: name.trim() || project.project_name,
            projectDescription: desc.trim() || null,
            platform: platform.trim() || null,
            firstVideoUrl: prepared.normalizedUrl,
            videoMediaId: prepared.mediaAssetId ?? videoMediaId,
            thumbnailUrl: thumb.trim() || null,
            thumbnailMediaId: thumbMediaId,
            publishedAt: publishedAt || null,
            isPublished: published,
          });
          if (onOutcome(res, 'Project updated in Neon.')) await onReload();
        }}
        className="btn-gold !py-1.5 !px-4 !text-xs"
      >
        Save project
      </button>
    </div>
  );
});

const ReelEditor = memo(function ReelEditor({
  reel,
  projects,
  mediaAssets,
  onOutcome,
  onReload,
  onFlash,
  onUnauthorized,
}: {
  reel: NeonStudioReel;
  projects: NeonClientProject[];
  mediaAssets: R2MediaAssetRecord[];
  onOutcome: <T>(res: ApiResult<T>, successMessage?: string) => boolean;
  onReload: () => Promise<void>;
  onFlash: (m: string) => void;
  onUnauthorized: () => void;
}) {
  const [title, setTitle] = useState(reel.title);
  const [desc, setDesc] = useState(reel.description ?? '');
  const [projRef, setProjRef] = useState(reel.project_reference ?? '');
  const [projectId, setProjectId] = useState(reel.project_id ?? '');
  const [video, setVideo] = useState(reel.video_url ?? '');
  const [videoMediaId, setVideoMediaId] = useState<string | null>(reel.video_media_id ?? null);
  const [thumb, setThumb] = useState(reel.thumbnail_url ?? '');
  const [thumbMediaId, setThumbMediaId] = useState<string | null>(reel.thumbnail_media_id ?? null);
  const [order, setOrder] = useState(String(reel.display_order));
  const [active, setActive] = useState(reel.is_active);

  return (
    <div className="border border-gold/20 p-4 space-y-3 bg-black/30">
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <Field label="Title" value={title} onChange={setTitle} />
        <Field label="Project reference" value={projRef} onChange={setProjRef} />
        <label className="block">
          <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
            Linked Project
          </span>
          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="w-full bg-black/60 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD]"
          >
            <option value="">None</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.project_name}
              </option>
            ))}
          </select>
        </label>
        <Field label="Display order" type="number" value={order} onChange={setOrder} />
      </div>
      <Field label="Description" value={desc} onChange={setDesc} />
      <UploadField
        label="Video"
        category="growth-reels"
        url={video}
        onChange={setVideo}
        onMediaAssetChange={setVideoMediaId}
        onFlash={onFlash}
        onUnauthorized={onUnauthorized}
      />
      <UploadField
        label="Thumbnail"
        category="thumbnails"
        url={thumb}
        onChange={setThumb}
        onMediaAssetChange={setThumbMediaId}
        onFlash={onFlash}
        onUnauthorized={onUnauthorized}
      />
      <label className="flex items-center gap-2 text-sm text-[#F5EBDD]/85">
        <input
          type="checkbox"
          checked={active}
          onChange={(e) => setActive(e.target.checked)}
          className="accent-[#F5C52E]"
        />
        Active (visible in Growth section)
      </label>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={async () => {
            const prepared = await prepareAndSyncMediaUrl(
              video,
              'growth-reels',
              title.trim() || reel.title,
              active,
              onFlash,
              onUnauthorized,
              videoMediaId,
              mediaAssets,
            );
            if (!prepared.ok) return;
            const res = await updateReelApi(reel.id, {
              title: title.trim() || reel.title,
              description: desc.trim() || null,
              projectReference: projRef.trim() || null,
              projectId: projectId || null,
              videoUrl: prepared.normalizedUrl,
              videoMediaId: prepared.mediaAssetId ?? videoMediaId,
              thumbnailUrl: thumb.trim() || null,
              thumbnailMediaId: thumbMediaId,
              displayOrder: parseInt(order, 10) || reel.display_order,
              isActive: active,
            });
            if (onOutcome(res, 'Reel updated in Neon.')) await onReload();
          }}
          className="btn-gold !py-2 !px-4 !text-xs"
        >
          Save reel
        </button>
        <button
          type="button"
          onClick={async () => {
            if (!window.confirm(`Delete reel "${reel.title}"?`)) return;
            const res = await deleteReelApi(reel.id);
            if (onOutcome(res, 'Reel deleted from Neon.')) await onReload();
          }}
          className="btn-ghost !py-2 !px-3 !text-xs !border-red-400/50 !text-red-300"
        >
          Delete
        </button>
      </div>
    </div>
  );
});

const AchievementEditor = memo(function AchievementEditor({
  video,
  clients,
  mediaAssets,
  onOutcome,
  onReload,
  onFlash,
  onUnauthorized,
}: {
  video: NeonAchievementVideo;
  clients: NeonClient[];
  mediaAssets: R2MediaAssetRecord[];
  onOutcome: <T>(res: ApiResult<T>, successMessage?: string) => boolean;
  onReload: () => Promise<void>;
  onFlash: (m: string) => void;
  onUnauthorized: () => void;
}) {
  const [title, setTitle] = useState(video.title);
  const [clientId, setClientId] = useState(video.client_id ?? '');
  const [campaign, setCampaign] = useState(video.campaign_name ?? '');
  const [platform, setPlatform] = useState(video.platform ?? '');
  const [views, setViews] = useState(String(video.total_views));
  const [reach, setReach] = useState(String(video.reach ?? 0));
  const [thumb, setThumb] = useState(video.thumbnail_url ?? '');
  const [thumbMediaId, setThumbMediaId] = useState<string | null>(
    video.thumbnail_media_id ?? null,
  );
  const [vid, setVid] = useState(video.video_url ?? '');
  const [vidMediaId, setVidMediaId] = useState<string | null>(video.video_media_id ?? null);
  const [sourceMode, setSourceMode] = useState<AchievementMediaSourceMode>(() =>
    inferAchievementMediaSourceMode(video.video_media_id, video.video_url, mediaAssets),
  );
  const [published, setPublished] = useState(video.is_published);

  return (
    <div className="border border-gold/20 p-4 space-y-3 bg-black/30">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="Title" value={title} onChange={setTitle} />
        <label className="block">
          <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
            Client
          </span>
          <select
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            className="w-full bg-black/60 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD]"
          >
            <option value="">None</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <Field label="Campaign name" value={campaign} onChange={setCampaign} />
        <Field label="Platform" value={platform} onChange={setPlatform} />
        <Field label="Total views" type="number" value={views} onChange={setViews} />
        <Field label="Reach" type="number" value={reach} onChange={setReach} />
      </div>
      <AchievementMediaSourceField
        achievementTitle={title || video.title}
        videoUrl={vid}
        videoMediaId={vidMediaId}
        thumbnailUrl={thumb}
        mediaAssets={mediaAssets}
        mode={sourceMode}
        onModeChange={setSourceMode}
        onVideoUrlChange={setVid}
        onVideoMediaIdChange={setVidMediaId}
        onFlash={onFlash}
        onUnauthorized={onUnauthorized}
      />
      <UploadField
        label="Thumbnail (Separate Image Upload)"
        category="thumbnails"
        url={thumb}
        onChange={setThumb}
        onMediaAssetChange={setThumbMediaId}
        onFlash={onFlash}
        onUnauthorized={onUnauthorized}
      />
      <label className="flex items-center gap-2 text-sm text-[#F5EBDD]/85">
        <input
          type="checkbox"
          checked={published}
          onChange={(e) => setPublished(e.target.checked)}
          className="accent-[#F5C52E]"
        />
        Published (visible in portfolio)
      </label>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={async () => {
            let resolvedVideoUrl: string | null = vid.trim() || null;
            let resolvedVideoMediaId: string | null = vidMediaId;

            if (sourceMode === 'r2_native') {
              if (published && resolvedVideoMediaId) {
                const r2Meta = mediaAssets.find((m) => m.id === resolvedVideoMediaId);
                if (r2Meta && (r2Meta.visibility !== 'public' || r2Meta.status !== 'published')) {
                  const syncRes = await updateAdminMediaAsset(resolvedVideoMediaId, {
                    visibility: 'public',
                    status: 'published',
                  });
                  if (syncRes.authRequired) {
                    onUnauthorized();
                    return;
                  }
                }
              }
            } else {
              const prepared = await prepareAndSyncMediaUrl(
                vid,
                'achievements',
                title.trim() || video.title,
                published,
                onFlash,
                onUnauthorized,
                vidMediaId,
                mediaAssets,
              );
              if (!prepared.ok) return;
              resolvedVideoUrl = prepared.normalizedUrl;
              resolvedVideoMediaId = prepared.mediaAssetId ?? null;
            }

            if (published && thumbMediaId) {
              const thumbMeta = mediaAssets.find((m) => m.id === thumbMediaId);
              if (thumbMeta && (thumbMeta.visibility !== 'public' || thumbMeta.status !== 'published')) {
                const thumbSync = await updateAdminMediaAsset(thumbMediaId, {
                  visibility: 'public',
                  status: 'published',
                });
                if (thumbSync.authRequired) {
                  onUnauthorized();
                  return;
                }
              }
            }

            const res = await updateAchievementApi(video.id, {
              clientId: clientId || null,
              campaignName: campaign.trim() || null,
              title: title.trim() || video.title,
              platform: platform.trim() || null,
              totalViews: parseInt(views, 10) || 0,
              reach: parseInt(reach, 10) > 0 ? parseInt(reach, 10) : null,
              thumbnailUrl: thumb.trim() || null,
              thumbnailMediaId: thumbMediaId,
              videoUrl: resolvedVideoUrl,
              videoMediaId: resolvedVideoMediaId,
              isPublished: published,
            });
            if (onOutcome(res, 'Achievement video updated in Neon.')) await onReload();
          }}
          className="btn-gold !py-2 !px-4 !text-xs"
        >
          Save video
        </button>
        <button
          type="button"
          onClick={async () => {
            if (!window.confirm(`Delete achievement "${video.title}"?`)) return;
            const res = await deleteAchievementApi(video.id);
            if (onOutcome(res, 'Achievement video deleted from Neon.')) await onReload();
          }}
          className="btn-ghost !py-2 !px-3 !text-xs !border-red-400/50 !text-red-300"
        >
          Delete
        </button>
      </div>
    </div>
  );
});

const SocialLinkRow = memo(function SocialLinkRow({
  link,
  onOutcome,
  onReload,
}: {
  link: NeonSocialLink;
  onOutcome: <T>(res: ApiResult<T>, successMessage?: string) => boolean;
  onReload: () => Promise<void>;
}) {
  const [url, setUrl] = useState(link.url ?? '');

  return (
    <div className="flex flex-wrap gap-3 items-end">
      <div className="flex-1 min-w-[220px]">
        <Field label={`${link.label} (${link.platform})`} value={url} onChange={setUrl} />
      </div>
      <button
        type="button"
        onClick={async () => {
          const res = await updateSocialLinkApi(link.id, { url: url.trim() || null });
          if (onOutcome(res, `Updated ${link.label}.`)) await onReload();
        }}
        className="btn-gold !py-2 !px-3 !text-xs"
      >
        Save
      </button>
      <button
        type="button"
        onClick={async () => {
          if (!window.confirm(`Delete social link "${link.label}"?`)) return;
          const res = await deleteSocialLinkApi(link.id);
          if (onOutcome(res, `Removed ${link.label}.`)) await onReload();
        }}
        className="btn-ghost !py-2 !px-3 !text-xs !border-red-400/50 !text-red-300"
      >
        Delete
      </button>
    </div>
  );
});

const MediaAssetRow = memo(function MediaAssetRow({
  asset,
  onFlash,
  onUnauthorized,
  onReload,
}: {
  asset: R2MediaAssetRecord;
  onFlash: (msg: string) => void;
  onUnauthorized: () => void;
  onReload: () => Promise<void>;
}) {
  const [editingEmbedUrl, setEditingEmbedUrl] = useState(asset.source_url ?? '');
  const [replacing, setReplacing] = useState(false);
  const [replaceProgress, setReplaceProgress] = useState(0);
  const replaceAbortRef = useRef<AbortController | null>(null);
  const isEmbed = asset.source_type === 'instagram_embed' || asset.source_type === 'youtube_embed';

  useEffect(() => {
    return () => {
      replaceAbortRef.current?.abort();
      replaceAbortRef.current = null;
    };
  }, []);

  return (
    <div className="border border-gold/25 bg-black/40 p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs space-y-0.5">
          <p className="text-[#F5EBDD] font-medium">
            {asset.title || asset.original_filename || asset.external_media_id || asset.id}
          </p>
          <p className="text-[#F5EBDD]/65">
            {asset.source_type} · {asset.category} ·{' '}
            {asset.mime_type
              ? `${asset.mime_type} · ${asset.size_bytes ? formatBytes(asset.size_bytes) : ''}`
              : asset.provider}{' '}
            · <span className="text-[#F3CD75]">{asset.status}</span> ·{' '}
            <span className="text-gold">{asset.visibility}</span>
          </p>
          {asset.object_key && (
            <p className="text-[10px] text-gold/70">R2 Key: {asset.object_key}</p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={async () => {
              const nextPublished = asset.status !== 'published';
              const res = await updateAdminMediaAsset(asset.id, {
                status: nextPublished ? 'published' : 'draft',
                visibility: nextPublished ? 'public' : 'private',
              });
              if (res.authRequired) return onUnauthorized();
              onFlash(res.message);
              if (res.ok) await onReload();
            }}
            className="btn-gold !py-1.5 !px-3 !text-[10px]"
          >
            {asset.status === 'published' && asset.visibility === 'public'
              ? 'Unpublish'
              : 'Publish Publicly'}
          </button>

          {!isEmbed && (
            <>
              <label
                className={`btn-ghost !py-1.5 !px-3 !text-[10px] cursor-pointer ${replacing ? 'opacity-50 pointer-events-none' : ''}`}
              >
                {replacing ? `Replacing ${replaceProgress}%` : 'Replace R2 File'}
                <input
                  type="file"
                  className="hidden"
                  disabled={replacing}
                  accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,.jpg,.jpeg,.png,.webp,.gif,.mp4"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (!f || replacing) return;
                    const controller = new AbortController();
                    replaceAbortRef.current = controller;
                    setReplacing(true);
                    setReplaceProgress(0);
                    const res = await replaceR2MediaFile({
                      mediaId: asset.id,
                      file: f,
                      category: asset.category,
                      onProgress: setReplaceProgress,
                      signal: controller.signal,
                    });
                    if (replaceAbortRef.current === controller) {
                      replaceAbortRef.current = null;
                    }
                    setReplacing(false);
                    if (res.cancelled) {
                      onFlash('Replacement upload cancelled.');
                      return;
                    }
                    if (res.authRequired) return onUnauthorized();
                    onFlash(res.message);
                    if (res.ok) await onReload();
                  }}
                />
              </label>
              {replacing && (
                <button
                  type="button"
                  onClick={() => replaceAbortRef.current?.abort()}
                  className="btn-ghost !py-1.5 !px-3 !text-[10px] !border-red-400/50 !text-red-300"
                >
                  Cancel
                </button>
              )}
            </>
          )}

          <button
            type="button"
            onClick={async () => {
              if (
                !window.confirm(
                  `Delete "${asset.title || asset.original_filename || asset.id}" permanently?`,
                )
              ) {
                return;
              }
              const res = await deleteR2MediaAsset(asset.id);
              if (res.authRequired) return onUnauthorized();
              onFlash(res.message);
              if (res.ok) await onReload();
            }}
            className="btn-ghost !py-1.5 !px-3 !text-[10px] !border-red-400/50 !text-red-300"
          >
            Delete
          </button>
        </div>
      </div>

      {isEmbed && (
        <div className="flex flex-wrap gap-2 items-end pt-1">
          <div className="flex-1 min-w-[220px]">
            <Field
              label="Update Instagram / YouTube Embed URL"
              value={editingEmbedUrl}
              onChange={setEditingEmbedUrl}
            />
          </div>
          <button
            type="button"
            onClick={async () => {
              const res = await updateAdminMediaAsset(asset.id, { url: editingEmbedUrl.trim() });
              if (res.authRequired) return onUnauthorized();
              onFlash(res.message);
              if (res.ok) await onReload();
            }}
            className="btn-ghost !py-2 !px-3 !text-xs"
          >
            Update Embed
          </button>
        </div>
      )}
    </div>
  );
});
