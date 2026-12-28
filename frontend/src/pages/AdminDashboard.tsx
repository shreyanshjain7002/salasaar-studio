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
  type ReactNode,
} from 'react';
import {
  AlertCircle,
  BarChart3,
  Briefcase,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudUpload,
  ExternalLink,
  Film,
  FolderKanban,
  HardDrive,
  Image as ImageIcon,
  ImageOff,
  Instagram,
  Link2,
  Loader2,
  LogOut,
  Menu,
  Palette,
  Pencil,
  Phone,
  RefreshCw,
  Search,
  Share2,
  Trash2,
  Trophy,
  Users,
  Video,
  X,
  Youtube,
} from 'lucide-react';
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
  saveClientCorridorShowcaseApi,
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
import { setAdminSessionHint } from '@/utils/mobilePerf';
import { resolveVerifiedClientLogo } from '@/containers/work/workConfig';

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

const LOCAL_CLIENT_LOGO_PRESETS = [
  { label: 'Kalyan Medicare (client-01-logo.webp)', value: '/assets/clients/client-01-logo.webp' },
  { label: 'Gupta Industries (client-02-logo.webp)', value: '/assets/clients/client-02-logo.webp' },
  { label: 'Diya Enterprises (client-03-logo.webp)', value: '/assets/clients/client-03-logo.webp' },
  { label: 'Shree Duggar (client-05-logo.webp)', value: '/assets/clients/client-05-logo.webp' },
  {
    label: 'Salasar Wedding Decor (client-08-logo.webp)',
    value: '/assets/clients/client-08-logo.webp',
  },
  {
    label: 'Nakhrali Restaurant (client-09-logo.webp)',
    value: '/assets/clients/client-09-logo.webp',
  },
] as const;

const TIMELINE_ENTRY_TYPES: ReadonlyArray<{
  value: NeonClientPublicHighlight['highlight_type'];
  label: string;
}> = [
  { value: 'milestone', label: 'Milestone' },
  { value: 'launch', label: 'Product / Launch Update' },
  { value: 'campaign', label: 'Campaign Update' },
  { value: 'reel', label: 'Completed Deliverable / Reel' },
  { value: 'case_study', label: 'Case Study' },
  { value: 'award', label: 'Award / Recognition' },
  { value: 'other', label: 'Project Progress Update' },
];

function getTimelineTypeLabel(type: string): string {
  return TIMELINE_ENTRY_TYPES.find((t) => t.value === type)?.label ?? type;
}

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

const TABS: { id: Tab; label: string; icon: ReactNode }[] = [
  { id: 'contact', label: 'Contact Details', icon: <Phone size={15} /> },
  { id: 'appearance', label: 'Main Page Appearance', icon: <Palette size={15} /> },
  { id: 'clients', label: 'Clients', icon: <Users size={15} /> },
  { id: 'projects', label: 'Client Projects', icon: <FolderKanban size={15} /> },
  { id: 'reels', label: 'Growth Reels', icon: <Film size={15} /> },
  { id: 'metrics', label: 'Metrics', icon: <BarChart3 size={15} /> },
  { id: 'achievements', label: 'Achievements', icon: <Trophy size={15} /> },
  { id: 'social', label: 'Social Links', icon: <Share2 size={15} /> },
  { id: 'storage', label: 'Media & R2', icon: <HardDrive size={15} /> },
];

interface ConfirmDialogState {
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void | Promise<void>;
}

