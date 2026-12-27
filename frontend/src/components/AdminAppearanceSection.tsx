import { useCallback, useEffect, useRef, useState } from 'react';
import {
  applyPublicAppearanceUpdate,
  emitDataRefresh,
  resolvePublicMediaDeliveryUrl,
} from '@/lib/data';
import {
  discardDraftBackgroundApi,
  fetchAdminAppearanceApi,
  publishBackgroundApi,
  removeActiveBackgroundApi,
  resetPortfolioHeadingColorApi,
  resolveAdminMediaUrl,
  retryAppearanceCleanupApi,
  saveBackgroundFitApi,
  savePortfolioHeadingColorApi,
  uploadDraftBackgroundApi,
  type AdminAppearanceState,
} from '@/services/adminApi';
import {
  DEFAULT_HEADING_HEX,
  PORTFOLIO_HEADING_PRESETS,
  hexToRgb,
  hslToRgb,
  isValidHex6,
  normalizeHex6,
  readRecentHeadingColors,
  recordRecentHeadingColor,
  rgbToHex,
  rgbToHsl,
} from '@/utils/colorConversion';

function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function readLocalImageDimensions(file: File): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const dims = { width: img.naturalWidth, height: img.naturalHeight };
      URL.revokeObjectURL(objectUrl);
      resolve(dims);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(null);
    };
    img.src = objectUrl;
  });
}

interface AdminAppearanceSectionProps {
  onFlash: (message: string) => void;
  onUnauthorized: () => void;
}

