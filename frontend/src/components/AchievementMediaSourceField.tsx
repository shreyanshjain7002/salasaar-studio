import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Film,
  Instagram,
  Loader2,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import { EmbeddedMediaPlayer } from '@/components/EmbeddedMediaPlayer';
import { SalasarNativeReelPlayer } from '@/containers/hub/SalasarNativeReelPlayer';
import {
  deleteR2MediaAsset,
  getAdminMediaContentUrl,
  getCachedEmbedValidation,
  getPublicMediaContentPath,
  replaceR2MediaFile,
  resolveMediaPreviewUrl,
  uploadFileToR2,
  validateEmbedWithBackend,
  type R2MediaAssetRecord,
} from '@/services/mediaApi';
import {
  parseSocialEmbedUrl,
  validateDirectUploadFile,
  type ParsedSocialEmbed,
} from '@/utils/mediaEmbed';

function formatByteSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

export type AchievementMediaSourceMode = 'r2_native' | 'instagram_embed';

export interface AchievementMediaSourceFieldProps {
  /** Achievement title used as metadata label during R2 uploads. */
  achievementTitle: string;
  /** Current `achievement_videos.video_url` value (Instagram URL metadata or direct R2 URL). */
  videoUrl: string;
  /** Current `achievement_videos.video_media_id` value (Neon `media_assets.id`). */
  videoMediaId: string | null;
  /** Optional thumbnail preview URL shown as poster in the Native Reel Player preview. */
  thumbnailUrl?: string | null;
  /** Full admin media catalog to resolve existing linked R2 assets. */
  mediaAssets: readonly R2MediaAssetRecord[];
  /** Current active source mode controlled by the parent editor. */
  mode: AchievementMediaSourceMode;
  onModeChange: (mode: AchievementMediaSourceMode) => void;
  onVideoUrlChange: (url: string) => void;
  onVideoMediaIdChange: (mediaId: string | null) => void;
  onFlash: (message: string) => void;
  onUnauthorized: () => void;
}

/**
 * Infers the initial media source mode for an existing achievement record:
 * - `'r2_native'` when `video_media_id` links to an `r2_upload` asset (or `video_url` is a direct R2/MP4 URL).
 * - `'instagram_embed'` otherwise.
 */
export function inferAchievementMediaSourceMode(
  videoMediaId: string | null | undefined,
  videoUrl: string | null | undefined,
  mediaAssets: readonly R2MediaAssetRecord[],
): AchievementMediaSourceMode {
  if (videoMediaId) {
    const asset = mediaAssets.find((m) => m.id === videoMediaId);
    if (asset?.source_type === 'r2_upload') return 'r2_native';
    if (asset?.source_type === 'instagram_embed' || asset?.source_type === 'youtube_embed') {
      return 'instagram_embed';
    }
  }
  const trimmed = videoUrl?.trim() || '';
  if (
    trimmed &&
    (/\.(mp4|m4v)(\?.*)?$/i.test(trimmed) ||
      /\.r2\.dev\//i.test(trimmed) ||
      /\/api\/media\/(?:admin\/)?[^/]+\/content$/i.test(trimmed))
  ) {
    return 'r2_native';
  }
  return 'instagram_embed';
}

/**
 * Dedicated Studio Admin media source manager for Achievement Videos (Container 06).
 * Cleanly separates:
 * - A. Native R2 Video (direct MP4 upload to Cloudflare R2 `salasar-studio-assets` + live SALASAR Native Reel preview + preserved Instagram source metadata)
 * - B. Instagram Embed (validates official Instagram Reel URL without converting or downloading it)
 */
