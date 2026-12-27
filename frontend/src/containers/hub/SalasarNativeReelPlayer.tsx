import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AlertCircle,
  Loader2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';

export interface SalasarNativeReelPlayerProps {
  src: string;
  title: string;
  poster?: string | null;
  autoPlay?: boolean;
  /** Optional subtle top-left badge (e.g. #01 / #02 / #03 achievement rank). */
  topLeftBadge?: ReactNode;
  /** Optional container sizing override (defaults to vertical 9:16 responsive frame). */
  className?: string;
}

function formatMediaTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const totalSec = Math.floor(seconds);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

interface SafariVideoElement extends HTMLVideoElement {
  webkitEnterFullscreen?: () => void;
}

/**
 * Custom SALASAR Studio 9:16 Native HTML5 Reel Player for Cloudflare R2-hosted MP4 videos.
 *
 * Brand & safety guarantees:
 * - Styled strictly in Royal Crimson (#4A0D16), Deep Burgundy (#710F1B), Dark Maroon (#180609),
 *   Antique Gold (#D4A63D), Golden Highlight (#F3CD75), and Warm Ivory (#F5EBDD).
 * - Zero Instagram headers, handles, "View Profile" buttons, likes, comments, captions, or links.
 * - Clicking the video toggles play/pause locally; NEVER redirects or opens external URLs.
 * - Uses `preload="metadata"` so browsers stream via HTTP Range requests on playback/seeking.
 */
