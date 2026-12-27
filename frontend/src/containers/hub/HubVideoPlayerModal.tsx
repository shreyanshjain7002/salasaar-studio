import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import { EmbeddedMediaPlayer } from '@/components/EmbeddedMediaPlayer';
import { SalasarNativeReelPlayer } from './SalasarNativeReelPlayer';

export interface ActiveHubVideo {
  url: string;
  title: string;
  subtitle?: string | null;
  poster?: string | null;
  meta?: string | null;
  /** When `'native_r2'`, renders the custom SALASAR Studio 9:16 Native Reel Player (zero social branding). */
  playbackMode?: 'native_r2' | 'embed';
}

interface HubVideoPlayerModalProps {
  video: ActiveHubVideo;
  reducedMotion: boolean;
  onClose: () => void;
}

/**
 * Royal Crimson & Antique Gold video player modal shared across Container 06
 * (Growth BTS Reels & Achievements Showcase).
 */
export function HubVideoPlayerModal({
  video,
  reducedMotion,
  onClose,
}: HubVideoPlayerModalProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const cleanUrl = video.url.trim();
  const isNativeReel = video.playbackMode === 'native_r2';

  useEffect(() => {
    closeRef.current?.focus();
  }, [cleanUrl]);

  return (
    <motion.div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 sm:p-6 bg-[#180609]/90 backdrop-blur-md"
      initial={reducedMotion ? { opacity: 1 } : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
      role="dialog"
      aria-modal="true"
      aria-label={`Playing video: ${video.title}`}
      onClick={onClose}
    >
      <motion.div
        style={{
          background:
            'linear-gradient(180deg, rgba(74, 13, 22, 0.98) 0%, rgba(36, 6, 11, 0.99) 55%, rgba(24, 6, 9, 1) 100%)',
        }}
        className={`relative w-full ${
          isNativeReel ? 'max-w-lg' : 'max-w-4xl'
        } border border-[#D4A63D]/65 shadow-[0_32px_90px_rgba(0,0,0,0.85)] rounded-sm overflow-hidden`}
        initial={reducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 10 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-0.5 w-full bg-gradient-to-r from-[#D4A63D] via-[#F3CD75] to-[#D4A63D]" />

        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-[#D4A63D]/35 bg-[#180609]/90">
          <div className="min-w-0">
            {video.subtitle && (
              <p className="text-[11px] uppercase tracking-[0.28em] text-[#F3CD75] truncate">
                {video.subtitle}
              </p>
            )}
            <h3 className="font-display text-2xl sm:text-3xl text-[#F5EBDD] leading-tight mt-0.5 truncate">
              {video.title}
            </h3>
            {video.meta && (
              <p className="text-xs text-[#F5EBDD]/75 mt-1">{video.meta}</p>
            )}
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close video player"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] uppercase tracking-[0.22em] text-[#F3CD75] border border-[#D4A63D]/60 bg-[#4A0D16]/85 hover:bg-[#710F1B] hover:border-[#F3CD75] transition-colors rounded-sm flex-shrink-0"
          >
            <span className="hidden sm:inline">Close</span>
            <X size={15} />
          </button>
        </div>

        <div className="p-3 sm:p-5 bg-[#180609] max-h-[82dvh] overflow-y-auto">
          {isNativeReel ? (
            <SalasarNativeReelPlayer
              src={cleanUrl}
              title={video.title}
              poster={video.poster}
              autoPlay
              className="max-w-[360px] mx-auto max-h-[72dvh]"
            />
          ) : (
            <EmbeddedMediaPlayer
              url={cleanUrl}
              title={video.title}
              poster={video.poster}
              autoPlay
            />
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
