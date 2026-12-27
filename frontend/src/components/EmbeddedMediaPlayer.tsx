import { useEffect, useState } from 'react';
import { AlertCircle, ExternalLink, Film, Instagram, Loader2, Youtube } from 'lucide-react';
import {
  classifyMediaUrl,
  type EmbedAspectRatio,
  type ParsedSocialEmbed,
} from '@/utils/mediaEmbed';

interface EmbeddedMediaPlayerProps {
  url: string | null | undefined;
  title: string;
  poster?: string | null;
  autoPlay?: boolean;
  compact?: boolean;
  className?: string;
}

function getEmbedContainerClasses(aspectRatio: EmbedAspectRatio, compact?: boolean): string {
  if (aspectRatio === '9:16') {
    return compact
      ? 'w-full max-w-[300px] sm:max-w-[340px] mx-auto aspect-[9/16]'
      : 'w-full max-w-[340px] sm:max-w-[390px] mx-auto aspect-[9/16] max-h-[72dvh]';
  }
  if (aspectRatio === '4:5') {
    return compact
      ? 'w-full max-w-[340px] mx-auto aspect-[4/5]'
      : 'w-full max-w-[440px] mx-auto aspect-[4/5] max-h-[72dvh]';
  }
  if (aspectRatio === '1:1') {
    return compact
      ? 'w-full max-w-[340px] mx-auto aspect-square'
      : 'w-full max-w-[460px] mx-auto aspect-square max-h-[72dvh]';
  }
  return compact
    ? 'w-full aspect-video'
    : 'w-full aspect-video max-h-[72dvh]';
}