export function SalasarNativeReelPlayer({
  src,
  title,
  poster,
  autoPlay = false,
  topLeftBadge,
  className = '',
}: SalasarNativeReelPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(autoPlay);
  const [isBuffering, setIsBuffering] = useState(false);
  const [isEnded, setIsEnded] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [reloadNonce, setReloadNonce] = useState(0);

  // Reset playback state cleanly whenever source changes
  useEffect(() => {
    setIsPlaying(false);
    setIsBuffering(false);
    setIsEnded(false);
    setHasError(false);
    setCurrentTime(0);
    setDuration(0);
  }, [src, reloadNonce]);

  // Track browser fullscreen state
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onFullscreenChange = () => {
      setIsFullscreen(document.fullscreenElement === containerRef.current);
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  // Optional autoPlay (muted by default if browser blocks unmuted autoplay)
  useEffect(() => {
    if (!autoPlay || hasError) return;
    const video = videoRef.current;
    if (!video) return;

    let cancelled = false;
    video.muted = isMuted;
    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        if (cancelled) return;
        // Fallback: retry muted autoplay if browser autoplay policy rejected unmuted playback
        video.muted = true;
        setIsMuted(true);
        video.play().catch(() => {
          if (!cancelled) setIsPlaying(false);
        });
      });
    }
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlay, src, reloadNonce]);

  const togglePlayPause = useCallback(() => {
    const video = videoRef.current;
    if (!video || hasError) return;

    if (video.ended || isEnded) {
      video.currentTime = 0;
      setIsEnded(false);
      setIsBuffering(true);
      void video.play().catch(() => {
        setIsBuffering(false);
        setIsPlaying(false);
      });
      return;
    }

    if (video.paused) {
      setIsBuffering(true);
      void video.play().catch(() => {
        setIsBuffering(false);
        setIsPlaying(false);
      });
    } else {
      video.pause();
    }
  }, [hasError, isEnded]);

  const handleReplay = useCallback(() => {
    const video = videoRef.current;
    if (!video || hasError) return;
    video.currentTime = 0;
    setCurrentTime(0);
    setIsEnded(false);
    setIsBuffering(true);
    void video.play().catch(() => {
      setIsBuffering(false);
      setIsPlaying(false);
    });
  }, [hasError]);

  const toggleMute = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    const nextMuted = !video.muted;
    video.muted = nextMuted;
    setIsMuted(nextMuted);
  }, []);

  const handleSeek = useCallback((nextTime: number) => {
    const video = videoRef.current;
    if (!video || !Number.isFinite(nextTime)) return;
    video.currentTime = nextTime;
    setCurrentTime(nextTime);
    if (isEnded && nextTime < (video.duration || 0)) {
      setIsEnded(false);
    }
  }, [isEnded]);

  const toggleFullscreen = useCallback(() => {
    const container = containerRef.current;
    const video = videoRef.current as SafariVideoElement | null;
    if (!container) return;

    if (typeof document !== 'undefined' && document.fullscreenElement === container) {
      void document.exitFullscreen?.().catch(() => {});
      return;
    }

    if (typeof container.requestFullscreen === 'function') {
      void container.requestFullscreen().catch(() => {
        if (video && typeof video.webkitEnterFullscreen === 'function') {
          video.webkitEnterFullscreen();
        }
      });
      return;
    }

    if (video && typeof video.webkitEnterFullscreen === 'function') {
      video.webkitEnterFullscreen();
    }
  }, []);

  const handleRetry = useCallback(() => {
    setHasError(false);
    setReloadNonce((n) => n + 1);
  }, []);

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      ref={containerRef}
      data-player="salasar-native-reel"
      className={`group/reel relative w-full aspect-[9/16] overflow-hidden bg-[#180609] border border-[#D4A63D]/55 rounded-sm shadow-[0_18px_42px_rgba(0,0,0,0.65)] select-none ${
        isFullscreen ? 'flex items-center justify-center !max-w-none !max-h-none bg-[#0D0305]' : ''
      } ${className}`}
    >
      {hasError ? (
        <div
          role="alert"
          className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center bg-gradient-to-b from-[#4A0D16] via-[#2B070E] to-[#180609]"
        >
          <span className="w-12 h-12 rounded-full border border-[#D4A63D]/65 bg-[#180609]/85 flex items-center justify-center text-[#F3CD75]">
            <AlertCircle size={22} />
          </span>
          <div className="space-y-1 max-w-xs">
            <p className="text-sm font-semibold text-[#F5EBDD]">Video Unavailable</p>
            <p className="text-xs text-[#F5EBDD]/75 leading-relaxed">
              Unable to load this SALASAR Studio reel right now. Please try again.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRetry}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-semibold uppercase tracking-[0.06em] text-[#F3CD75] border border-[#D4A63D]/70 bg-[#710F1B]/90 hover:bg-[#710F1B] hover:border-[#F3CD75] rounded-sm transition-colors"
          >
            <RotateCcw size={12} />
            <span>Retry Playback</span>
          </button>
        </div>
      ) : (
        <>
          <video
            key={`${src}-${reloadNonce}`}
            ref={videoRef}
            src={src}
            poster={poster ?? undefined}
            muted={isMuted}
            playsInline
            preload="metadata"
            aria-label={title}
            onClick={togglePlayPause}
            onPlay={() => {
              setIsPlaying(true);
              setIsEnded(false);
            }}
            onPlaying={() => {
              setIsPlaying(true);
              setIsBuffering(false);
            }}
            onPause={() => {
              setIsPlaying(false);
              setIsBuffering(false);
            }}
            onWaiting={() => setIsBuffering(true)}
            onCanPlay={() => setIsBuffering(false)}
            onLoadedMetadata={(e) => {
              const vid = e.currentTarget;
              if (Number.isFinite(vid.duration)) setDuration(vid.duration);
            }}
            onTimeUpdate={(e) => {
              setCurrentTime(e.currentTarget.currentTime);
            }}
            onEnded={() => {
              setIsPlaying(false);
              setIsBuffering(false);
              setIsEnded(true);
            }}
            onError={() => {
              setIsPlaying(false);
              setIsBuffering(false);
              setHasError(true);
            }}
            className={`w-full h-full cursor-pointer bg-[#180609] ${
              isFullscreen ? 'object-contain' : 'object-cover'
            }`}
          />

          {/* Top-left rank badge slot (stays unobstructed above the video) */}
          {topLeftBadge && (
            <div className="pointer-events-none absolute top-3 left-3 z-20">{topLeftBadge}</div>
          )}

          {/* Buffering / loading indicator */}
          {isBuffering && (
            <div
              aria-live="polite"
              className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-[#180609]/45"
            >
              <span className="w-12 h-12 rounded-full border border-[#D4A63D]/70 bg-[#4A0D16]/90 flex items-center justify-center text-[#F3CD75] shadow-[0_0_24px_rgba(212,166,61,0.35)]">
                <Loader2 size={22} className="animate-spin" />
              </span>
            </div>
          )}

          {/* Center Play / Replay call-to-action when paused or ended */}
          {!isPlaying && !isBuffering && (
            <button
              type="button"
              onClick={isEnded ? handleReplay : togglePlayPause}
              aria-label={isEnded ? `Replay ${title}` : `Play ${title}`}
              className="absolute inset-0 z-10 flex items-center justify-center bg-gradient-to-b from-[#180609]/15 via-[#180609]/25 to-[#180609]/55 transition-colors hover:bg-[#180609]/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F3CD75]"
            >
              <span className="w-16 h-16 rounded-full bg-gradient-to-b from-[#710F1B] to-[#4A0D16] text-[#F3CD75] border border-[#F3CD75]/85 flex items-center justify-center shadow-[0_0_32px_rgba(212,166,61,0.48)] transition-transform duration-300 group-hover/reel:scale-105">
                {isEnded ? (
                  <RotateCcw size={22} />
                ) : (
                  <Play size={22} fill="currentColor" className="ml-0.5" />
                )}
              </span>
            </button>
          )}

          {/* Minimal Royal Crimson & Antique Gold Control Bar */}
          <div
            onClick={(e) => e.stopPropagation()}
            className={`absolute inset-x-0 bottom-0 z-20 px-3 pt-7 pb-2.5 bg-gradient-to-t from-[#180609]/95 via-[#180609]/[0.72] to-transparent transition-opacity duration-200 ${
              isPlaying
                ? 'opacity-95 sm:opacity-0 sm:group-hover/reel:opacity-100 sm:focus-within:opacity-100'
                : 'opacity-100'
            }`}
          >
            {/* Seekable Timeline */}
            <div className="mb-2 flex items-center gap-2">
              <input
                type="range"
                min={0}
                max={duration > 0 ? duration : 0}
                step={0.1}
                value={Math.min(currentTime, duration || 0)}
                onChange={(e) => handleSeek(parseFloat(e.target.value))}
                aria-label={`Seek ${title}`}
                disabled={duration <= 0}
                style={{
                  background: `linear-gradient(to right, #F3CD75 0%, #D4A63D ${progressPct}%, rgba(245, 235, 221, 0.22) ${progressPct}%, rgba(245, 235, 221, 0.22) 100%)`,
                }}
                className="w-full h-1.5 rounded-full appearance-none cursor-pointer accent-[#F3CD75] disabled:cursor-default"
              />
            </div>

            {/* Action Buttons Row */}
            <div className="flex items-center justify-between gap-2 text-[#F5EBDD]">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={togglePlayPause}
                  aria-label={isPlaying ? `Pause ${title}` : `Play ${title}`}
                  className="w-8 h-8 rounded-sm border border-[#D4A63D]/55 bg-[#4A0D16]/90 hover:bg-[#710F1B] hover:border-[#F3CD75] text-[#F3CD75] flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F3CD75]"
                >
                  {isPlaying ? <Pause size={14} /> : <Play size={14} fill="currentColor" className="ml-0.5" />}
                </button>

                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={isMuted ? `Unmute ${title}` : `Mute ${title}`}
                  className="w-8 h-8 rounded-sm border border-[#D4A63D]/45 bg-[#180609]/85 hover:bg-[#4A0D16] hover:border-[#F3CD75] text-[#F5EBDD] hover:text-[#F3CD75] flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F3CD75]"
                >
                  {isMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                </button>

                <button
                  type="button"
                  onClick={handleReplay}
                  aria-label={`Replay ${title}`}
                  className="w-8 h-8 rounded-sm border border-[#D4A63D]/45 bg-[#180609]/85 hover:bg-[#4A0D16] hover:border-[#F3CD75] text-[#F5EBDD] hover:text-[#F3CD75] flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F3CD75]"
                >
                  <RotateCcw size={13} />
                </button>

                <span className="ml-1 text-[13px] font-medium tabular-nums tracking-[0.06em] text-[#F5EBDD]/85">
                  {formatMediaTime(currentTime)} / {formatMediaTime(duration)}
                </span>
              </div>

              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={isFullscreen ? `Exit fullscreen for ${title}` : `Fullscreen ${title}`}
                className="w-8 h-8 rounded-sm border border-[#D4A63D]/45 bg-[#180609]/85 hover:bg-[#4A0D16] hover:border-[#F3CD75] text-[#F5EBDD] hover:text-[#F3CD75] flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F3CD75]"
              >
                {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