const AdminConfirmModal = memo(function AdminConfirmModal({
  dialog,
  onClose,
}: {
  dialog: ConfirmDialogState | null;
  onClose: () => void;
}) {
  const [confirming, setConfirming] = useState(false);

  if (!dialog) return null;

  const handleConfirm = async () => {
    setConfirming(true);
    try {
      await dialog.onConfirm();
    } finally {
      setConfirming(false);
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 admin-modal-backdrop flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-confirm-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-lg border border-[#D4A63D]/60 bg-gradient-to-b from-[#4A0D16] to-[#1E060A] p-6 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#D4A63D]/25 pb-3">
          <div>
            <p className="text-[10px] uppercase tracking-[0.28em] text-[#D4A63D]">
              Confirmation Required
            </p>
            <h3 id="admin-confirm-title" className="font-display text-xl text-[#F3CD75] mt-0.5">
              {dialog.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close confirmation dialog"
            className="text-[#F5EBDD]/70 hover:text-[#F3CD75] p-1"
          >
            <X size={16} />
          </button>
        </div>

        <p className="text-sm text-[#F5EBDD]/90 leading-relaxed">{dialog.message}</p>

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            disabled={confirming}
            onClick={onClose}
            className="btn-ghost !py-2 !px-4 !text-xs"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={confirming}
            onClick={() => void handleConfirm()}
            className="btn-danger !py-2 !px-4 !text-xs"
          >
            {confirming ? 'Processing…' : dialog.confirmLabel || 'Confirm Delete'}
          </button>
        </div>
      </div>
    </div>
  );
});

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
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#D4A63D]/30 bg-[#180609]/80 px-3.5 py-2.5">
      <div className="relative flex-1 min-w-[220px]">
        <Search
          size={14}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#D4A63D]/80"
        />
        <input
          type="search"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={placeholder}
          className="w-full !pl-9 pr-3 py-2 text-xs text-[#F5EBDD] placeholder:text-[#F5EBDD]/45"
        />
      </div>
      <div className="flex items-center gap-2.5 text-xs text-[#F5EBDD]/80">
        <span className="px-2.5 py-1 rounded bg-[#4A0D16]/75 border border-[#D4A63D]/30 text-[#F3CD75] font-medium">
          {totalFiltered} item{totalFiltered === 1 ? '' : 's'}
        </span>
        {totalPages > 1 && (
          <>
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => onPageChange(Math.max(1, page - 1))}
              className="btn-ghost !py-1.5 !px-3 !text-[10px] disabled:opacity-40"
            >
              Prev
            </button>
            <span className="text-[#F3CD75] font-medium">
              {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => onPageChange(Math.min(totalPages, page + 1))}
              className="btn-ghost !py-1.5 !px-3 !text-[10px] disabled:opacity-40"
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
    <label className="block space-y-1.5">
      <span className="block text-[10px] font-semibold uppercase tracking-[0.22em] text-[#D4A63D]">
        {label}
      </span>
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3.5 py-2.5 text-sm text-[#F5EBDD]"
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

  const isR2Url =
    Boolean(r2Record) ||
    /\.r2\.dev\//i.test(url.trim()) ||
    /\/api\/media\/(?:admin\/)?[^/]+\/content$/i.test(url.trim());

  const fieldStatusBadge = r2Uploading
    ? { label: `Uploading ${r2Progress}%`, tone: 'pending' as const }
    : embedState.status === 'valid'
      ? {
          label: `${embedState.embed.embedMetadata.providerLabel} Connected`,
          tone: 'embed' as const,
        }
      : embedState.status === 'invalid'
        ? { label: 'Invalid URL', tone: 'error' as const }
        : isR2Url
          ? { label: 'Cloudflare R2 Uploaded', tone: 'r2' as const }
          : url.trim()
            ? { label: 'External URL Linked', tone: 'linked' as const }
            : { label: 'Empty · Not Uploaded', tone: 'empty' as const };

  return (
    <div className="rounded-md border border-[#D4A63D]/35 bg-[#1B0508]/90 p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#F3CD75]">
          {label}
        </span>
        <span
          className={`inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] border ${
            fieldStatusBadge.tone === 'r2'
              ? 'border-emerald-400/55 bg-emerald-950/60 text-emerald-200'
              : fieldStatusBadge.tone === 'embed'
                ? 'border-[#D4A63D]/65 bg-[#710F1B]/80 text-[#F3CD75]'
                : fieldStatusBadge.tone === 'pending'
                  ? 'border-[#F3CD75]/75 bg-[#4A0D16] text-[#F3CD75]'
                  : fieldStatusBadge.tone === 'error'
                    ? 'border-red-400/65 bg-red-950/65 text-red-200'
                    : fieldStatusBadge.tone === 'linked'
                      ? 'border-[#D4A63D]/50 bg-[#4A0D16]/75 text-[#F5EBDD]'
                      : 'border-[#D4A63D]/25 bg-[#180609] text-[#F5EBDD]/55'
          }`}
        >
          {fieldStatusBadge.tone === 'r2' && <CheckCircle2 size={11} />}
          {fieldStatusBadge.tone === 'embed' && <Instagram size={11} />}
          {fieldStatusBadge.tone === 'pending' && <Loader2 size={11} className="animate-spin" />}
          {fieldStatusBadge.tone === 'error' && <AlertCircle size={11} />}
          {fieldStatusBadge.tone === 'linked' && <Link2 size={11} />}
          <span>{fieldStatusBadge.label}</span>
        </span>
      </div>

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
          className="flex-1 min-w-[220px] px-3 py-2 text-sm text-[#F5EBDD]"
        />
        <label
          className={`btn-gold !px-3.5 !py-2 !text-xs cursor-pointer inline-flex items-center gap-1.5 ${r2Uploading ? 'opacity-50 pointer-events-none' : ''}`}
        >
          <CloudUpload size={14} />
          <span>
            {r2Uploading ? `Uploading ${r2Progress}%` : r2Record ? 'Replace R2' : 'Upload to R2'}
          </span>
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
            className="btn-danger !px-3 !py-2 !text-xs"
          >
            Cancel
          </button>
        )}
        {!r2Uploading && (url || r2Record) && (
          <button
            type="button"
            onClick={() => void handleDeleteMedia()}
            className="btn-danger !px-3 !py-2 !text-xs"
          >
            <Trash2 size={12} />
            <span>Delete</span>
          </button>
        )}
      </div>

      {r2Uploading && (
        <div className="rounded border border-[#D4A63D]/45 bg-[#2A080D] p-2.5 space-y-1.5">
          <div className="w-full h-2 bg-[#180609] border border-[#D4A63D]/35 overflow-hidden rounded-full">
            <div
              className="h-full bg-gradient-to-r from-[#D4A63D] to-[#F3CD75] transition-all duration-150"
              style={{ width: `${Math.max(4, r2Progress)}%` }}
            />
          </div>
          <p className="text-[11px] font-medium text-[#F3CD75] inline-flex items-center gap-1.5">
            <Loader2 size={12} className="animate-spin" />
            <span>Uploading directly to Cloudflare R2… {r2Progress}%</span>
          </p>
        </div>
      )}

      {r2Status.kind === 'error' && (
        <div className="rounded border border-red-400/60 bg-[#3B0A12] px-3 py-2 text-xs text-red-200 flex items-center gap-2">
          <AlertCircle size={14} className="shrink-0 text-red-300" />
          <span>{r2Status.message}</span>
        </div>
      )}
      {r2Status.kind === 'success' && (
        <div className="rounded border border-emerald-400/50 bg-[#0E261C] px-3 py-2 text-xs text-emerald-200 flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 size={14} className="shrink-0 text-emerald-300" />
            <span>{r2Status.message}</span>
          </span>
          {r2Record && (
            <span className="text-[10px] uppercase tracking-[0.16em] text-[#F3CD75]">
              {r2Record.mime_type} ·{' '}
              {r2Record.size_bytes ? formatBytes(r2Record.size_bytes) : ''} · {r2Record.status}
            </span>
          )}
        </div>
      )}

      {supportsSocialEmbed && embedState.status === 'checking' && (
        <p className="text-xs text-[#F3CD75] inline-flex items-center gap-1.5">
          <Loader2 size={12} className="animate-spin" />
          <span>Validating embed URL…</span>
        </p>
      )}

      {supportsSocialEmbed && embedState.status === 'invalid' && (
        <div className="rounded border border-red-400/60 bg-[#3B0A12] px-3 py-2 text-xs text-red-200 flex items-center gap-2">
          <AlertCircle size={14} className="shrink-0 text-red-300" />
          <span>{embedState.message}</span>
        </div>
      )}

      {supportsSocialEmbed && embedState.status === 'valid' && (
        <div className="rounded-md border border-[#D4A63D]/55 bg-[#350911] p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="space-y-0.5">
              <span className="text-[#F3CD75] font-semibold uppercase tracking-[0.18em] flex items-center gap-1.5">
                {embedState.embed.provider === 'youtube' ? (
                  <Youtube size={14} />
                ) : (
                  <Instagram size={14} />
                )}
                <span>
                  {embedState.embed.embedMetadata.providerLabel} detected (
                  {embedState.embed.aspectRatio})
                </span>
              </span>
              <span className="text-[#F5EBDD]/75 text-[11px] block">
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
              className="btn-ghost !py-1.5 !px-3 !text-[10px]"
            >
              {showEmbedPreview ? 'Hide Embed Preview' : 'Preview Embed'}
            </button>
          </div>
          {showEmbedPreview && (
            <div className="pt-2 border-t border-[#D4A63D]/25">
              <EmbeddedMediaPlayer
                url={embedState.embed.sourceUrl}
                title={`${label} Preview`}
                compact
              />
            </div>
          )}
        </div>
      )}

      {previewUrl && isPreviewImage && embedState.status === 'idle' && (
        <div className="rounded-md border border-[#D4A63D]/35 bg-[#26070B] p-2.5 inline-flex items-center gap-3">
          <img
            src={previewUrl}
            alt={`${label} preview`}
            loading="lazy"
            decoding="async"
            className="h-16 w-24 object-cover border border-[#D4A63D]/45 bg-[#180609] rounded"
          />
          <div className="text-xs text-[#F5EBDD]/85 space-y-1">
            <p className="text-[#F3CD75] uppercase tracking-[0.16em] text-[10px] font-semibold">
              {r2Record
                ? `Cloudflare R2 · ${r2Record.status}`
                : isR2Url
                  ? 'Cloudflare R2 Image'
                  : 'Saved Media'}
            </p>
            {r2Record?.original_filename && (
              <p className="text-[11px] text-[#F5EBDD]/80 truncate max-w-[220px]">
                {r2Record.original_filename}
              </p>
            )}
            <a
              href={previewUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[11px] text-[#F3CD75] hover:underline"
            >
              <span>Open full image</span>
              <ExternalLink size={11} />
            </a>
          </div>
        </div>
      )}

      {previewUrl && isPreviewDirectVideo && (
        <div className="rounded-md border border-[#D4A63D]/40 bg-[#26070B] p-3 space-y-2.5 max-w-md">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-[#F3CD75] uppercase tracking-[0.16em] text-[10px] font-semibold inline-flex items-center gap-1.5">
              <Video size={13} />
              <span>Direct Cloudflare R2 Video Attached</span>
            </span>
            <button
              type="button"
              onClick={() => setShowDirectVideoPreview((v) => !v)}
              className="btn-ghost !py-1 !px-2.5 !text-[10px]"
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

export function AdminDashboard({
  onExit,
  onSessionChange,
}: {
  onExit: () => void;
  onSessionChange?: (authenticated: boolean) => void;
}) {
  const [authState, setAuthState] = useState<'checking' | 'unauthenticated' | 'authenticated'>(
    'checking',
  );
  const [admin, setAdmin] = useState<AuthenticatedAdmin | null>(null);
  const [sessionInfo, setSessionInfo] = useState<AdminSessionInfo | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  const [tab, setTab] = useState<Tab>('contact');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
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
    setAdminSessionHint(false);
    onSessionChange?.(false);
    setSessionNotice('Your administrator session expired or was revoked. Please sign in again.');
    setAuthState('unauthenticated');
  }, [onSessionChange]);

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
        setAdminSessionHint(true);
        onSessionChange?.(true);
        setAuthState('authenticated');
        return;
      }
      if (res.schemaPending) {
        setSessionNotice(
          'Neon database schema is pending approval/migration (001_initial_neon_schema.sql).',
        );
      }
      setAdminSessionHint(false);
      onSessionChange?.(false);
      setAuthState('unauthenticated');
    });
    return () => {
      cancelled = true;
    };
  }, [onSessionChange]);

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
    setAdminSessionHint(false);
    onSessionChange?.(false);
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

  // Clients & unified Container 03 / Container 05 timeline drafts
  const [newClient, setNewClient] = useState({
    name: '',
    slug: '',
    industry: '',
    start_date: '',
    description: '',
    display_order: '',
  });
  const [timelineFilterClientId, setTimelineFilterClientId] = useState('');
  const [newHighlight, setNewHighlight] = useState({
    client_id: '',
    client_project_id: '',
    title: '',
    description: '',
    highlight_type: 'milestone' as NeonClientPublicHighlight['highlight_type'],
    display_date: '',
    media_url: '',
    media_asset_id: null as string | null,
    is_public: true,
    is_published: true,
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
      <div className="min-h-screen salasar-admin-theme flex items-center justify-center p-6">
        <div className="panel px-8 py-7 text-center space-y-2.5 max-w-sm w-full">
          <p className="text-[10px] uppercase tracking-[0.35em] text-[#D4A63D]">SALASAR STUDIO</p>
          <p className="font-display text-2xl text-[#F3CD75]">Verifying Administrator Session…</p>
          <p className="text-xs text-[#F5EBDD]/65">Connecting securely to Studio Admin</p>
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
          setAdminSessionHint(true);
          onSessionChange?.(true);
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

  const handleAddClient = async (e: FormEvent) => {
    e.preventDefault();
    if (!newClient.name.trim()) return flash('Client name is required.');
    await runWithSubmitLock('add-client', async () => {
      const res = await createClientApi({
        name: newClient.name.trim(),
        slug: newClient.slug.trim() || undefined,
        industry: newClient.industry.trim() || null,
        startDate: newClient.start_date || null,
        description: newClient.description.trim() || null,
        displayOrder: newClient.display_order
          ? parseInt(newClient.display_order, 10) || data.clients.length + 1
          : data.clients.length + 1,
        isActive: true,
        onboardingDate: newClient.start_date || null,
      });
      if (handleApiOutcome(res, 'Client created in Neon (shared by Container 03 & 05).')) {
        setNewClient({
          name: '',
          slug: '',
          industry: '',
          start_date: '',
          description: '',
          display_order: '',
        });
        await reloadAfterMutation();
      }
    });
  };

  const tabCounts: Partial<Record<Tab, number>> = {
    clients: data.clients.length,
    projects: data.clientProjects.length,
    reels: data.reels.length,
    metrics: data.metrics.length,
    achievements: data.achievements.length,
    social: data.socialLinks.length,
    storage: data.mediaAssets.length,
  };

  const publishedProjectsCount = data.clientProjects.filter((p) => p.is_published).length;
  const draftProjectsCount = data.clientProjects.length - publishedProjectsCount;
  const activeTabLabel = TABS.find((t) => t.id === tab)?.label ?? 'Studio Admin';

  const requestConfirm = (dialog: ConfirmDialogState) => {
    setConfirmDialog(dialog);
  };

  return (
    <div className="min-h-screen salasar-admin-theme flex flex-col">
      {/* Dark Maroon Top Navigation Bar */}
      <header className="admin-navbar sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileNavOpen((o) => !o)}
            aria-label="Toggle navigation menu"
            className="lg:hidden btn-ghost !p-2"
          >
            {mobileNavOpen ? <X size={16} /> : <Menu size={16} />}
          </button>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.32em] text-[#D4A63D]">
              Studio Admin · {admin.fullName} ({admin.role})
            </p>
            <h1 className="font-display text-2xl sm:text-[26px] leading-tight text-[#F5EBDD]">
              SALASAR STUDIO <span className="text-[#F3CD75]">Manager</span>
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {notice && (
            <p
              role="status"
              className="rounded border border-[#D4A63D]/60 bg-[#4A0D16] px-3 py-1.5 text-xs text-[#F3CD75] max-w-md shadow"
            >
              {notice}
            </p>
          )}
          <button
            type="button"
            onClick={() => void loadDashboard({ force: true })}
            disabled={loadingData}
            className="btn-ghost !py-2 !px-3 !text-xs inline-flex items-center gap-1.5"
          >
            <RefreshCw size={13} className={loadingData ? 'animate-spin' : ''} />
            <span>{loadingData ? 'Syncing…' : 'Refresh'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="btn-danger !py-2 !px-3 !text-xs"
          >
            <LogOut size={13} />
            <span>Sign Out</span>
          </button>
          <button type="button" onClick={onExit} className="btn-ghost !py-2 !px-4 !text-xs">
            Back to portfolio
          </button>
        </div>
      </header>

      {schemaNotice && (
        <div className="px-6 py-3 bg-[#3B0A12] border-b border-red-400/50 text-xs text-red-200 flex items-center gap-2">
          <AlertCircle size={14} className="shrink-0 text-red-300" />
          <span>{schemaNotice}</span>
        </div>
      )}

      {/* Main Workspace: Deep Burgundy Left Sidebar + Dark Maroon Content Canvas */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        {/* Deep Burgundy Sidebar Navigation */}
        <aside
          className={`admin-sidebar lg:w-64 lg:shrink-0 lg:block ${
            mobileNavOpen ? 'block border-b border-[#D4A63D]/30' : 'hidden'
          }`}
          aria-label="Admin sections"
        >
          <div className="lg:sticky lg:top-[73px] p-4 flex flex-col gap-5 lg:min-h-[calc(100vh-73px)]">
            <div className="space-y-1">
              <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.28em] text-[#D4A63D]/90">
                Studio Modules
              </p>
              <nav className="space-y-1">
                {TABS.map((t) => {
                  const isActive = tab === t.id;
                  const count = tabCounts[t.id];
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setTab(t.id);
                        setMobileNavOpen(false);
                      }}
                      className={`admin-nav-item ${isActive ? 'admin-nav-item-active' : ''}`}
                    >
                      <span className="inline-flex items-center gap-2.5 truncate">
                        <span className={isActive ? 'text-[#F3CD75]' : 'text-[#D4A63D]/80'}>
                          {t.icon}
                        </span>
                        <span className="truncate">{t.label}</span>
                      </span>
                      {count !== undefined && (
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                            isActive
                              ? 'bg-[#D4A63D] text-[#180609]'
                              : 'bg-[#180609]/70 text-[#F3CD75] border border-[#D4A63D]/30'
                          }`}
                        >
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>

            {/* Live Connection Status Card in Sidebar */}
            <div className="mt-auto rounded-md border border-[#D4A63D]/30 bg-[#180609]/70 p-3.5 space-y-2 text-[11px]">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-400 shrink-0" />
                <span className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#F3CD75]">
                  Neon + Cloudflare R2
                </span>
              </div>
              <p className="text-[#F5EBDD]/80 break-all leading-relaxed">
                Signed in as <span className="text-[#F3CD75] font-medium">{admin.email}</span>
              </p>
              <p className="text-[#F5EBDD]/60 text-[10px] leading-relaxed">
                Bucket: <code className="text-[#F3CD75]">salasar-studio-assets</code>
                {sessionInfo?.expiresAt
                  ? ` · Expires ${new Date(sessionInfo.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                  : ''}
              </p>
            </div>
          </div>
        </aside>

        {/* Main Content Area */}
        <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-6">
          <div className="max-w-5xl mx-auto space-y-6">
            {/* Active Section Header Banner */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#D4A63D]/25">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[#D4A63D]">
                  SALASAR Studio Administration
                </p>
                <h2 className="font-display text-2xl sm:text-3xl text-[#F5EBDD] mt-0.5">
                  {activeTabLabel}
                </h2>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D4A63D]/40 bg-[#4A0D16]/75 px-3 py-1 text-[10px] uppercase tracking-[0.2em] text-[#F3CD75]">
                Live Neon Persistence
              </span>
            </div>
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

        {/* ==================== UNIFIED CLIENT MANAGEMENT (Containers 03 & 05) ==================== */}
        {tab === 'clients' && (
          <div className="space-y-6">
            {/* Add New Shared Client */}
            <section className="panel p-6 space-y-4">
              <div className="border-b border-[#D4A63D]/25 pb-3">
                <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[#D4A63D]">
                  Shared Record · Containers 03 &amp; 05
                </p>
                <h2 className="font-display text-2xl text-[#F3CD75] mt-0.5">
                  Add Client ({data.clients.length} in Neon)
                </h2>
                <p className="text-xs text-[#F5EBDD]/70 mt-1">
                  One client record powers both Container 03 (Our Work) and Container 05 (Our
                  Clients). Permanent client logos live locally under{' '}
                  <code className="text-[#F3CD75]">frontend/public/assets/clients/</code>.
                </p>
              </div>
              <form onSubmit={handleAddClient} className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  <Field
                    label="Client name"
                    placeholder="e.g. Kalyan Medicare"
                    value={newClient.name}
                    onChange={(v) => setNewClient((c) => ({ ...c, name: v }))}
                  />
                  <Field
                    label="Industry (optional)"
                    placeholder="e.g. Healthcare & Wellness"
                    value={newClient.industry}
                    onChange={(v) => setNewClient((c) => ({ ...c, industry: v }))}
                  />
                  <Field
                    label="Joined / Started date"
                    type="date"
                    value={newClient.start_date}
                    onChange={(v) => setNewClient((c) => ({ ...c, start_date: v }))}
                  />
                  <Field
                    label="Custom slug (optional)"
                    placeholder="auto-generated from name"
                    value={newClient.slug}
                    onChange={(v) => setNewClient((c) => ({ ...c, slug: v }))}
                  />
                  <Field
                    label="Display order"
                    type="number"
                    placeholder={String(data.clients.length + 1)}
                    value={newClient.display_order}
                    onChange={(v) => setNewClient((c) => ({ ...c, display_order: v }))}
                  />
                </div>
                <label className="block space-y-1.5">
                  <span className="block text-[10px] font-semibold uppercase tracking-[0.22em] text-[#D4A63D]">
                    Description / Brand Overview (optional)
                  </span>
                  <textarea
                    rows={2}
                    value={newClient.description}
                    onChange={(e) => setNewClient((c) => ({ ...c, description: e.target.value }))}
                    placeholder="Official brand introduction displayed in Container 03"
                    className="w-full px-3.5 py-2.5 text-sm text-[#F5EBDD]"
                  />
                </label>
                <div>
                  <button
                    type="submit"
                    disabled={busyAction === 'add-client'}
                    className="btn-gold disabled:opacity-50"
                  >
                    {busyAction === 'add-client' ? 'Adding client…' : 'Add client'}
                  </button>
                </div>
              </form>
            </section>

            {/* Per-Client Unified Management Cards */}
            <div className="space-y-4">
              {data.clients.map((c) => {
                const existingProfile = data.clientProfiles.find((p) => p.client_id === c.id);
                const clientProjectsForCard = data.clientProjects.filter(
                  (p) => p.client_id === c.id,
                );
                const clientHighlightsForCard = data.clientPublicHighlights.filter(
                  (h) => h.client_id === c.id,
                );
                const featuredProjectSetting =
                  data.siteSettings.find((s) => s.key === `client_featured_project:${c.id}`)
                    ?.value ?? '';
                const publicSocialSetting =
                  data.siteSettings.find((s) => s.key === `client_public_social_stats:${c.id}`)
                    ?.value ?? '';

                return (
                  <ClientCardEditor
                    key={c.id}
                    client={c}
                    existingProfile={existingProfile ?? null}
                    clientProjects={clientProjectsForCard}
                    timelineCount={clientHighlightsForCard.length}
                    featuredProjectSetting={featuredProjectSetting}
                    publicSocialSetting={publicSocialSetting}
                    onJumpToProjects={() => {
                      setProjectSearch(c.name);
                      setProjectPage(1);
                      setTab('projects');
                    }}
                    onOutcome={handleApiOutcome}
                    onReload={reloadAfterMutation}
                    onFlash={flash}
                    onRequestConfirm={requestConfirm}
                  />
                );
              })}
            </div>

            {/* Dedicated Client Project Timeline Manager (Container 05) */}
            <section className="panel p-6 space-y-5">
              <div className="border-b border-[#D4A63D]/25 pb-3.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[#D4A63D]">
                  Container 05 · Project Timeline
                </p>
                <h2 className="font-display text-2xl text-[#F3CD75] mt-0.5">
                  Client Project Timeline ({data.clientPublicHighlights.length})
                </h2>
                <p className="text-xs text-[#F5EBDD]/75 mt-1">
                  Manage milestones, product-related updates, campaign updates, completed
                  deliverables, project progress, and optional Cloudflare R2 / embed media
                  attachments. Entries marked <strong>Public</strong> &amp;{' '}
                  <strong>Published</strong> appear in the client&apos;s Container 05 Project
                  Timeline.
                </p>
              </div>

              <div className="admin-subcard p-4 space-y-4">
                <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#F3CD75]">
                  Add Project Timeline Entry
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <label className="block space-y-1.5">
                    <span className="block text-[10px] font-semibold uppercase tracking-[0.22em] text-[#D4A63D]">
                      Client
                    </span>
                    <select
                      value={newHighlight.client_id}
                      onChange={(e) =>
                        setNewHighlight((h) => ({
                          ...h,
                          client_id: e.target.value,
                          client_project_id: '',
                        }))
                      }
                      className="w-full px-3.5 py-2.5 text-sm text-[#F5EBDD]"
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
                    label="Milestone / Update Title"
                    placeholder="e.g. Healthcare Product Line Rollout"
                    value={newHighlight.title}
                    onChange={(v) => setNewHighlight((h) => ({ ...h, title: v }))}
                  />
                  <label className="block space-y-1.5">
                    <span className="block text-[10px] font-semibold uppercase tracking-[0.22em] text-[#D4A63D]">
                      Entry Category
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
                      className="w-full px-3.5 py-2.5 text-sm text-[#F5EBDD]"
                    >
                      {TIMELINE_ENTRY_TYPES.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Field
                    label="Milestone Date"
                    type="date"
                    value={newHighlight.display_date}
                    onChange={(v) => setNewHighlight((h) => ({ ...h, display_date: v }))}
                  />
                  <label className="block sm:col-span-2 space-y-1.5">
                    <span className="block text-[10px] font-semibold uppercase tracking-[0.22em] text-[#D4A63D]">
                      Associated Client Project (optional)
                    </span>
                    <select
                      value={newHighlight.client_project_id}
                      onChange={(e) =>
                        setNewHighlight((h) => ({ ...h, client_project_id: e.target.value }))
                      }
                      className="w-full px-3.5 py-2.5 text-sm text-[#F5EBDD]"
                    >
                      <option value="">General client timeline update (no specific project)</option>
                      {data.clientProjects
                        .filter((p) => !newHighlight.client_id || p.client_id === newHighlight.client_id)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.project_name} ({p.is_published ? 'Published' : 'Draft'})
                          </option>
                        ))}
                    </select>
                  </label>
                </div>

                <label className="block space-y-1.5">
                  <span className="block text-[10px] font-semibold uppercase tracking-[0.22em] text-[#D4A63D]">
                    Description (Product updates, campaign notes, deliverables, or progress)
                  </span>
                  <textarea
                    rows={2}
                    value={newHighlight.description}
                    onChange={(e) => setNewHighlight((h) => ({ ...h, description: e.target.value }))}
                    placeholder="Describe milestone progress, product launch details, or completed deliverables"
                    className="w-full px-3.5 py-2.5 text-sm text-[#F5EBDD]"
                  />
                </label>

                <UploadField
                  label="Optional Media Attachment (Cloudflare R2 Image/Video or Embed URL)"
                  category="public-highlights"
                  url={newHighlight.media_url}
                  onChange={(v) => setNewHighlight((h) => ({ ...h, media_url: v }))}
                  onMediaAssetChange={(id) =>
                    setNewHighlight((h) => ({ ...h, media_asset_id: id }))
                  }
                  onFlash={flash}
                  onUnauthorized={handleSessionExpired}
                />

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap gap-4 text-xs text-[#F5EBDD]/90">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={newHighlight.is_public}
                        onChange={(e) =>
                          setNewHighlight((h) => ({ ...h, is_public: e.target.checked }))
                        }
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
                      />
                      Published to Container 05 Timeline
                    </label>
                  </div>
                  <button
                    type="button"
                    disabled={busyAction === 'add-timeline'}
                    onClick={() =>
                      void runWithSubmitLock('add-timeline', async () => {
                        if (!newHighlight.client_id || !newHighlight.title.trim()) {
                          return flash('Client and timeline title are required.');
                        }
                        let resolvedMediaId = newHighlight.media_asset_id;
                        if (newHighlight.media_url.trim() && !resolvedMediaId) {
                          const prepared = await prepareAndSyncMediaUrl(
                            newHighlight.media_url,
                            'public-highlights',
                            newHighlight.title.trim(),
                            newHighlight.is_public && newHighlight.is_published,
                            flash,
                            handleSessionExpired,
                            null,
                            data.mediaAssets,
                          );
                          if (!prepared.ok) return;
                          resolvedMediaId = prepared.mediaAssetId ?? null;
                        }
                        const res = await createClientHighlightApi({
                          clientId: newHighlight.client_id,
                          clientProjectId: newHighlight.client_project_id || null,
                          title: newHighlight.title.trim(),
                          description: newHighlight.description.trim() || null,
                          highlightType: newHighlight.highlight_type,
                          displayDate: newHighlight.display_date || null,
                          mediaAssetId: resolvedMediaId ?? null,
                          displayOrder: data.clientPublicHighlights.length + 1,
                          isPublic: newHighlight.is_public,
                          isPublished: newHighlight.is_published,
                        });
                        if (handleApiOutcome(res, 'Client timeline entry saved to Neon.')) {
                          setNewHighlight((h) => ({
                            ...h,
                            client_project_id: '',
                            title: '',
                            description: '',
                            display_date: '',
                            media_url: '',
                            media_asset_id: null,
                            is_public: true,
                            is_published: true,
                          }));
                          await reloadAfterMutation();
                        }
                      })
                    }
                    className="btn-gold !py-2 !px-4 !text-xs disabled:opacity-50"
                  >
                    {busyAction === 'add-timeline' ? 'Saving…' : 'Add Timeline Entry'}
                  </button>
                </div>
              </div>

              {/* Filter & List of Existing Client Timeline Entries */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#D4A63D]">
                    Recorded Timeline Entries
                  </span>
                  <select
                    aria-label="Filter timeline entries by client"
                    value={timelineFilterClientId}
                    onChange={(e) => setTimelineFilterClientId(e.target.value)}
                    className="px-3 py-1.5 text-xs text-[#F5EBDD]"
                  >
                    <option value="">All clients ({data.clientPublicHighlights.length})</option>
                    {data.clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                {data.clientPublicHighlights
                  .filter(
                    (hl) => !timelineFilterClientId || hl.client_id === timelineFilterClientId,
                  )
                  .map((hl) => {
                    const linkedProj = hl.client_project_id
                      ? data.clientProjects.find((p) => p.id === hl.client_project_id)
                      : null;
                    return (
                      <div
                        key={hl.id}
                        className="admin-card p-3.5 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="text-xs space-y-1 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-[#F5EBDD] font-semibold text-sm">{hl.title}</p>
                            <span className="rounded bg-[#710F1B] border border-[#D4A63D]/45 px-2 py-0.5 text-[#F3CD75] uppercase text-[10px]">
                              {getTimelineTypeLabel(hl.highlight_type)}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] uppercase border ${
                                hl.is_public && hl.is_published
                                  ? 'border-emerald-400/55 bg-emerald-950/60 text-emerald-200'
                                  : 'border-[#D4A63D]/40 bg-[#180609]/80 text-[#F3CD75]'
                              }`}
                            >
                              {hl.is_public && hl.is_published ? 'Published' : 'Draft / Private'}
                            </span>
                          </div>
                          <p className="text-[#F5EBDD]/75">
                            <span className="text-[#F3CD75] font-medium">
                              {data.clients.find((c) => c.id === hl.client_id)?.name ??
                                hl.client_id}
                            </span>
                            {hl.display_date ? ` · ${hl.display_date.slice(0, 10)}` : ''}
                            {linkedProj ? ` · Project: ${linkedProj.project_name}` : ''}
                            {hl.media_asset_id ? ' · Media Attached' : ''}
                          </p>
                          {hl.description && (
                            <p className="text-[#F5EBDD]/70 line-clamp-2">{hl.description}</p>
                          )}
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
                                    ? 'Timeline entry published to Container 05.'
                                    : 'Timeline entry unpublished.',
                                )
                              ) {
                                await reloadAfterMutation();
                              }
                            }}
                            className="btn-gold !py-1.5 !px-3 !text-[10px]"
                          >
                            {hl.is_public && hl.is_published ? 'Unpublish' : 'Publish Publicly'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              requestConfirm({
                                title: 'Delete Timeline Entry',
                                message: `Permanently delete timeline entry "${hl.title}" from Neon?`,
                                confirmLabel: 'Delete Entry',
                                onConfirm: async () => {
                                  const res = await deleteClientHighlightApi(hl.id);
                                  if (handleApiOutcome(res, 'Timeline entry deleted.')) {
                                    await reloadAfterMutation();
                                  }
                                },
                              })
                            }
                            className="btn-danger !py-1.5 !px-3 !text-[10px]"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </section>
          </div>
        )}

        {/* ==================== CLIENT PROJECTS ==================== */}
        {tab === 'projects' && (
          <div className="space-y-6">
            {/* Portfolio Projects Summary Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="admin-card px-4 py-3.5">
                <p className="text-[10px] uppercase tracking-[0.22em] text-[#D4A63D]">
                  Total Projects
                </p>
                <p className="font-display text-3xl text-[#F3CD75] mt-1">
                  {data.clientProjects.length}
                </p>
              </div>
              <div className="admin-card px-4 py-3.5">
                <p className="text-[10px] uppercase tracking-[0.22em] text-[#D4A63D]">
                  Published Live
                </p>
                <p className="font-display text-3xl text-emerald-300 mt-1">
                  {publishedProjectsCount}
                </p>
              </div>
              <div className="admin-card px-4 py-3.5">
                <p className="text-[10px] uppercase tracking-[0.22em] text-[#D4A63D]">
                  Drafts Hidden
                </p>
                <p className="font-display text-3xl text-[#F5EBDD] mt-1">{draftProjectsCount}</p>
              </div>
              <div className="admin-card px-4 py-3.5">
                <p className="text-[10px] uppercase tracking-[0.22em] text-[#D4A63D]">
                  Active Clients
                </p>
                <p className="font-display text-3xl text-[#F3CD75] mt-1">
                  {activeClients.length}
                </p>
              </div>
            </div>

            {/* Add New Client Project Panel */}
            <section className="panel p-6 space-y-5">
              <div className="border-b border-[#D4A63D]/25 pb-3.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[#D4A63D]">
                  Container 03 · Our Work
                </p>
                <h2 className="font-display text-2xl text-[#F3CD75] mt-0.5">
                  Add Client Project
                </h2>
                <p className="text-xs text-[#F5EBDD]/70 mt-1">
                  Attach a client record from Neon, select the platform, connect an Instagram Reel /
                  YouTube link or Cloudflare R2 MP4 video, and upload a thumbnail.
                </p>
              </div>

              <div className="admin-subcard p-4 space-y-4">
                <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#F3CD75]">
                  1 · Project Identity &amp; Details
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* 1. Client — dynamically populated from actual active Neon client records */}
                  <label className="block space-y-1.5">
                    <span className="block text-[10px] font-semibold uppercase tracking-[0.22em] text-[#D4A63D]">
                      Client
                    </span>
                    <select
                      aria-label="Client"
                      value={newProject.client_id}
                      onChange={(e) => setNewProject((p) => ({ ...p, client_id: e.target.value }))}
                      className="w-full px-3.5 py-2.5 text-sm text-[#F5EBDD]"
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
                  <label className="block space-y-1.5">
                    <span className="block text-[10px] font-semibold uppercase tracking-[0.22em] text-[#D4A63D]">
                      Platform
                    </span>
                    <select
                      aria-label="Platform"
                      value={newProject.platform}
                      onChange={(e) => setNewProject((p) => ({ ...p, platform: e.target.value }))}
                      className="w-full px-3.5 py-2.5 text-sm text-[#F5EBDD]"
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
                    placeholder="e.g. Festive Heritage Campaign"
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
                  placeholder="Short summary of deliverables, campaign direction, or results"
                  value={newProject.project_description}
                  onChange={(v) => setNewProject((p) => ({ ...p, project_description: v }))}
                />
              </div>

              <div className="space-y-3.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#F3CD75]">
                  2 · Project Media &amp; Cloudflare R2 Uploads
                </p>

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
              </div>

              <div className="admin-subcard p-4 flex flex-wrap items-end justify-between gap-4">
                {/* 8. Publication Status */}
                <label className="block flex-1 min-w-[220px] max-w-sm space-y-1.5">
                  <span className="block text-[10px] font-semibold uppercase tracking-[0.22em] text-[#D4A63D]">
                    Publication Status
                  </span>
                  <select
                    aria-label="Publication Status"
                    value={newProject.is_published ? 'published' : 'draft'}
                    onChange={(e) =>
                      setNewProject((p) => ({ ...p, is_published: e.target.value === 'published' }))
                    }
                    className="w-full px-3.5 py-2.5 text-sm text-[#F5EBDD]"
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
                      const selectedClient = activeClients.find(
                        (c) => c.id === newProject.client_id,
                      );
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
            </section>

            {/* Saved Client Projects Directory */}
            <section className="panel p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D4A63D]/25 pb-3">
                <div>
                  <h2 className="font-display text-2xl text-[#F3CD75]">
                    Saved Client Projects ({data.clientProjects.length})
                  </h2>
                  <p className="text-xs text-[#F5EBDD]/70 mt-0.5">
                    Inspect uploaded Cloudflare R2 media, connected Instagram/YouTube URLs,
                    publication state, and edit any project directly below.
                  </p>
                </div>
              </div>

              {data.clientProjects.length === 0 ? (
                <div className="admin-subcard p-8 text-center space-y-2">
                  <Briefcase size={24} className="mx-auto text-[#D4A63D]/70" />
                  <p className="text-sm text-[#F5EBDD]/85 font-medium">
                    No client projects recorded yet
                  </p>
                  <p className="text-xs text-[#F5EBDD]/55">
                    Use the form above to add your first client project to Neon.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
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
                      onRequestConfirm={requestConfirm}
                    />
                  ))}
                </div>
              )}
            </section>
          </div>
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
          </div>
        </main>
      </div>

      {/* Royal Crimson & Antique Gold Confirmation Dialog */}
      <AdminConfirmModal dialog={confirmDialog} onClose={() => setConfirmDialog(null)} />
    </div>
  );
}

// ============================================================================
// SUB-EDITORS (ALL PERSISTING DIRECTLY TO NEON VIA /api/admin/*)
// ============================================================================

const ClientCardEditor = memo(function ClientCardEditor({
  client,
  existingProfile,
  clientProjects,
  timelineCount,
  featuredProjectSetting,
  publicSocialSetting,
  onJumpToProjects,
  onOutcome,
  onReload,
  onFlash,
  onRequestConfirm,
}: {
  client: NeonClient;
  existingProfile: {
    onboarding_date: string | null;
    first_project_video_url: string | null;
    video_thumbnail_url: string | null;
    social_stats: Record<string, string | number>;
  } | null;
  clientProjects: NeonClientProject[];
  timelineCount: number;
  featuredProjectSetting: string;
  publicSocialSetting: string;
  onJumpToProjects: () => void;
  onOutcome: <T>(res: ApiResult<T>, successMessage?: string) => boolean;
  onReload: () => Promise<void>;
  onFlash: (msg: string) => void;
  onRequestConfirm: (dialog: ConfirmDialogState) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [savingClient, setSavingClient] = useState(false);
  const [savingShowcase, setSavingShowcase] = useState(false);

  const [name, setName] = useState(client.name);
  const [industry, setIndustry] = useState(client.industry ?? '');
  const [logoUrl, setLogoUrl] = useState(client.logo_url ?? '');
  const [description, setDescription] = useState(client.description ?? '');
  const [startDate, setStartDate] = useState(toDateInputValue(client.start_date));
  const [displayOrder, setDisplayOrder] = useState(String(client.display_order ?? 0));
  const [isActive, setIsActive] = useState(client.is_active);

  // Featured first published project video selector (references existing client_projects only)
  const [featuredProjectId, setFeaturedProjectId] = useState(featuredProjectSetting);

  // Verified manual Social Media Dashboard stats (no auto-generated figures)
  const parsedInitialSocial = useMemo(() => {
    if (publicSocialSetting.trim()) {
      try {
        const parsed = JSON.parse(publicSocialSetting) as { stats?: Record<string, string> };
        if (parsed?.stats && typeof parsed.stats === 'object') {
          return {
            published: true,
            rows: Object.entries(parsed.stats).map(([key, value]) => ({
              key,
              value: String(value ?? ''),
            })),
          };
        }
      } catch {
        // Fallback below
      }
    }
    const privateStats = existingProfile?.social_stats
      ? Object.entries(existingProfile.social_stats).map(([key, value]) => ({
          key,
          value: String(value ?? ''),
        }))
      : [];
    return { published: false, rows: privateStats };
  }, [publicSocialSetting, existingProfile]);

  const [socialRows, setSocialRows] = useState<Array<{ key: string; value: string }>>(
    parsedInitialSocial.rows,
  );
  const [publishSocialStats, setPublishSocialStats] = useState<boolean>(
    parsedInitialSocial.published,
  );

  const resolvedLocalLogo = useMemo(
    () => resolveVerifiedClientLogo({ ...client, logo_url: logoUrl || client.logo_url }),
    [client, logoUrl],
  );

  const publishedProjectsCount = clientProjects.filter((p) => p.is_published).length;

  const handleSaveClientInfo = async () => {
    setSavingClient(true);
    try {
      const res = await updateClientApi(client.id, {
        name: name.trim() || client.name,
        industry: industry.trim() || null,
        logoUrl: logoUrl.trim() || null,
        description: description.trim() || null,
        startDate: startDate || null,
        displayOrder: Number.isInteger(parseInt(displayOrder, 10))
          ? parseInt(displayOrder, 10)
          : client.display_order,
        isActive,
      });
      if (onOutcome(res, `Updated ${name.trim() || client.name} in Neon.`)) await onReload();
    } finally {
      setSavingClient(false);
    }
  };

  const handleSaveCorridorShowcase = async () => {
    setSavingShowcase(true);
    try {
      const statsObj: Record<string, string> = {};
      for (const row of socialRows) {
        const k = row.key.trim();
        const v = row.value.trim();
        if (k && v) statsObj[k] = v;
      }
      if (publishSocialStats && Object.keys(statsObj).length === 0) {
        onFlash('Add at least one verified social statistic before publishing to Container 05.');
        return;
      }
      const res = await saveClientCorridorShowcaseApi(client.id, {
        featuredProjectId: featuredProjectId || null,
        publicSocialStats: statsObj,
        publishSocialStats,
      });
      if (onOutcome(res, `Saved Container 05 showcase settings for ${client.name}.`)) {
        await onReload();
      }
    } finally {
      setSavingShowcase(false);
    }
  };

  return (
    <article className="admin-card overflow-hidden">
      <div className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          {resolvedLocalLogo ? (
            <img
              src={resolvedLocalLogo}
              alt={`${client.name} logo`}
              loading="lazy"
              className="w-12 h-12 rounded object-contain border border-[#D4A63D]/45 bg-[#F5EBDD] p-1 shrink-0"
            />
          ) : (
            <div className="w-12 h-12 rounded border border-[#D4A63D]/45 bg-[#180609] flex items-center justify-center font-display text-sm font-bold text-[#F3CD75] shrink-0">
              {client.name.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-xl text-[#F3CD75] leading-tight">{client.name}</h3>
              <span
                className={`rounded-full px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.16em] border ${
                  isActive
                    ? 'border-emerald-400/55 bg-emerald-950/60 text-emerald-200'
                    : 'border-red-400/50 bg-red-950/50 text-red-200'
                }`}
              >
                {isActive ? 'Active' : 'Inactive'}
              </span>
              <span className="rounded bg-[#180609]/80 border border-[#D4A63D]/35 px-2 py-0.5 text-[10px] text-[#D4A63D]">
                Order #{client.display_order}
              </span>
            </div>
            <p className="text-xs text-[#F5EBDD]/75">
              {client.industry || 'Industry not set'}
              {startDate ? ` · Started ${startDate}` : ''} · {clientProjects.length} project
              {clientProjects.length === 1 ? '' : 's'} ({publishedProjectsCount} published) ·{' '}
              {timelineCount} timeline {timelineCount === 1 ? 'entry' : 'entries'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onJumpToProjects}
            className="btn-ghost !py-1.5 !px-3 !text-[10px]"
          >
            View Projects ({clientProjects.length})
          </button>
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            className="btn-gold !py-1.5 !px-3 !text-[10px] inline-flex items-center gap-1"
          >
            <Pencil size={11} />
            <span>{expanded ? 'Close' : 'Manage Client'}</span>
            {expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          </button>
          <button
            type="button"
            onClick={() =>
              onRequestConfirm({
                title: 'Delete Client Record',
                message: `Delete "${client.name}" and its associated records from Neon? This cannot be undone.`,
                confirmLabel: 'Delete Client',
                onConfirm: async () => {
                  const res = await deleteClientApi(client.id);
                  if (onOutcome(res, `Removed ${client.name}.`)) await onReload();
                },
              })
            }
            className="btn-danger !py-1.5 !px-3 !text-[10px]"
          >
            Delete
          </button>
        </div>
      </div>

      {expanded && (
        <div className="border-t border-[#D4A63D]/30 bg-[#22060A]/90 p-4 sm:p-5 space-y-5">
          {/* 1. Shared Client Information (Container 03 + Container 05) */}
          <div className="admin-subcard p-4 space-y-3.5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#F3CD75]">
              1 · Client Information (Container 03 &amp; Container 05)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <Field label="Client name" value={name} onChange={setName} />
              <Field label="Industry" value={industry} onChange={setIndustry} />
              <Field
                label="Joined / Started date"
                type="date"
                value={startDate}
                onChange={setStartDate}
              />
              <Field
                label="Display order"
                type="number"
                value={displayOrder}
                onChange={setDisplayOrder}
              />
              <label className="block sm:col-span-2 space-y-1.5">
                <span className="block text-[10px] font-semibold uppercase tracking-[0.22em] text-[#D4A63D]">
                  Local Client Logo Reference (Stored in frontend/public/assets/clients/ — Never Uploaded to R2)
                </span>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={logoUrl}
                    onChange={(e) => setLogoUrl(e.target.value)}
                    placeholder={resolvedLocalLogo || '/assets/clients/client-01-logo.webp'}
                    className="flex-1 min-w-[200px] px-3 py-2 text-xs font-mono text-[#F5EBDD]"
                  />
                  <select
                    aria-label="Select local logo preset"
                    value={
                      LOCAL_CLIENT_LOGO_PRESETS.some((p) => p.value === logoUrl) ? logoUrl : ''
                    }
                    onChange={(e) => {
                      if (e.target.value) setLogoUrl(e.target.value);
                    }}
                    className="px-3 py-2 text-xs text-[#F5EBDD]"
                  >
                    <option value="">Pick existing local logo…</option>
                    {LOCAL_CLIENT_LOGO_PRESETS.map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
              </label>
            </div>

            <label className="block space-y-1.5">
              <span className="block text-[10px] font-semibold uppercase tracking-[0.22em] text-[#D4A63D]">
                Description / Brand Overview
              </span>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Official brand overview shown in Container 03"
                className="w-full px-3.5 py-2.5 text-sm text-[#F5EBDD]"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="flex items-center gap-2 text-xs text-[#F5EBDD]/90">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                />
                Active client (visible in Container 03 &amp; Container 05)
              </label>
              <button
                type="button"
                disabled={savingClient}
                onClick={() => void handleSaveClientInfo()}
                className="btn-gold !py-2 !px-4 !text-xs"
              >
                {savingClient ? 'Saving…' : 'Save Client Information'}
              </button>
            </div>
          </div>

          {/* 2. Featured First Published Project Video & Verified Social Media Dashboard (Container 05) */}
          <div className="admin-subcard p-4 space-y-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#F3CD75]">
              2 · Container 05 Featured Video &amp; Verified Social Media Dashboard
            </p>

            {/* Featured Video Picker (selects from client's existing projects — zero duplicate video records) */}
            <div className="space-y-1.5">
              <label className="block space-y-1.5">
                <span className="block text-[10px] font-semibold uppercase tracking-[0.22em] text-[#D4A63D]">
                  Featured First Published Project Video (Select from Existing Projects)
                </span>
                <select
                  aria-label="Featured First Published Project Video"
                  value={featuredProjectId}
                  onChange={(e) => setFeaturedProjectId(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm text-[#F5EBDD]"
                >
                  <option value="">
                    Auto-select first published project with video ({publishedProjectsCount} published)
                  </option>
                  {clientProjects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.project_name}
                      {p.platform ? ` · ${p.platform}` : ''} —{' '}
                      {p.is_published ? 'Published' : 'Draft (publish to display publicly)'}
                      {p.first_video_url ? '' : ' · No video attached'}
                    </option>
                  ))}
                </select>
              </label>
              <p className="text-[11px] text-[#F5EBDD]/60">
                References the selected project directly without creating duplicate video records.
              </p>
            </div>

            {/* Verified Manual Social Media Statistics */}
            <div className="border-t border-[#D4A63D]/25 pt-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="block text-[10px] font-semibold uppercase tracking-[0.22em] text-[#D4A63D]">
                    Manual Verified Social Media Statistics
                  </span>
                  <p className="text-[11px] text-[#F5EBDD]/65">
                    Enter verified client metrics manually (e.g. Followers, Reach, Views). Never
                    auto-generated.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSocialRows((rows) => [...rows, { key: '', value: '' }])}
                  className="btn-ghost !py-1.5 !px-3 !text-[10px]"
                >
                  + Add Stat
                </button>
              </div>

              {socialRows.length === 0 ? (
                <p className="text-xs italic text-[#F5EBDD]/50">
                  No verified social metrics added for {client.name} yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {socialRows.map((row, idx) => (
                    <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        value={row.key}
                        placeholder="Metric label (e.g. Instagram Followers)"
                        onChange={(e) =>
                          setSocialRows((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, key: e.target.value } : r)),
                          )
                        }
                        className="sm:col-span-5 px-3 py-2 text-xs text-[#F5EBDD]"
                      />
                      <input
                        type="text"
                        value={row.value}
                        placeholder="Verified value (e.g. 14.2K)"
                        onChange={(e) =>
                          setSocialRows((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, value: e.target.value } : r)),
                          )
                        }
                        className="sm:col-span-5 px-3 py-2 text-xs text-[#F5EBDD]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setSocialRows((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="sm:col-span-2 btn-danger !py-2 !px-2.5 !text-[10px]"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="flex items-center gap-2 text-xs text-[#F5EBDD]/90">
                  <input
                    type="checkbox"
                    checked={publishSocialStats}
                    onChange={(e) => setPublishSocialStats(e.target.checked)}
                  />
                  Publish verified social statistics to Container 05 Social Media Dashboard
                </label>
                <button
                  type="button"
                  disabled={savingShowcase}
                  onClick={() => void handleSaveCorridorShowcase()}
                  className="btn-gold !py-2 !px-4 !text-xs"
                >
                  {savingShowcase ? 'Saving…' : 'Save Featured Video & Social Stats'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </article>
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
  onRequestConfirm,
}: {
  project: NeonClientProject;
  clients: NeonClient[];
  mediaAssets: R2MediaAssetRecord[];
  onOutcome: <T>(res: ApiResult<T>, successMessage?: string) => boolean;
  onReload: () => Promise<void>;
  onFlash: (msg: string) => void;
  onUnauthorized: () => void;
  onRequestConfirm: (dialog: ConfirmDialogState) => void;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showMediaPreview, setShowMediaPreview] = useState(false);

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

  // Inspect connected video & thumbnail sources so admin immediately sees what is uploaded vs empty
  const linkedVideoAsset = useMemo(
    () => (videoMediaId ? mediaAssets.find((m) => m.id === videoMediaId) ?? null : null),
    [videoMediaId, mediaAssets],
  );
  const linkedThumbAsset = useMemo(
    () => (thumbMediaId ? mediaAssets.find((m) => m.id === thumbMediaId) ?? null : null),
    [thumbMediaId, mediaAssets],
  );

  const trimmedVideo = video.trim();
  const videoClassification = useMemo(
    () => (trimmedVideo ? classifyMediaUrl(trimmedVideo) : null),
    [trimmedVideo],
  );
  const isInstagramVideo =
    videoClassification?.kind === 'instagram_embed' ||
    linkedVideoAsset?.source_type === 'instagram_embed';
  const isYoutubeVideo =
    videoClassification?.kind === 'youtube_embed' ||
    linkedVideoAsset?.source_type === 'youtube_embed';
  const isR2Video =
    linkedVideoAsset?.source_type === 'r2_upload' ||
    (!isInstagramVideo &&
      !isYoutubeVideo &&
      Boolean(trimmedVideo) &&
      (/\.r2\.dev\//i.test(trimmedVideo) ||
        /\/api\/media\/(?:admin\/)?[^/]+\/content$/i.test(trimmedVideo)));

  const resolvedThumbPreviewUrl = useMemo(() => {
    if (thumb.trim()) return resolveMediaPreviewUrl(thumb.trim());
    if (linkedThumbAsset) {
      if (linkedThumbAsset.public_url) return resolveMediaPreviewUrl(linkedThumbAsset.public_url);
      if (linkedThumbAsset.visibility === 'public' && linkedThumbAsset.status === 'published') {
        return resolveMediaPreviewUrl(getPublicMediaContentPath(linkedThumbAsset.id));
      }
      return resolveMediaPreviewUrl(getAdminMediaContentUrl(linkedThumbAsset.id));
    }
    return null;
  }, [thumb, linkedThumbAsset]);

  const resolvedVideoPreviewUrl = useMemo(() => {
    if (trimmedVideo) return resolveMediaPreviewUrl(trimmedVideo);
    if (linkedVideoAsset && linkedVideoAsset.source_type === 'r2_upload') {
      if (linkedVideoAsset.public_url) return resolveMediaPreviewUrl(linkedVideoAsset.public_url);
      return resolveMediaPreviewUrl(getAdminMediaContentUrl(linkedVideoAsset.id));
    }
    return null;
  }, [trimmedVideo, linkedVideoAsset]);

  const isR2Thumb =
    linkedThumbAsset?.source_type === 'r2_upload' ||
    /\.r2\.dev\//i.test(thumb.trim()) ||
    /\/api\/media\/(?:admin\/)?[^/]+\/content$/i.test(thumb.trim());

  const handleSave = async () => {
    const validClient = clients.find((c) => c.id === clientId);
    if (!validClient) {
      return onFlash('Select a valid client record from Neon.');
    }
    setSaving(true);
    try {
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
      if (onOutcome(res, 'Project updated in Neon.')) {
        setIsEditing(false);
        await onReload();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <article className="admin-card overflow-hidden">
      {/* Top Gold Accent Bar */}
      <div className="h-[2px] w-full bg-gradient-to-r from-[#D4A63D]/30 via-[#F3CD75]/85 to-[#D4A63D]/30" />

      {/* Always-Visible Project Overview & Media Status Header */}
      <div className="p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row gap-4">
          {/* Thumbnail Preview Box */}
          <div className="w-full sm:w-40 aspect-[16/10] sm:aspect-[4/3] shrink-0 rounded-md overflow-hidden border border-[#D4A63D]/45 bg-[#180609] flex items-center justify-center relative">
            {resolvedThumbPreviewUrl ? (
              <img
                src={resolvedThumbPreviewUrl}
                alt={`${name || project.project_name} thumbnail`}
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="flex flex-col items-center justify-center gap-1 text-center px-3">
                <ImageOff size={20} className="text-[#D4A63D]/45" />
                <span className="text-[10px] uppercase tracking-[0.18em] text-[#F5EBDD]/45">
                  No Thumbnail
                </span>
              </div>
            )}
            {resolvedThumbPreviewUrl && (
              <span className="absolute bottom-1.5 left-1.5 rounded bg-[#180609]/85 border border-[#D4A63D]/50 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-[#F3CD75]">
                {isR2Thumb ? 'R2 Thumb' : 'Linked'}
              </span>
            )}
          </div>

          {/* Identity, Status, Description & Actions */}
          <div className="flex-1 min-w-0 space-y-2.5">
            <div className="flex flex-wrap items-start justify-between gap-2.5">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#F3CD75]">
                    {clientName}
                  </span>
                  {platform ? (
                    <span className="inline-flex items-center gap-1 rounded bg-[#710F1B] border border-[#D4A63D]/55 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#F5EBDD]">
                      {platform}
                    </span>
                  ) : (
                    <span className="rounded border border-dashed border-[#D4A63D]/30 bg-[#180609]/60 px-2 py-0.5 text-[10px] uppercase tracking-[0.14em] text-[#F5EBDD]/50">
                      No Platform
                    </span>
                  )}
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] border ${
                      published
                        ? 'border-emerald-400/60 bg-emerald-950/70 text-emerald-200'
                        : 'border-[#D4A63D]/50 bg-[#180609]/80 text-[#F3CD75]'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        published ? 'bg-emerald-400' : 'bg-[#D4A63D]'
                      }`}
                    />
                    {published ? 'Published' : 'Draft'}
                  </span>
                </div>

                <h3 className="font-display text-xl sm:text-2xl text-[#F5EBDD] leading-snug">
                  {name || project.project_name}
                </h3>
              </div>

              {/* Edit & Delete Buttons */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsEditing((v) => !v)}
                  className="btn-ghost !py-1.5 !px-3 !text-[10px] inline-flex items-center gap-1.5"
                >
                  <Pencil size={12} />
                  <span>{isEditing ? 'Hide Editor' : 'Edit'}</span>
                  {isEditing ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onRequestConfirm({
                      title: 'Delete Client Project',
                      message: `Permanently delete project "${project.project_name}" for ${clientName}?`,
                      confirmLabel: 'Delete Project',
                      onConfirm: async () => {
                        const res = await deleteClientProjectApi(project.id);
                        if (onOutcome(res, 'Project deleted from Neon.')) await onReload();
                      },
                    })
                  }
                  className="btn-danger !py-1.5 !px-3 !text-[10px]"
                >
                  <Trash2 size={12} />
                  <span>Delete</span>
                </button>
              </div>
            </div>

            {/* Project Date + Description */}
            <div className="space-y-1">
              <p className="text-xs text-[#F5EBDD]/85 leading-relaxed">
                {desc.trim() ? (
                  desc
                ) : (
                  <span className="italic text-[#F5EBDD]/45">No project description added yet.</span>
                )}
              </p>
              <p className="inline-flex items-center gap-1.5 text-[11px] text-[#D4A63D]">
                <Calendar size={12} />
                <span>
                  {publishedAt ? `Project Date: ${publishedAt}` : 'Project Date: Not set'}
                </span>
              </p>
            </div>
          </div>
        </div>

        {/* Distinct Media Connection Status Grid (Instagram Reel vs Cloudflare R2 vs Thumbnail vs Empty) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          {/* Connected Video / Reel Box */}
          <div className="rounded-md border border-[#D4A63D]/30 bg-[#180609]/80 p-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#D4A63D]">
                {isInstagramVideo
                  ? 'Instagram Reel URL'
                  : isYoutubeVideo
                    ? 'YouTube Video URL'
                    : isR2Video
                      ? 'Uploaded Cloudflare R2 Media'
                      : 'Project Video Media'}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.14em] border ${
                  isR2Video
                    ? 'border-emerald-400/55 bg-emerald-950/60 text-emerald-200'
                    : isInstagramVideo || isYoutubeVideo
                      ? 'border-[#D4A63D]/60 bg-[#710F1B]/80 text-[#F3CD75]'
                      : trimmedVideo
                        ? 'border-[#D4A63D]/45 bg-[#4A0D16]/70 text-[#F5EBDD]'
                        : 'border-[#D4A63D]/25 bg-[#20060A] text-[#F5EBDD]/50'
                }`}
              >
                {isR2Video && <CheckCircle2 size={10} />}
                {isInstagramVideo && <Instagram size={10} />}
                {isYoutubeVideo && <Youtube size={10} />}
                <span>
                  {isR2Video
                    ? 'R2 Uploaded'
                    : isInstagramVideo
                      ? 'Instagram Connected'
                      : isYoutubeVideo
                        ? 'YouTube Connected'
                        : trimmedVideo
                          ? 'URL Linked'
                          : 'Empty'}
                </span>
              </span>
            </div>

            {resolvedVideoPreviewUrl ? (
              <div className="space-y-1.5">
                <p
                  className="text-xs text-[#F5EBDD]/90 font-mono truncate"
                  title={trimmedVideo || linkedVideoAsset?.object_key || ''}
                >
                  {linkedVideoAsset?.original_filename
                    ? `${linkedVideoAsset.original_filename}${linkedVideoAsset.size_bytes ? ` (${formatBytes(linkedVideoAsset.size_bytes)})` : ''}`
                    : trimmedVideo}
                </p>
                <div className="flex flex-wrap items-center gap-3 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setShowMediaPreview((p) => !p)}
                    className="text-[#F3CD75] hover:underline font-medium"
                  >
                    {showMediaPreview ? 'Hide Media Preview' : 'Preview Media'}
                  </button>
                  <a
                    href={resolvedVideoPreviewUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[#D4A63D] hover:text-[#F3CD75]"
                  >
                    <span>Open URL</span>
                    <ExternalLink size={11} />
                  </a>
                </div>
              </div>
            ) : (
              <p className="text-xs italic text-[#F5EBDD]/45">
                No Instagram Reel, YouTube URL, or Cloudflare R2 video attached yet.
              </p>
            )}
          </div>

          {/* Connected Thumbnail Box */}
          <div className="rounded-md border border-[#D4A63D]/30 bg-[#180609]/80 p-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#D4A63D]">
                Thumbnail Media
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.14em] border ${
                  isR2Thumb
                    ? 'border-emerald-400/55 bg-emerald-950/60 text-emerald-200'
                    : resolvedThumbPreviewUrl
                      ? 'border-[#D4A63D]/55 bg-[#4A0D16]/75 text-[#F3CD75]'
                      : 'border-[#D4A63D]/25 bg-[#20060A] text-[#F5EBDD]/50'
                }`}
              >
                {isR2Thumb ? <CheckCircle2 size={10} /> : <ImageIcon size={10} />}
                <span>
                  {isR2Thumb
                    ? 'R2 Uploaded'
                    : resolvedThumbPreviewUrl
                      ? 'URL Connected'
                      : 'Empty'}
                </span>
              </span>
            </div>

            {resolvedThumbPreviewUrl ? (
              <div className="space-y-1.5">
                <p
                  className="text-xs text-[#F5EBDD]/90 font-mono truncate"
                  title={thumb.trim() || linkedThumbAsset?.object_key || ''}
                >
                  {linkedThumbAsset?.original_filename
                    ? `${linkedThumbAsset.original_filename}${linkedThumbAsset.size_bytes ? ` (${formatBytes(linkedThumbAsset.size_bytes)})` : ''}`
                    : thumb.trim()}
                </p>
                <a
                  href={resolvedThumbPreviewUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] text-[#F3CD75] hover:underline"
                >
                  <span>Open Thumbnail</span>
                  <ExternalLink size={11} />
                </a>
              </div>
            ) : (
              <p className="text-xs italic text-[#F5EBDD]/45">
                No thumbnail image uploaded or linked yet.
              </p>
            )}
          </div>
        </div>

        {/* On-Demand Media Preview Inside Project Card */}
        {showMediaPreview && resolvedVideoPreviewUrl && (
          <div className="rounded-md border border-[#D4A63D]/45 bg-[#180609]/90 p-3 max-w-md space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#F3CD75]">
                Live Project Media Preview
              </span>
              <button
                type="button"
                onClick={() => setShowMediaPreview(false)}
                className="text-[11px] text-[#F5EBDD]/70 hover:text-[#F3CD75]"
              >
                Close
              </button>
            </div>
            <EmbeddedMediaPlayer
              url={trimmedVideo || resolvedVideoPreviewUrl}
              title={name || project.project_name}
              compact
            />
          </div>
        )}
      </div>

      {/* Cleanly Separated Royal Burgundy Edit Form Section */}
      {isEditing && (
        <div className="border-t border-[#D4A63D]/35 bg-[#23060A]/90 p-4 sm:p-5 space-y-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#F3CD75]">
            Edit Project Details &amp; Media
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* 1. Client — dynamically populated from actual Neon client records */}
            <label className="block space-y-1.5">
              <span className="block text-[10px] font-semibold uppercase tracking-[0.22em] text-[#D4A63D]">
                Client
              </span>
              <select
                aria-label="Client"
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm text-[#F5EBDD]"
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
            <label className="block space-y-1.5">
              <span className="block text-[10px] font-semibold uppercase tracking-[0.22em] text-[#D4A63D]">
                Platform
              </span>
              <select
                aria-label="Platform"
                value={platform}
                onChange={(e) => setPlatform(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm text-[#F5EBDD]"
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

          <div className="flex flex-wrap items-end justify-between gap-4 pt-2 border-t border-[#D4A63D]/25">
            {/* 8. Publication Status */}
            <label className="block flex-1 min-w-[220px] max-w-sm space-y-1.5">
              <span className="block text-[10px] font-semibold uppercase tracking-[0.22em] text-[#D4A63D]">
                Publication Status
              </span>
              <select
                aria-label="Publication Status"
                value={published ? 'published' : 'draft'}
                onChange={(e) => setPublished(e.target.value === 'published')}
                className="w-full px-3.5 py-2.5 text-sm text-[#F5EBDD]"
              >
                <option value="draft">Draft (Hidden from public portfolio)</option>
                <option value="published">Published (Visible in public portfolio)</option>
              </select>
            </label>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={saving}
                onClick={() => setIsEditing(false)}
                className="btn-ghost !py-2 !px-4 !text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="btn-gold !py-2 !px-5 !text-xs"
              >
                {saving ? 'Saving…' : 'Save project'}
              </button>
            </div>
          </div>
        </div>
      )}
    </article>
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
    <div className="admin-card p-4 sm:p-5 space-y-3.5">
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
          className="btn-danger !py-2 !px-3 !text-xs"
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
    <div className="admin-card p-4 sm:p-5 space-y-3.5">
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
          className="btn-danger !py-2 !px-3 !text-xs"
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
    <div className="admin-card p-4 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs space-y-1">
          <p className="text-[#F5EBDD] font-semibold text-sm">
            {asset.title || asset.original_filename || asset.external_media_id || asset.id}
          </p>
          <p className="text-[#F5EBDD]/75">
            {asset.source_type} · {asset.category} ·{' '}
            {asset.mime_type
              ? `${asset.mime_type} · ${asset.size_bytes ? formatBytes(asset.size_bytes) : ''}`
              : asset.provider}{' '}
            ·{' '}
            <span className="rounded bg-[#710F1B] border border-[#D4A63D]/45 px-1.5 py-0.5 text-[10px] uppercase text-[#F3CD75]">
              {asset.status}
            </span>{' '}
            ·{' '}
            <span className="rounded bg-[#180609]/80 border border-[#D4A63D]/35 px-1.5 py-0.5 text-[10px] uppercase text-[#D4A63D]">
              {asset.visibility}
            </span>
          </p>
          {asset.object_key && (
            <p className="text-[11px] font-mono text-[#D4A63D]/85">R2 Key: {asset.object_key}</p>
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
                  className="btn-danger !py-1.5 !px-3 !text-[10px]"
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