function OfficialSocialEmbedFrame({
  embed,
  title,
  autoPlay,
  compact,
}: {
  embed: ParsedSocialEmbed;
  title: string;
  autoPlay?: boolean;
  compact?: boolean;
}) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setLoaded(false);
    setFailed(false);
  }, [embed.embedUrl]);

  const isInstagram = embed.provider === 'instagram';
  const iframeSrc =
    embed.provider === 'youtube'
      ? `${embed.embedUrl}?rel=0&modestbranding=1${autoPlay ? '&autoplay=1' : ''}`
      : embed.embedUrl;

  const containerClasses = getEmbedContainerClasses(embed.aspectRatio, compact);

  if (failed) {
    return (
      <div className="w-full min-h-[240px] flex flex-col items-center justify-center gap-3 bg-[#180609] border border-[#D4A63D]/40 rounded-sm p-6 text-center">
        <AlertCircle size={26} className="text-[#F3CD75]" />
        <div className="space-y-1 max-w-md">
          <p className="text-sm font-medium text-[#F5EBDD]">
            This {embed.embedMetadata.providerLabel} is currently unavailable inline.
          </p>
          <p className="text-xs text-[#F5EBDD]/70 leading-relaxed">
            The video may be private, deleted, or restricted from embedding by the creator or your browser&apos;s privacy shield.
          </p>
        </div>
        <a
          href={embed.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-4 py-2 text-[13px] font-semibold uppercase tracking-[0.06em] text-[#F3CD75] border border-[#D4A63D]/65 bg-[#4A0D16]/85 hover:bg-[#710F1B] hover:border-[#F3CD75] rounded-sm transition-colors"
        >
          {isInstagram ? <Instagram size={13} /> : <Youtube size={14} />}
          <span>Watch on {isInstagram ? 'Instagram' : 'YouTube'}</span>
          <ExternalLink size={12} />
        </a>
      </div>
    );
  }

  return (
    <div className="w-full space-y-2.5">
      <div
        className={`relative overflow-hidden bg-[#0E0406] border border-[#D4A63D]/40 rounded-sm shadow-xl ${containerClasses}`}
      >
        {!loaded && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-[#180609]/95 text-[#F3CD75]">
            <Loader2 size={22} className="animate-spin" />
            <span className="text-[13px] uppercase tracking-[0.06em] text-[#F5EBDD]/80">
              Loading {embed.embedMetadata.providerLabel}…
            </span>
          </div>
        )}

        <iframe
          key={iframeSrc}
          src={iframeSrc}
          title={title || embed.embedMetadata.providerLabel}
          loading="lazy"
          allow={
            isInstagram
              ? 'autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share'
              : 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share'
          }
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className="w-full h-full border-0 bg-black"
        />
      </div>

      {/* Subtle graceful fallback option for deleted, private, or embed-blocked items (never raw URL text) */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[13px] text-[#F5EBDD]/70">
        <span className="inline-flex items-center gap-1.5 text-[13px] uppercase tracking-[0.06em] text-[#F3CD75]/90">
          {isInstagram ? <Instagram size={12} /> : <Youtube size={13} />}
          <span>Official {embed.embedMetadata.providerLabel} Embed</span>
        </span>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setFailed(true)}
            className="text-[13px] uppercase tracking-[0.06em] text-[#F5EBDD]/65 hover:text-[#F3CD75] transition-colors"
          >
            Video unavailable?
          </button>
          <a
            href={embed.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[13px] uppercase tracking-[0.06em] text-[#F3CD75] hover:text-white transition-colors"
          >
            <span>Open on {isInstagram ? 'Instagram' : 'YouTube'}</span>
            <ExternalLink size={11} />
          </a>
        </div>
      </div>
    </div>
  );
}

/**
 * Unified responsive media player used across portfolio containers & Admin previews.
 * - Renders official Instagram embed player for Instagram Reels / Posts.
 * - Renders official YouTube embed player for YouTube Videos / Shorts.
 * - Preserves native HTML5 <video> for direct Cloudflare R2 / local MP4 / MOV files.
 * - Never displays raw URLs as main content and gracefully handles invalid/unavailable links.
 */
export function EmbeddedMediaPlayer({
  url,
  title,
  poster,
  autoPlay = false,
  compact = false,
  className = '',
}: EmbeddedMediaPlayerProps) {
  const [directError, setDirectError] = useState(false);
  const classified = classifyMediaUrl(url);

  useEffect(() => {
    setDirectError(false);
  }, [url]);

  if (classified.kind === 'empty') {
    return (
      <div
        className={`w-full aspect-video flex flex-col items-center justify-center gap-2 bg-[#180609] border border-[#D4A63D]/35 rounded-sm p-6 text-center ${className}`}
      >
        <Film size={26} className="text-[#F3CD75]/80" />
        <p className="text-xs text-[#F5EBDD]/70">No video assigned yet.</p>
      </div>
    );
  }

  if (classified.kind === 'invalid_embed') {
    return (
      <div
        className={`w-full min-h-[200px] flex flex-col items-center justify-center gap-2.5 bg-[#180609] border border-[#D4A63D]/40 rounded-sm p-6 text-center ${className}`}
      >
        <AlertCircle size={24} className="text-[#F3CD75]" />
        <p className="text-sm font-medium text-[#F5EBDD]">Video Unavailable</p>
        <p className="text-xs text-[#F5EBDD]/70 max-w-md leading-relaxed">
          {classified.reason}
        </p>
      </div>
    );
  }

  if (classified.kind === 'instagram_embed' || classified.kind === 'youtube_embed') {
    return (
      <div className={`w-full ${className}`}>
        <OfficialSocialEmbedFrame
          embed={classified.embed}
          title={title}
          autoPlay={autoPlay}
          compact={compact}
        />
      </div>
    );
  }

  // Direct R2 / local / IndexedDB video playback
  if (directError) {
    return (
      <div
        className={`aspect-video w-full flex flex-col items-center justify-center gap-3 bg-[#180609] border border-[#D4A63D]/35 rounded-sm p-6 text-center ${className}`}
      >
        <AlertCircle size={24} className="text-[#F3CD75]" />
        <p className="text-sm text-[#F5EBDD]">
          Unable to play this video inline in the current browser.
        </p>
        <p className="text-xs text-[#F5EBDD]/65 max-w-md">
          Ensure the video is available and encoded as browser-compatible MP4 (H.264/AAC).
        </p>
      </div>
    );
  }

  return (
    <video
      key={classified.url}
      src={classified.url}
      poster={poster ?? undefined}
      controls
      autoPlay={autoPlay}
      playsInline
      preload="metadata"
      onError={() => setDirectError(true)}
      className={`w-full max-h-[72dvh] bg-black border border-[#D4A63D]/35 rounded-sm ${className}`}
    />
  );
}

/**
 * Reusable card preview surface for portfolio video cards (Growth, Achievements, Client Work).
 * Prevents feeding Instagram/YouTube URLs into HTML5 <video> tags and automatically shows
 * official YouTube thumbnails or branded Instagram Reel previews when no custom poster is set.
 */
export function MediaThumbnailSurface({
  videoUrl,
  thumbnailUrl,
  title,
  fallbackIcon,
}: {
  videoUrl: string | null | undefined;
  thumbnailUrl?: string | null;
  title: string;
  fallbackIcon?: React.ReactNode;
}) {
  const [thumbError, setThumbError] = useState(false);
  const classified = classifyMediaUrl(videoUrl);

  useEffect(() => {
    setThumbError(false);
  }, [thumbnailUrl, videoUrl]);

  const cleanThumb = thumbnailUrl?.trim() || '';
  if (cleanThumb && !thumbError) {
    return (
      <img
        src={cleanThumb}
        alt={title}
        loading="lazy"
        onError={() => setThumbError(true)}
        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
      />
    );
  }

  if (classified.kind === 'youtube_embed') {
    const ytThumb = classified.embed.embedMetadata.thumbnailUrl;
    if (ytThumb && !thumbError) {
      return (
        <>
          <img
            src={ytThumb}
            alt={title}
            loading="lazy"
            onError={() => setThumbError(true)}
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
          <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-0.5 text-[13px] font-semibold uppercase tracking-[0.06em] text-[#F5EBDD] bg-[#180609]/90 border border-[#D4A63D]/55 rounded-sm">
            <Youtube size={11} className="text-[#F3CD75]" />
            <span>{classified.embed.embedMetadata.providerLabel}</span>
          </span>
        </>
      );
    }
  }

  if (classified.kind === 'instagram_embed') {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#5B1020] via-[#3A0913] to-[#180609] p-4 text-center">
        <Instagram size={28} className="text-[#F3CD75]" />
        <span className="text-[13px] font-semibold uppercase tracking-[0.06em] text-[#F3CD75]">
          {classified.embed.embedMetadata.providerLabel}
        </span>
      </div>
    );
  }

  if (classified.kind === 'invalid_embed') {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 bg-[#180609] p-4 text-center">
        <AlertCircle size={24} className="text-[#F3CD75]/80" />
        <span className="text-[13px] uppercase tracking-[0.06em] text-[#F5EBDD]/70">
          Video Unavailable
        </span>
      </div>
    );
  }

  if (classified.kind === 'direct_video') {
    return (
      <video
        src={`${classified.url}#t=0.1`}
        muted
        playsInline
        preload="metadata"
        className="w-full h-full object-cover pointer-events-none transition-transform duration-500 group-hover:scale-105"
      />
    );
  }

  return (
    <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#4A0D16] to-[#180609]">
      {fallbackIcon ?? <Film size={28} className="text-[#D4A63D]/75" />}
    </div>
  );
}