export const AchievementMediaSourceField = memo(function AchievementMediaSourceField({
  achievementTitle,
  videoUrl,
  videoMediaId,
  thumbnailUrl,
  mediaAssets,
  mode,
  onModeChange,
  onVideoUrlChange,
  onVideoMediaIdChange,
  onFlash,
  onUnauthorized,
}: AchievementMediaSourceFieldProps) {
  const [r2Uploading, setR2Uploading] = useState(false);
  const [r2Progress, setR2Progress] = useState(0);
  const [uploadedRecord, setUploadedRecord] = useState<R2MediaAssetRecord | null>(null);
  const [r2Status, setR2Status] = useState<
    | { kind: 'idle' }
    | { kind: 'success'; message: string }
    | { kind: 'error'; message: string }
  >({ kind: 'idle' });
  const [showNativePreview, setShowNativePreview] = useState(false);

  const [embedState, setEmbedState] = useState<
    | { status: 'idle' }
    | {
        status: 'valid';
        embed: ParsedSocialEmbed;
        validatedBy: 'backend' | 'client-fallback' | 'client-instant';
      }
    | { status: 'invalid'; message: string }
  >({ status: 'idle' });
  const [showEmbedPreview, setShowEmbedPreview] = useState(false);

  const uploadAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      uploadAbortRef.current?.abort();
      uploadAbortRef.current = null;
    };
  }, []);

  // Resolve active R2 video record from newly uploaded state or Neon catalog
  const activeR2Asset = useMemo(() => {
    if (uploadedRecord && (!videoMediaId || uploadedRecord.id === videoMediaId)) {
      return uploadedRecord;
    }
    if (videoMediaId) {
      const fromCatalog = mediaAssets.find(
        (m) => m.id === videoMediaId && m.source_type === 'r2_upload',
      );
      if (fromCatalog) return fromCatalog;
    }
    return null;
  }, [uploadedRecord, videoMediaId, mediaAssets]);

  // Resolve playback URL for admin pre-publish preview in Native R2 mode
  const nativePreviewSrc = useMemo(() => {
    if (activeR2Asset) {
      if (activeR2Asset.public_url) {
        return resolveMediaPreviewUrl(activeR2Asset.public_url);
      }
      if (activeR2Asset.visibility === 'public' && activeR2Asset.status === 'published') {
        return resolveMediaPreviewUrl(getPublicMediaContentPath(activeR2Asset.id));
      }
      return resolveMediaPreviewUrl(getAdminMediaContentUrl(activeR2Asset.id));
    }
    const trimmed = videoUrl.trim();
    if (
      trimmed &&
      (/\.(mp4|m4v)(\?.*)?$/i.test(trimmed) ||
        /\.r2\.dev\//i.test(trimmed) ||
        /\/api\/media\/(?:admin\/)?[^/]+\/content$/i.test(trimmed))
    ) {
      return resolveMediaPreviewUrl(trimmed);
    }
    return null;
  }, [activeR2Asset, videoUrl]);

  const resolvedPoster = useMemo(() => resolveMediaPreviewUrl(thumbnailUrl), [thumbnailUrl]);

  // Validate Instagram Embed URL only when in Instagram Embed mode
  useEffect(() => {
    setShowEmbedPreview(false);
    if (mode !== 'instagram_embed') {
      setEmbedState({ status: 'idle' });
      return;
    }

    const trimmed = videoUrl.trim();
    if (!trimmed) {
      setEmbedState({ status: 'idle' });
      return;
    }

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

    const instant = parseSocialEmbedUrl(trimmed);
    if (instant.valid) {
      setEmbedState({ status: 'valid', embed: instant.data, validatedBy: 'client-instant' });
    } else {
      setEmbedState({ status: 'invalid', message: instant.message });
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void validateEmbedWithBackend(trimmed, controller.signal)
        .then(({ result, validatedBy }) => {
          if (controller.signal.aborted) return;
          if (result.valid) {
            setEmbedState({ status: 'valid', embed: result.data, validatedBy });
          } else {
            setEmbedState({ status: 'invalid', message: result.message });
          }
        })
        .catch(() => {});
    }, 350);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [mode, videoUrl]);

  const handleR2Mp4Upload = async (file: File, replaceExisting: boolean) => {
    if (r2Uploading) return;

    // Strictly allow MP4 video files for Native R2 Video uploads
    const check = validateDirectUploadFile(file);
    const isMp4Video =
      file.type.toLowerCase() === 'video/mp4' || /\.mp4$/i.test(file.name);
    if (!check.valid || !isMp4Video) {
      const msg = !check.valid
        ? check.message
        : 'Please select an MP4 video file (.mp4, up to 100 MB) for Native R2 Video.';
      setR2Status({ kind: 'error', message: msg });
      onFlash(msg);
      return;
    }

    const controller = new AbortController();
    uploadAbortRef.current = controller;
    setR2Uploading(true);
    setR2Progress(0);
    setR2Status({ kind: 'idle' });

    const assetTitle = achievementTitle.trim() || file.name;
    const res =
      replaceExisting && activeR2Asset?.id
        ? await replaceR2MediaFile({
            mediaId: activeR2Asset.id,
            file,
            category: 'achievements',
            title: assetTitle,
            visibility: 'public',
            status: 'published',
            onProgress: setR2Progress,
            signal: controller.signal,
          })
        : await uploadFileToR2({
            file,
            category: 'achievements',
            title: assetTitle,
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
      onFlash('Upload cancelled.');
      return;
    }

    if (res.authRequired) {
      onUnauthorized();
      return;
    }

    if (res.ok && res.data) {
      setUploadedRecord(res.data);
      onVideoMediaIdChange(res.data.id);

      // Preserve any existing Instagram URL as source metadata; otherwise set the public R2 path
      const existingParsed = parseSocialEmbedUrl(videoUrl.trim());
      if (!existingParsed.valid) {
        const deliveryPath =
          res.data.public_url || getPublicMediaContentPath(res.data.id);
        onVideoUrlChange(deliveryPath);
      }

      setShowNativePreview(true);
      const msg = `${replaceExisting ? 'Replaced' : 'Uploaded'} "${res.data.original_filename || file.name}" in Cloudflare R2 (${formatByteSize(res.data.size_bytes ?? file.size)} · ready to preview & save).`;
      setR2Status({ kind: 'success', message: msg });
      onFlash(msg);
    } else {
      setR2Status({ kind: 'error', message: res.message });
      onFlash(res.message);
    }
  };

  const handleRemoveR2Video = async () => {
    if (!activeR2Asset && !videoMediaId) return;
    if (!window.confirm('Detach and remove this uploaded R2 video?')) return;

    if (activeR2Asset?.id) {
      const res = await deleteR2MediaAsset(activeR2Asset.id);
      if (res.authRequired) {
        onUnauthorized();
        return;
      }
      if (!res.ok) {
        // Still allow detaching from achievement if referenced elsewhere; inform admin clearly
        setR2Status({ kind: 'error', message: res.message });
        onFlash(res.message);
        return;
      }
    }

    setUploadedRecord(null);
    onVideoMediaIdChange(null);
    setShowNativePreview(false);
    // Keep preserved Instagram URL if present; clear R2 content path if it pointed to the deleted object
    if (!parseSocialEmbedUrl(videoUrl.trim()).valid) {
      onVideoUrlChange('');
    }
    setR2Status({ kind: 'success', message: 'R2 video removed.' });
  };

  return (
    <div className="border border-gold/30 bg-[#180609]/65 p-3.5 rounded-sm space-y-3">
      {/* Mode Header & Source Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="block text-[10px] uppercase tracking-[0.06em] text-gold/90 font-semibold">
            Achievement Video Source
          </span>
          <p className="text-[13px] text-[#F5EBDD]/65 mt-0.5">
            {mode === 'r2_native'
              ? 'Plays directly in the custom SALASAR Studio 9:16 Native Reel Player (no Instagram UI).'
              : 'Plays using the official Instagram Reel embed fallback.'}
          </p>
        </div>

        <div className="inline-flex rounded-sm border border-gold/40 bg-black/60 p-0.5">
          <button
            type="button"
            onClick={() => onModeChange('r2_native')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.06em] rounded-sm transition-colors ${
              mode === 'r2_native'
                ? 'bg-[#710F1B] text-[#F3CD75] border border-[#D4A63D]/70'
                : 'text-[#F5EBDD]/70 hover:text-[#F5EBDD]'
            }`}
          >
            <Film size={12} />
            <span>Native R2 Video</span>
          </button>
          <button
            type="button"
            onClick={() => onModeChange('instagram_embed')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.06em] rounded-sm transition-colors ${
              mode === 'instagram_embed'
                ? 'bg-[#710F1B] text-[#F3CD75] border border-[#D4A63D]/70'
                : 'text-[#F5EBDD]/70 hover:text-[#F5EBDD]'
            }`}
          >
            <Instagram size={12} />
            <span>Instagram Embed</span>
          </button>
        </div>
      </div>

      {mode === 'r2_native' ? (
        <div className="space-y-3">
          {/* Active Source Badge + Upload Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[10px] uppercase tracking-[0.06em] text-[#F3CD75] bg-[#4A0D16] border border-[#D4A63D]/55 rounded-sm">
              <Film size={11} />
              <span>Native R2 MP4 · salasar-studio-assets</span>
            </span>

            <label className="btn-ghost !py-1.5 !px-3 !text-xs cursor-pointer inline-flex items-center gap-1.5">
              <Upload size={12} />
              <span>
                {r2Uploading
                  ? `Uploading ${r2Progress}%…`
                  : activeR2Asset
                    ? 'Replace MP4 in R2'
                    : 'Upload MP4 to R2'}
              </span>
              <input
                type="file"
                accept="video/mp4,.mp4"
                className="hidden"
                disabled={r2Uploading}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void handleR2Mp4Upload(file, Boolean(activeR2Asset));
                }}
              />
            </label>

            {r2Uploading && (
              <button
                type="button"
                onClick={() => uploadAbortRef.current?.abort()}
                className="btn-ghost !py-1.5 !px-2.5 !text-xs !border-amber-400/60 !text-amber-200"
              >
                Cancel
              </button>
            )}

            {!r2Uploading && nativePreviewSrc && (
              <button
                type="button"
                onClick={() => setShowNativePreview((prev) => !prev)}
                className="btn-ghost !py-1.5 !px-3 !text-xs inline-flex items-center gap-1.5 !border-[#D4A63D]/70 !text-[#F3CD75]"
              >
                <Eye size={12} />
                <span>{showNativePreview ? 'Hide Player Preview' : 'Preview Native Reel'}</span>
              </button>
            )}

            {!r2Uploading && (activeR2Asset || videoMediaId) && (
              <button
                type="button"
                onClick={() => void handleRemoveR2Video()}
                className="btn-ghost !py-1.5 !px-2.5 !text-xs !border-red-400/50 !text-red-300 inline-flex items-center gap-1"
              >
                <Trash2 size={12} />
                <span>Remove R2 Video</span>
              </button>
            )}
          </div>

          {/* Live Upload Progress Bar */}
          {r2Uploading && (
            <div className="space-y-1">
              <div className="h-1.5 w-full bg-black/70 border border-gold/25 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#D4A63D] to-[#F3CD75] transition-all duration-150"
                  style={{ width: `${Math.max(4, r2Progress)}%` }}
                />
              </div>
              <p className="text-[13px] text-[#F3CD75] inline-flex items-center gap-1.5">
                <Loader2 size={11} className="animate-spin" />
                <span>Uploading verified MP4 directly to Cloudflare R2 ({r2Progress}%)…</span>
              </p>
            </div>
          )}

          {/* Linked R2 Metadata Summary */}
          {activeR2Asset && (
            <div className="px-3 py-2 bg-black/50 border border-[#D4A63D]/35 rounded-sm text-[13px] text-[#F5EBDD]/85 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-emerald-300">
                <CheckCircle2 size={13} />
                <span className="font-medium text-[#F5EBDD]">
                  {activeR2Asset.original_filename || activeR2Asset.title || 'Uploaded MP4'}
                </span>
              </span>
              <span className="text-[#F5EBDD]/65">
                {[
                  activeR2Asset.mime_type || 'video/mp4',
                  activeR2Asset.size_bytes ? formatByteSize(activeR2Asset.size_bytes) : null,
                  `${activeR2Asset.status} · ${activeR2Asset.visibility}`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </div>
          )}

          {r2Status.kind !== 'idle' && (
            <p
              className={`text-xs flex items-center gap-1.5 ${
                r2Status.kind === 'error' ? 'text-red-300' : 'text-emerald-300'
              }`}
            >
              {r2Status.kind === 'error' ? <AlertCircle size={13} /> : <CheckCircle2 size={13} />}
              <span>{r2Status.message}</span>
            </p>
          )}

          {/* Optional Original Instagram Source URL Metadata (Preserved without Downloading/Scraping) */}
          <label className="block">
            <span className="block text-[10px] uppercase tracking-[0.06em] text-gold/75 mb-1">
              Original Instagram / Source URL (Optional Metadata — Never Played Instead of R2)
            </span>
            <input
              type="text"
              value={videoUrl}
              onChange={(e) => onVideoUrlChange(e.target.value)}
              placeholder="Optional: https://www.instagram.com/reel/... (preserved as reference metadata)"
              className="w-full bg-black/60 border border-gold/25 px-3 py-1.5 text-xs text-[#F5EBDD]/90 focus:border-gold focus:outline-none"
            />
          </label>

          {/* Pre-Publish Native Reel Player Preview */}
          {showNativePreview && nativePreviewSrc && (
            <div className="pt-2 border-t border-gold/20">
              <p className="text-[10px] uppercase tracking-[0.06em] text-[#F3CD75] mb-2">
                Pre-Publish Preview · SALASAR Native Reel Player (9:16)
              </p>
              <SalasarNativeReelPlayer
                src={nativePreviewSrc}
                title={achievementTitle || 'Achievement Reel Preview'}
                poster={resolvedPoster}
                className="max-w-[260px] mx-auto"
              />
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[10px] uppercase tracking-[0.06em] text-[#F3CD75] bg-[#4A0D16] border border-[#D4A63D]/55 rounded-sm">
              <Instagram size={11} />
              <span>Official Instagram Embed</span>
            </span>
            <span className="text-[10px] text-[#F5EBDD]/60">
              Embeds officially without downloading or converting to MP4
            </span>
          </div>

          <input
            type="text"
            value={videoUrl}
            onChange={(e) => {
              onVideoUrlChange(e.target.value);
              // Clear any previous R2 link when explicitly pasting an Instagram embed URL
              if (activeR2Asset) {
                setUploadedRecord(null);
                onVideoMediaIdChange(null);
              }
            }}
            placeholder="https://www.instagram.com/reel/..."
            className="w-full bg-black/60 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD] focus:border-gold focus:outline-none"
          />

          {embedState.status === 'valid' && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-300">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 size={13} />
                <span>
                  Verified {embedState.embed.embedMetadata.providerLabel} ({embedState.validatedBy})
                </span>
              </span>
              <button
                type="button"
                onClick={() => setShowEmbedPreview((p) => !p)}
                className="inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.06em] text-[#F3CD75] hover:text-white"
              >
                <RefreshCw size={11} />
                <span>{showEmbedPreview ? 'Hide Embed Preview' : 'Preview Embed'}</span>
              </button>
            </div>
          )}

          {embedState.status === 'invalid' && (
            <p className="text-xs text-red-300 flex items-center gap-1.5">
              <AlertCircle size={13} />
              <span>{embedState.message}</span>
            </p>
          )}

          {showEmbedPreview && embedState.status === 'valid' && (
            <div className="pt-2 border-t border-gold/20 max-w-sm mx-auto">
              <EmbeddedMediaPlayer
                url={embedState.embed.sourceUrl}
                title={achievementTitle || 'Instagram Embed Preview'}
                compact
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
});