export function AdminAppearanceSection({
  onFlash,
  onUnauthorized,
}: AdminAppearanceSectionProps) {
  const [loading, setLoading] = useState(true);
  const [state, setState] = useState<AdminAppearanceState | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Background upload state (strictly staged as draft until explicit publish)
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [selectedFit, setSelectedFit] = useState<'cover' | 'contain'>('cover');
  const [localDraftPreviewUrl, setLocalDraftPreviewUrl] = useState<string | null>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);
  const localDraftPreviewRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const replaceLocalDraftPreview = useCallback((nextUrl: string | null) => {
    if (localDraftPreviewRef.current && localDraftPreviewRef.current !== nextUrl) {
      URL.revokeObjectURL(localDraftPreviewRef.current);
    }
    localDraftPreviewRef.current = nextUrl;
    setLocalDraftPreviewUrl(nextUrl);
  }, []);

  // PORTFOLIO 3D heading colour picker state (live preview separate from published Neon value)
  const [draftHex, setDraftHex] = useState<string>(DEFAULT_HEADING_HEX);
  const [hexInput, setHexInput] = useState<string>(DEFAULT_HEADING_HEX);
  const [recentColors, setRecentColors] = useState<string[]>(() => readRecentHeadingColors());
  const [savingColor, setSavingColor] = useState(false);

  const loadAppearance = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const res = await fetchAdminAppearanceApi();
    setLoading(false);

    if (res.sessionExpired) {
      onUnauthorized();
      return;
    }
    if (!res.ok || !res.data) {
      setErrorMsg(res.message);
      return;
    }

    setState(res.data);
    setSelectedFit(res.data.backgroundFit);
    const savedHex = normalizeHex6(res.data.portfolioHeadingColor) ?? DEFAULT_HEADING_HEX;
    setDraftHex(savedHex);
    setHexInput(savedHex);
  }, [onUnauthorized]);

  useEffect(() => {
    void loadAppearance();
    return () => {
      uploadAbortRef.current?.abort();
      if (localDraftPreviewRef.current) {
        URL.revokeObjectURL(localDraftPreviewRef.current);
        localDraftPreviewRef.current = null;
      }
    };
  }, [loadAppearance]);

  const limits = state?.limits ?? {
    maxBytes: 25 * 1024 * 1024,
    minWidth: 1280,
    minHeight: 720,
    maxWidth: 8192,
    maxHeight: 8192,
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
  };

  const applyServerState = (next: AdminAppearanceState, message: string, refreshPublic: boolean) => {
    setState(next);
    setSelectedFit(next.backgroundFit);
    const savedHex = normalizeHex6(next.portfolioHeadingColor) ?? DEFAULT_HEADING_HEX;
    setDraftHex(savedHex);
    setHexInput(savedHex);
    setErrorMsg(null);
    setSuccessMsg(message);
    onFlash(message);
    if (refreshPublic) {
      const publicBgUrl = next.activeBackground
        ? resolvePublicMediaDeliveryUrl(
            next.activeBackground.publicUrl || `/api/media/${next.activeBackground.id}/content`,
          )
        : null;
      // Instant 0ms update of the live main-page store + background preload into browser cache
      applyPublicAppearanceUpdate({
        background:
          next.activeBackground && publicBgUrl
            ? {
                id: next.activeBackground.id,
                url: publicBgUrl,
                mimeType: next.activeBackground.mimeType ?? null,
                sizeBytes: next.activeBackground.sizeBytes ?? null,
                width: next.activeBackground.width ?? null,
                height: next.activeBackground.height ?? null,
                updatedAt: next.activeBackground.updatedAt ?? null,
              }
            : null,
        backgroundFit: next.backgroundFit,
        portfolioHeadingColor: savedHex,
        defaultHeadingColor: next.defaultHeadingColor,
        updatedAt: next.updatedAt,
      });
      if (publicBgUrl && typeof Image !== 'undefined') {
        const preloader = new Image();
        preloader.decoding = 'async';
        preloader.src = publicBgUrl;
      }
      emitDataRefresh();
    }
  };

  // ---- BACKGROUND UPLOAD / PUBLISH / REPLACE / REMOVE HANDLERS ----

  const handleSelectBackgroundFile = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const allowed = new Set(limits.allowedMimeTypes);
    if (!allowed.has(file.type.toLowerCase())) {
      setErrorMsg(
        'Unsupported format. Upload a high-resolution JPEG, PNG, or WebP image (SVG and GIF are not permitted).',
      );
      return;
    }

    if (file.size > limits.maxBytes) {
      const limitMb = Math.round(limits.maxBytes / (1024 * 1024));
      setErrorMsg(`File is too large (${formatBytes(file.size)}). Maximum allowed size is ${limitMb} MB.`);
      return;
    }

    const dims = await readLocalImageDimensions(file);
    if (dims) {
      if (dims.width < limits.minWidth || dims.height < limits.minHeight) {
        setErrorMsg(
          `Image resolution (${dims.width}×${dims.height}) is too small and would pixelate on desktop displays. Minimum resolution is ${limits.minWidth}×${limits.minHeight}.`,
        );
        return;
      }
      if (dims.width > limits.maxWidth || dims.height > limits.maxHeight) {
        setErrorMsg(
          `Image resolution (${dims.width}×${dims.height}) exceeds the maximum supported ${limits.maxWidth}×${limits.maxHeight} (8K) limit.`,
        );
        return;
      }
    }

    const instantBlobUrl = URL.createObjectURL(file);
    const controller = new AbortController();
    uploadAbortRef.current = controller;
    setUploading(true);
    setUploadProgress(0);

    const res = await uploadDraftBackgroundApi({
      file,
      title: file.name,
      onProgress: setUploadProgress,
      signal: controller.signal,
    });

    setUploading(false);
    uploadAbortRef.current = null;

    if (res.sessionExpired) {
      URL.revokeObjectURL(instantBlobUrl);
      onUnauthorized();
      return;
    }
    if (!res.ok || !res.data) {
      URL.revokeObjectURL(instantBlobUrl);
      if (res.code !== 'UPLOAD_CANCELLED') {
        setErrorMsg(res.message);
      } else {
        setSuccessMsg(res.message);
      }
      return;
    }

    // Reuse local memory object URL for instant zero-lag draft preview (no redundant R2 re-download)
    replaceLocalDraftPreview(instantBlobUrl);
    applyServerState(res.data, res.message, false);
  };

  const handlePublishDraft = async () => {
    if (!state?.draftBackground) return;
    if (state.activeBackground) {
      const confirmed = window.confirm(
        `Replace the current active background ("${state.activeBackground.originalFilename || 'Active Background'}") with "${state.draftBackground.originalFilename || 'New Draft'}"?\n\nOnce the new background is active in Neon, the previous image will be automatically deleted from Cloudflare R2.`,
      );
      if (!confirmed) return;
    }

    setBusyAction('publish');
    setErrorMsg(null);
    setSuccessMsg(null);
    const res = await publishBackgroundApi({
      mediaAssetId: state.draftBackground.id,
      backgroundFit: selectedFit,
    });
    setBusyAction(null);

    if (res.sessionExpired) return onUnauthorized();
    if (!res.ok || !res.data) {
      setErrorMsg(res.message);
      return;
    }
    replaceLocalDraftPreview(null);
    applyServerState(res.data, res.message, true);
  };

  const handleDiscardDraft = async () => {
    if (!state?.draftBackground) return;
    if (!window.confirm('Discard the uploaded draft preview? Your current live main page background will not change.')) {
      return;
    }
    setBusyAction('discard');
    setErrorMsg(null);
    const res = await discardDraftBackgroundApi();
    setBusyAction(null);

    if (res.sessionExpired) return onUnauthorized();
    if (!res.ok || !res.data) {
      setErrorMsg(res.message);
      return;
    }
    replaceLocalDraftPreview(null);
    applyServerState(res.data, res.message, false);
  };

  const handleRemoveActive = async () => {
    if (!state?.activeBackground) return;
    if (
      !window.confirm(
        'Remove the active main page background and restore the default plain white (#FFFFFF) background? The image will also be deleted from Cloudflare R2.',
      )
    ) {
      return;
    }

    setBusyAction('remove');
    setErrorMsg(null);
    const res = await removeActiveBackgroundApi();
    setBusyAction(null);

    if (res.sessionExpired) return onUnauthorized();
    if (!res.ok || !res.data) {
      setErrorMsg(res.message);
      return;
    }
    applyServerState(res.data, res.message, true);
  };

  const handleChangeFit = async (nextFit: 'cover' | 'contain') => {
    setSelectedFit(nextFit);
    if (!state?.activeBackground) return;
    setBusyAction('fit');
    setErrorMsg(null);
    const res = await saveBackgroundFitApi(nextFit);
    setBusyAction(null);
    if (res.sessionExpired) return onUnauthorized();
    if (!res.ok || !res.data) {
      setErrorMsg(res.message);
      return;
    }
    applyServerState(res.data, res.message, true);
  };

  const handleRetryCleanup = async () => {
    setBusyAction('cleanup');
    setErrorMsg(null);
    const res = await retryAppearanceCleanupApi();
    setBusyAction(null);
    if (res.sessionExpired) return onUnauthorized();
    if (!res.ok || !res.data) {
      setErrorMsg(res.message);
      return;
    }
    applyServerState(res.data, res.message, false);
  };

  // ---- HEADING COLOUR PICKER HANDLERS ----

  const rgb = hexToRgb(draftHex);
  const hsl = rgbToHsl(rgb);
  const publishedColor = state?.portfolioHeadingColor ?? DEFAULT_HEADING_HEX;
  const colorHasUnsavedChanges = draftHex.toUpperCase() !== publishedColor.toUpperCase();

  const updateDraftColor = (nextHex: string) => {
    const normalized = normalizeHex6(nextHex);
    if (!normalized) return;
    setDraftHex(normalized);
    setHexInput(normalized);
  };

  const handleHexTextChange = (raw: string) => {
    setHexInput(raw);
    const normalized = normalizeHex6(raw);
    if (normalized) {
      setDraftHex(normalized);
    }
  };

  const handleRgbChannelChange = (channel: 'r' | 'g' | 'b', rawVal: string) => {
    const num = Number.parseInt(rawVal, 10);
    if (Number.isNaN(num)) return;
    const nextRgb = { ...rgb, [channel]: Math.max(0, Math.min(255, num)) };
    updateDraftColor(rgbToHex(nextRgb));
  };

  const handleHslChannelChange = (channel: 'h' | 's' | 'l', rawVal: string) => {
    const num = Number.parseInt(rawVal, 10);
    if (Number.isNaN(num)) return;
    const max = channel === 'h' ? 360 : 100;
    const nextHsl = { ...hsl, [channel]: Math.max(0, Math.min(max, num)) };
    updateDraftColor(rgbToHex(hslToRgb(nextHsl)));
  };

  const handleSaveHeadingColor = async () => {
    const normalized = normalizeHex6(hexInput);
    if (!normalized) {
      setErrorMsg('Enter a valid 6-digit HEX colour (e.g. #F5E6C3 or #710F1B).');
      return;
    }
    setSavingColor(true);
    setErrorMsg(null);
    const res = await savePortfolioHeadingColorApi(normalized);
    setSavingColor(false);

    if (res.sessionExpired) return onUnauthorized();
    if (!res.ok || !res.data) {
      setErrorMsg(res.message);
      return;
    }
    setRecentColors(recordRecentHeadingColor(normalized));
    applyServerState(res.data, res.message, true);
  };

  const handleResetHeadingColor = async () => {
    setSavingColor(true);
    setErrorMsg(null);
    const res = await resetPortfolioHeadingColorApi();
    setSavingColor(false);

    if (res.sessionExpired) return onUnauthorized();
    if (!res.ok || !res.data) {
      setErrorMsg(res.message);
      return;
    }
    applyServerState(res.data, res.message, true);
  };

  const activePreviewUrl = resolveAdminMediaUrl(state?.activeBackground?.previewUrl);
  const draftPreviewUrl =
    localDraftPreviewUrl || resolveAdminMediaUrl(state?.draftBackground?.previewUrl);
  const headingPreviewBg = draftPreviewUrl || activePreviewUrl;

  if (loading) {
    return (
      <section className="panel p-6 space-y-3">
        <h2 className="font-display text-xl text-gold">Main Page Appearance</h2>
        <p className="text-sm text-[#F5EBDD]/70">Loading live Neon appearance configuration…</p>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div
          role="alert"
          className="border border-red-400/55 bg-red-950/60 px-4 py-3 text-sm text-red-200 flex items-center justify-between gap-3"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-xs uppercase tracking-widest text-red-200 underline flex-shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="border border-emerald-400/45 bg-emerald-950/45 px-4 py-3 text-sm text-emerald-200"
        >
          {successMsg}
        </div>
      )}

      {/* ==================== 1. MAIN PAGE BACKGROUND MANAGER ==================== */}
      <section className="panel p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gold/20 pb-4">
          <div>
            <h2 className="font-display text-2xl text-gold">Main Page Background</h2>
            <p className="text-xs text-[#F5EBDD]/75 mt-1 max-w-2xl leading-relaxed">
              Controls only the scenery behind the 3D concrete floor, gantry crane, and seven
              containers. Defaults to plain white (<code className="text-gold">#FFFFFF</code>).
              Publishing a new image automatically deletes the replaced background from Cloudflare R2.
            </p>
          </div>
          <span
            className={`px-3 py-1 text-[10px] uppercase tracking-[0.22em] border ${
              state?.activeBackground
                ? 'border-emerald-400/55 bg-emerald-950/50 text-emerald-200'
                : 'border-gold/40 bg-black/40 text-gold'
            }`}
          >
            {state?.activeBackground ? 'Active Custom Background' : 'Default Plain White (#FFFFFF)'}
          </span>
        </div>

        {/* Active vs Draft Side-by-Side Comparison */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Currently Live / Public Background */}
          <div className="border border-gold/30 bg-black/35 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs uppercase tracking-[0.24em] text-gold font-semibold">
                Live Public Background
              </h3>
              {state?.activeBackground && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleRemoveActive}
                  className="btn-ghost !py-1 !px-2.5 !text-[10px] !border-red-400/55 !text-red-300 disabled:opacity-50"
                >
                  {busyAction === 'remove' ? 'Removing…' : 'Remove & Restore White'}
                </button>
              )}
            </div>

            {state?.activeBackground && activePreviewUrl ? (
              <div className="space-y-2.5">
                <div className="relative aspect-video w-full overflow-hidden border border-gold/35 bg-white">
                  <img
                    src={activePreviewUrl}
                    alt={state.activeBackground.originalFilename || 'Active main page background'}
                    className={`w-full h-full ${
                      selectedFit === 'contain' ? 'object-contain' : 'object-cover'
                    }`}
                  />
                </div>
                <div className="text-xs text-[#F5EBDD]/80 space-y-1">
                  <p className="font-medium text-[#F5EBDD] truncate">
                    {state.activeBackground.originalFilename || state.activeBackground.title}
                  </p>
                  <p className="text-[#F5EBDD]/65">
                    {state.activeBackground.width && state.activeBackground.height
                      ? `${state.activeBackground.width} × ${state.activeBackground.height} px · `
                      : ''}
                    {state.activeBackground.mimeType || 'image'} ·{' '}
                    {formatBytes(state.activeBackground.sizeBytes)}
                  </p>
                  {state.activeBackground.objectKey && (
                    <p className="text-[10px] text-gold/70 truncate">
                      R2 Key: {state.activeBackground.objectKey}
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="aspect-video w-full border border-dashed border-gold/35 bg-white flex flex-col items-center justify-center text-center p-6">
                <span className="text-xs uppercase tracking-[0.26em] font-semibold text-[#180609]">
                  Plain White Default
                </span>
                <span className="text-[11px] text-[#4A0D16]/80 mt-1">#FFFFFF · Neutral Studio Background</span>
              </div>
            )}

            {/* Background Framing Mode */}
            <div className="pt-2 border-t border-gold/15 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10px] uppercase tracking-[0.24em] text-gold/80">
                Image Framing
              </span>
              <div className="flex gap-2" role="group" aria-label="Background image framing mode">
                {(['cover', 'contain'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => handleChangeFit(mode)}
                    className={`px-3 py-1 text-[10px] uppercase tracking-[0.2em] border transition-colors ${
                      selectedFit === mode
                        ? 'bg-gold text-[#180609] border-gold font-semibold'
                        : 'bg-black/40 text-[#F5EBDD]/80 border-gold/30 hover:border-gold/70'
                    }`}
                  >
                    {mode === 'cover' ? 'Cover (Fill)' : 'Contain (Full)'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Upload & Unpublished Draft Preview */}
          <div className="border border-gold/30 bg-black/35 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs uppercase tracking-[0.24em] text-gold font-semibold">
                Upload &amp; Draft Preview
              </h3>
              <span className="text-[10px] uppercase tracking-[0.2em] text-[#F5EBDD]/60">
                Not Live Until Published
              </span>
            </div>

            {state?.draftBackground && draftPreviewUrl ? (
              <div className="space-y-3">
                <div className="relative aspect-video w-full overflow-hidden border border-amber-300/60 bg-white">
                  <img
                    src={draftPreviewUrl}
                    alt={state.draftBackground.originalFilename || 'Draft main page background'}
                    className={`w-full h-full ${
                      selectedFit === 'contain' ? 'object-contain' : 'object-cover'
                    }`}
                  />
                  <span className="absolute top-2 left-2 px-2 py-0.5 text-[10px] uppercase tracking-[0.2em] bg-[#180609]/90 border border-amber-300/70 text-amber-200">
                    Draft Preview
                  </span>
                </div>
                <div className="text-xs text-[#F5EBDD]/80 space-y-1">
                  <p className="font-medium text-[#F5EBDD] truncate">
                    {state.draftBackground.originalFilename || state.draftBackground.title}
                  </p>
                  <p className="text-[#F5EBDD]/65">
                    {state.draftBackground.width && state.draftBackground.height
                      ? `${state.draftBackground.width} × ${state.draftBackground.height} px · `
                      : ''}
                    {state.draftBackground.mimeType || 'image'} ·{' '}
                    {formatBytes(state.draftBackground.sizeBytes)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busyAction !== null || uploading}
                    onClick={handlePublishDraft}
                    className="btn-gold !py-2 !px-4 !text-xs disabled:opacity-50"
                  >
                    {busyAction === 'publish'
                      ? 'Publishing…'
                      : state.activeBackground
                        ? 'Publish & Replace Active'
                        : 'Publish to Main Page'}
                  </button>
                  <button
                    type="button"
                    disabled={busyAction !== null || uploading}
                    onClick={handleDiscardDraft}
                    className="btn-ghost !py-2 !px-3 !text-xs disabled:opacity-50"
                  >
                    {busyAction === 'discard' ? 'Discarding…' : 'Discard Draft'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="aspect-video w-full border border-dashed border-gold/30 bg-black/30 flex flex-col items-center justify-center text-center p-5 space-y-2">
                <p className="text-sm text-[#F5EBDD]/85">No draft background staged</p>
                <p className="text-[11px] text-[#F5EBDD]/60 max-w-xs leading-relaxed">
                  Upload a landscape JPEG, PNG, or WebP ({limits.minWidth}×{limits.minHeight} min,
                  up to 8K {limits.maxWidth}×{limits.maxHeight}, max{' '}
                  {Math.round(limits.maxBytes / (1024 * 1024))} MB). Originals are preserved in R2.
                </p>
              </div>
            )}

            {/* File Picker + Live Progress + Cancel */}
            <div className="pt-2 border-t border-gold/15 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  id="main-bg-file-input"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                  disabled={uploading || busyAction !== null}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    void handleSelectBackgroundFile(f);
                  }}
                  className="sr-only"
                />
                <label
                  htmlFor="main-bg-file-input"
                  className={`btn-gold !py-2 !px-4 !text-xs cursor-pointer ${
                    uploading || busyAction !== null ? 'opacity-50 pointer-events-none' : ''
                  }`}
                >
                  {uploading
                    ? `Uploading ${uploadProgress}%…`
                    : state?.draftBackground
                      ? 'Choose Different Draft Image'
                      : state?.activeBackground
                        ? 'Upload Replacement Image'
                        : 'Upload Background Image'}
                </label>

                {uploading && (
                  <button
                    type="button"
                    onClick={() => uploadAbortRef.current?.abort()}
                    className="btn-ghost !py-2 !px-3 !text-xs !border-red-400/50 !text-red-300"
                  >
                    Cancel Upload
                  </button>
                )}
              </div>

              {uploading && (
                <div className="w-full h-1.5 bg-black/60 border border-gold/25 overflow-hidden">
                  <div
                    className="h-full bg-[#F3CD75] transition-all duration-150"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Pending R2 Cleanup Retry Status (only shown if a transient delete retry is queued) */}
        {(state?.pendingCleanupCount ?? 0) > 0 && (
          <div className="border border-amber-400/45 bg-amber-950/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-200">
            <span>
              {state!.pendingCleanupCount} superseded R2 background object
              {state!.pendingCleanupCount === 1 ? '' : 's'} queued for automatic cleanup retry.
            </span>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleRetryCleanup}
              className="btn-ghost !py-1.5 !px-3 !text-[10px]"
            >
              {busyAction === 'cleanup' ? 'Retrying…' : 'Retry Cleanup Now'}
            </button>
          </div>
        )}
      </section>

      {/* ==================== 2. 3D "PORTFOLIO" HEADING COLOUR PICKER ==================== */}
      <section className="panel p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gold/20 pb-4">
          <div>
            <h2 className="font-display text-2xl text-gold">3D “PORTFOLIO” Heading Colour</h2>
            <p className="text-xs text-[#F5EBDD]/75 mt-1 max-w-2xl leading-relaxed">
              Changes only the dimensional 3D <strong>PORTFOLIO</strong> heading colour on the main
              scene. Crane, shipping containers, logo, floor, and all other typography remain
              unchanged.
            </p>
          </div>
          <span className="px-3 py-1 text-[10px] uppercase tracking-[0.22em] border border-gold/40 bg-black/40 text-gold">
            Published: {publishedColor}
          </span>
        </div>

        {/* Live Heading Preview Over Current / Draft Background */}
        <div
          className="relative w-full h-36 sm:h-44 border border-gold/35 overflow-hidden flex items-center justify-center bg-white"
          aria-label="Live preview of 3D PORTFOLIO heading colour"
        >
          {headingPreviewBg && (
            <img
              src={headingPreviewBg}
              alt=""
              aria-hidden="true"
              className={`absolute inset-0 w-full h-full ${
                selectedFit === 'contain' ? 'object-contain' : 'object-cover'
              }`}
            />
          )}
          <div className="relative z-10 flex items-center gap-4 px-6">
            <span
              className="hidden sm:inline-block h-[2px] w-14"
              style={{ backgroundColor: draftHex }}
            />
            <span
              className="font-display font-bold text-4xl sm:text-5xl tracking-[0.24em] select-none"
              style={{
                color: draftHex,
                textShadow: `2px 2px 0 rgba(0,0,0,0.45), 0 4px 14px rgba(0,0,0,0.22)`,
              }}
            >
              PORTFOLIO
            </span>
            <span
              className="hidden sm:inline-block h-[2px] w-14"
              style={{ backgroundColor: draftHex }}
            />
          </div>
          <span className="absolute bottom-2 right-3 text-[10px] uppercase tracking-[0.2em] px-2 py-0.5 bg-[#180609]/80 text-[#F5EBDD]">
            Live Preview · {draftHex}
          </span>
        </div>

        {/* Full-Spectrum Native Picker + HEX + RGB + HSL Controls */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Native Picker & HEX */}
          <div className="border border-gold/25 bg-black/35 p-4 space-y-3">
            <label htmlFor="portfolio-color-native" className="block text-[10px] uppercase tracking-[0.24em] text-gold/80">
              Full-Spectrum Colour Picker
            </label>
            <div className="flex items-center gap-3">
              <input
                id="portfolio-color-native"
                type="color"
                value={draftHex}
                onChange={(e) => updateDraftColor(e.target.value)}
                aria-label="Choose PORTFOLIO heading colour"
                className="w-16 h-12 bg-transparent border border-gold/40 cursor-pointer p-0.5"
              />
              <div className="flex-1">
                <label htmlFor="portfolio-color-hex" className="block text-[10px] uppercase tracking-[0.22em] text-gold/75 mb-1">
                  HEX (#RRGGBB)
                </label>
                <input
                  id="portfolio-color-hex"
                  type="text"
                  value={hexInput}
                  maxLength={7}
                  onChange={(e) => handleHexTextChange(e.target.value)}
                  placeholder="#F5E6C3"
                  className={`w-full bg-black/60 border px-3 py-2 text-sm font-mono text-[#F5EBDD] focus:outline-none ${
                    isValidHex6(hexInput.trim().startsWith('#') ? hexInput.trim() : `#${hexInput.trim()}`)
                      ? 'border-gold/40 focus:border-gold'
                      : 'border-red-400/80 focus:border-red-400'
                  }`}
                />
              </div>
            </div>
          </div>

          {/* RGB Values */}
          <div className="border border-gold/25 bg-black/35 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-[0.24em] text-gold/80">RGB</span>
              <span className="text-[11px] font-mono text-[#F5EBDD]/75">
                rgb({rgb.r}, {rgb.g}, {rgb.b})
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(['r', 'g', 'b'] as const).map((ch) => (
                <label key={ch} className="block">
                  <span className="block text-[10px] uppercase text-gold/70 mb-1">
                    {ch.toUpperCase()}
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={255}
                    value={rgb[ch]}
                    onChange={(e) => handleRgbChannelChange(ch, e.target.value)}
                    aria-label={`RGB ${ch.toUpperCase()} channel`}
                    className="w-full bg-black/60 border border-gold/30 px-2 py-1.5 text-sm font-mono text-[#F5EBDD] focus:border-gold focus:outline-none"
                  />
                </label>
              ))}
            </div>
          </div>

          {/* HSL Values */}
          <div className="border border-gold/25 bg-black/35 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-[0.24em] text-gold/80">HSL</span>
              <span className="text-[11px] font-mono text-[#F5EBDD]/75">
                hsl({hsl.h}°, {hsl.s}%, {hsl.l}%)
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { ch: 'h', label: 'H°', max: 360 },
                  { ch: 's', label: 'S%', max: 100 },
                  { ch: 'l', label: 'L%', max: 100 },
                ] as const
              ).map(({ ch, label, max }) => (
                <label key={ch} className="block">
                  <span className="block text-[10px] uppercase text-gold/70 mb-1">{label}</span>
                  <input
                    type="number"
                    min={0}
                    max={max}
                    value={hsl[ch]}
                    onChange={(e) => handleHslChannelChange(ch, e.target.value)}
                    aria-label={`HSL ${label} channel`}
                    className="w-full bg-black/60 border border-gold/30 px-2 py-1.5 text-sm font-mono text-[#F5EBDD] focus:border-gold focus:outline-none"
                  />
                </label>
              ))}
            </div>
          </div>
        </div>

        {/* Presets & Recently Used Swatches */}
        <div className="space-y-3">
          <div>
            <p className="text-[10px] uppercase tracking-[0.24em] text-gold/80 mb-2">
              Studio &amp; Contrast Presets
            </p>
            <div className="flex flex-wrap gap-2">
              {PORTFOLIO_HEADING_PRESETS.map((preset) => (
                <button
                  key={preset.hex}
                  type="button"
                  onClick={() => updateDraftColor(preset.hex)}
                  title={`${preset.name} (${preset.hex})`}
                  className={`inline-flex items-center gap-2 px-2.5 py-1.5 border text-[11px] transition-colors ${
                    draftHex === preset.hex
                      ? 'border-[#F3CD75] bg-[#4A0D16] text-[#F5EBDD]'
                      : 'border-gold/25 bg-black/40 text-[#F5EBDD]/80 hover:border-gold/60'
                  }`}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-sm border border-white/40 flex-shrink-0"
                    style={{ backgroundColor: preset.hex }}
                  />
                  <span>{preset.name}</span>
                </button>
              ))}
            </div>
          </div>

          {recentColors.length > 0 && (
            <div>
              <p className="text-[10px] uppercase tracking-[0.24em] text-gold/80 mb-2">
                Recently Saved Colours
              </p>
              <div className="flex flex-wrap gap-2">
                {recentColors.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => updateDraftColor(hex)}
                    aria-label={`Select recent colour ${hex}`}
                    className={`inline-flex items-center gap-1.5 px-2 py-1 border text-[11px] font-mono ${
                      draftHex === hex
                        ? 'border-[#F3CD75] bg-[#4A0D16] text-[#F5EBDD]'
                        : 'border-gold/25 bg-black/40 text-[#F5EBDD]/80 hover:border-gold/60'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-sm border border-white/40"
                      style={{ backgroundColor: hex }}
                    />
                    <span>{hex}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Save / Publish & Reset Actions */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-gold/20">
          <button
            type="button"
            disabled={savingColor}
            onClick={handleSaveHeadingColor}
            className="btn-gold !py-2.5 !px-5 !text-xs disabled:opacity-50"
          >
            {savingColor
              ? 'Saving…'
              : colorHasUnsavedChanges
                ? `Save & Publish Colour (${draftHex})`
                : 'Save & Publish Colour'}
          </button>

          <button
            type="button"
            disabled={savingColor || publishedColor === DEFAULT_HEADING_HEX}
            onClick={handleResetHeadingColor}
            className="btn-ghost !py-2.5 !px-4 !text-xs disabled:opacity-45"
          >
            Reset to Original ({DEFAULT_HEADING_HEX})
          </button>
        </div>
      </section>
    </div>
  );
}
