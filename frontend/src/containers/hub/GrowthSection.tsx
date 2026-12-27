import { useMemo } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, Clapperboard, Play } from 'lucide-react';
import { MediaThumbnailSurface } from '@/components/EmbeddedMediaPlayer';
import type { StudioReel } from '@/lib/data';
import { isSchemaCacheError } from './hubConfig';
import type { ActiveHubVideo } from './HubVideoPlayerModal';

interface GrowthSectionProps {
  reels: StudioReel[];
  loading: boolean;
  error: string | null;
  reducedMotion: boolean;
  onPlayVideo: (video: ActiveHubVideo) => void;
}

const ROYAL_CARD_STYLE = {
  background:
    'linear-gradient(180deg, rgba(74, 13, 22, 0.95) 0%, rgba(40, 7, 13, 0.97) 55%, rgba(24, 6, 9, 0.99) 100%)',
};

/**
 * Container 06 — Section 01: GROWTH (Behind The Scenes)
 * Three EQUAL-sized video cards connected to local `studio_reels` (`public/media/growth-reels/`).
 */
export function GrowthSection({
  reels,
  loading,
  error,
  reducedMotion,
  onPlayVideo,
}: GrowthSectionProps) {
  const activeReels = useMemo(
    () =>
      reels
        .filter((r) => r.is_active !== false)
        .sort((a, b) => a.display_order - b.display_order)
        .slice(0, 3),
    [reels],
  );

  const hardError = Boolean(error) && !isSchemaCacheError(error);

  return (
    <div className="space-y-8">
      {/* Section Header & Editorial Intro */}
      <div className="border-b border-[#D4A63D]/35 pb-6 flex flex-col lg:flex-row lg:items-end justify-between gap-5">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.34em] text-[#F3CD75] font-semibold">
            <Clapperboard size={14} />
            <span>01 · GROWTH · BEHIND THE SCENES</span>
          </div>
          <h2
            className="font-display text-4xl sm:text-5xl font-semibold mt-2 leading-[1.08] text-transparent bg-clip-text"
            style={{
              backgroundImage: 'linear-gradient(180deg, #FFF5D6 0%, #F3CD75 50%, #D4A63D 100%)',
            }}
          >
            The Creative Process Behind Every Frame.
          </h2>
          <p className="mt-3 text-sm sm:text-base text-[#F5EBDD]/85 leading-relaxed">
            Every campaign at SALASAR Studio moves through disciplined direction — from concept
            storyboarding, lighting design, and on-set cinematography to precision post-production
            and brand delivery. Explore how raw creative ideas become finished brand experiences.
          </p>
        </div>

      </div>

      {/* Loading / Error / Three Equal Video Cards */}
      {loading && activeReels.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              style={ROYAL_CARD_STYLE}
              className="border border-[#D4A63D]/35 p-4 rounded-sm animate-pulse space-y-4"
            >
              <div className="aspect-video bg-[#4A0D16]/70 rounded-sm" />
              <div className="h-4 w-2/3 bg-[#4A0D16]/80 rounded-sm" />
              <div className="h-3 w-full bg-[#4A0D16]/60 rounded-sm" />
            </div>
          ))}
        </div>
      ) : hardError && activeReels.length === 0 ? (
        <div
          style={ROYAL_CARD_STYLE}
          className="border border-[#D4A63D]/45 p-6 rounded-sm flex items-start gap-3"
        >
          <AlertCircle size={18} className="text-[#F3CD75] flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-medium text-[#F5EBDD]">Unable to load behind-the-scenes reels</p>
            <p className="text-xs text-[#F5EBDD]/75 mt-1">Please try again in a moment.</p>
          </div>
        </div>
      ) : activeReels.length === 0 ? (
        <p className="text-base text-[#F5EBDD]/80">New behind-the-scenes reels are on the way.</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {activeReels.map((reel, idx) => {
            const videoUrl = reel.video_url?.trim() || '';
            const thumbnailUrl = reel.thumbnail_url?.trim() || '';
            const cleanDescription = reel.description?.trim() || null;
            const playable = Boolean(videoUrl);
            return (
              <motion.article
                key={reel.id}
                initial={reducedMotion ? false : { opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: reducedMotion ? 0 : idx * 0.08, ease: [0.22, 1, 0.36, 1] }}
                style={ROYAL_CARD_STYLE}
                className="group border border-[#D4A63D]/50 hover:border-[#F3CD75] shadow-[0_18px_44px_rgba(0,0,0,0.6)] transition-all duration-300 rounded-sm flex flex-col overflow-hidden"
              >
                <button
                  type="button"
                  disabled={!playable}
                  onClick={() =>
                    playable &&
                    onPlayVideo({
                      url: videoUrl,
                      title: reel.title,
                      subtitle: reel.project_reference
                        ? `GROWTH · BTS REEL · ${reel.project_reference}`
                        : 'GROWTH · BEHIND THE SCENES',
                      poster: thumbnailUrl || null,
                      meta: cleanDescription,
                    })
                  }
                  aria-label={playable ? `Play behind-the-scenes reel: ${reel.title}` : reel.title}
                  className="relative aspect-video w-full overflow-hidden bg-[#180609] border-b border-[#D4A63D]/35 text-left disabled:cursor-default focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F3CD75]"
                >
                  <MediaThumbnailSurface
                    videoUrl={videoUrl}
                    thumbnailUrl={thumbnailUrl}
                    title={reel.title}
                    fallbackIcon={<Clapperboard size={32} className="text-[#D4A63D]/75" />}
                  />

                  <span className="absolute top-3 left-3 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.24em] text-[#F3CD75] bg-[#180609]/90 border border-[#D4A63D]/60 backdrop-blur-sm rounded-sm">
                    REEL {String(idx + 1).padStart(2, '0')}
                  </span>

                  {playable && (
                    <span className="absolute inset-0 flex items-center justify-center bg-[#180609]/30 group-hover:bg-[#180609]/50 transition-colors">
                      <span className="w-14 h-14 rounded-full bg-gradient-to-b from-[#710F1B] to-[#4A0D16] text-[#F3CD75] border border-[#F3CD75]/85 flex items-center justify-center shadow-[0_0_28px_rgba(212,166,61,0.45)] group-hover:scale-110 transition-transform duration-300">
                        <Play size={20} fill="currentColor" className="ml-0.5" />
                      </span>
                    </span>
                  )}
                </button>

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    {reel.project_reference && (
                      <p className="text-[11px] uppercase tracking-[0.26em] text-[#F3CD75] font-medium">
                        {reel.project_reference}
                      </p>
                    )}
                    <h3 className="font-display text-2xl text-[#F5EBDD] leading-snug mt-1">
                      {reel.title}
                    </h3>
                    {cleanDescription && (
                      <p className="text-xs sm:text-sm text-[#F5EBDD]/80 mt-2 leading-relaxed">
                        {cleanDescription}
                      </p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-[#D4A63D]/25 flex items-center justify-between">
                    <span className="text-[11px] uppercase tracking-[0.22em] text-[#D4A63D]">
                      {playable ? 'Studio Production Reel' : 'Coming soon'}
                    </span>
                    {playable && (
                      <button
                        type="button"
                        onClick={() =>
                          onPlayVideo({
                            url: videoUrl,
                            title: reel.title,
                            subtitle: reel.project_reference
                              ? `GROWTH · BTS REEL · ${reel.project_reference}`
                              : 'GROWTH · BEHIND THE SCENES',
                            poster: thumbnailUrl || null,
                            meta: cleanDescription,
                          })
                        }
                        className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#F3CD75] hover:text-white transition-colors"
                      >
                        <Play size={11} fill="currentColor" />
                        <span>Watch Reel</span>
                      </button>
                    )}
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      )}
    </div>
  );
}
