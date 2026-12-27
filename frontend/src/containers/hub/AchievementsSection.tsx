import { useMemo } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, Eye, Play, RefreshCw, Share2, Trophy } from 'lucide-react';
import { MediaThumbnailSurface } from '@/components/EmbeddedMediaPlayer';
import type { AchievementVideo, ClientRow } from '@/lib/data';
import { resolveAchievementPlayback } from '@/utils/achievementPlayback';
import { formatCompactCount, isSchemaCacheError } from './hubConfig';
import type { ActiveHubVideo } from './HubVideoPlayerModal';
import { SalasarNativeReelPlayer } from './SalasarNativeReelPlayer';

interface AchievementsSectionProps {
  achievements: AchievementVideo[];
  clients: ClientRow[];
  loading: boolean;
  error: string | null;
  reducedMotion: boolean;
  onRefresh: () => void;
  onPlayVideo: (video: ActiveHubVideo) => void;
}

const ROYAL_ACHIEVEMENT_STYLE = {
  background:
    'linear-gradient(180deg, rgba(74, 13, 22, 0.96) 0%, rgba(40, 7, 13, 0.98) 55%, rgba(24, 6, 9, 1) 100%)',
};

/**
 * Container 06 — Section 03: OUR ACHIEVEMENTS (Top Three Highest-Reaching Client Videos)
 * Automatically ranks published `achievement_videos` by `total_views` descending,
 * resolves client name & logo via `clients`, and renders the custom SALASAR Studio 9:16
 * Native Reel Player whenever an R2-hosted MP4 video is linked — falling back to official
 * social embeds only when no published R2 video is attached.
 */
export function AchievementsSection({
  achievements,
  clients,
  loading,
  error,
  reducedMotion,
  onRefresh,
  onPlayVideo,
}: AchievementsSectionProps) {
  const clientMap = useMemo(() => {
    const map = new Map<string, { name: string; logo_url: string | null }>();
    clients.forEach((c) => map.set(c.id, { name: c.name, logo_url: c.logo_url }));
    return map;
  }, [clients]);

  const topThree = useMemo(
    () =>
      [...achievements]
        .filter((a) => a.is_published === true)
        .sort((a, b) => (Number(b.total_views) || 0) - (Number(a.total_views) || 0))
        .slice(0, 3),
    [achievements],
  );

  const schemaPending = isSchemaCacheError(error);
  const hardError = error && !schemaPending ? error : null;

  return (
    <div className="space-y-8">
      {/* Section Header */}
      <div className="border-b border-[#D4A63D]/35 pb-6 flex flex-col lg:flex-row lg:items-end justify-between gap-5">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.34em] text-[#F3CD75] font-semibold">
            <Trophy size={14} />
            <span>03 · OUR ACHIEVEMENTS · TOP CLIENT WORK</span>
          </div>
          <h2
            className="font-display text-4xl sm:text-5xl font-semibold mt-2 leading-[1.08] text-transparent bg-clip-text"
            style={{
              backgroundImage: 'linear-gradient(180deg, #FFF5D6 0%, #F3CD75 50%, #D4A63D 100%)',
            }}
          >
            Creative Work. Measurable Impact.
          </h2>
          <p className="mt-3 text-sm sm:text-base text-[#F5EBDD]/85 leading-relaxed">
            Our highest-reaching client videos and reels — automatically ranked in descending order
            of verified total views from SALASAR Studio’s live database.
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          className="self-start lg:self-end inline-flex items-center gap-2 px-4 py-2 text-[10px] uppercase tracking-[0.24em] text-[#F3CD75] border border-[#D4A63D]/60 bg-[#4A0D16]/85 hover:bg-[#710F1B] hover:border-[#F3CD75] transition-colors rounded-sm flex-shrink-0"
        >
          <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
          <span>Sync Rankings</span>
        </button>
      </div>

      {/* Loading / Error / Ranked Cards */}
      {loading && topThree.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              style={ROYAL_ACHIEVEMENT_STYLE}
              className="border border-[#D4A63D]/35 p-5 rounded-sm animate-pulse space-y-4"
            >
              <div className="aspect-[9/16] max-w-[280px] mx-auto bg-[#4A0D16]/70 rounded-sm" />
              <div className="h-5 w-1/2 bg-[#4A0D16]/80 rounded-sm" />
              <div className="h-4 w-3/4 bg-[#4A0D16]/60 rounded-sm" />
            </div>
          ))}
        </div>
      ) : hardError ? (
        <div
          style={ROYAL_ACHIEVEMENT_STYLE}
          className="border border-[#D4A63D]/45 p-6 rounded-sm flex items-start gap-3"
        >
          <AlertCircle size={18} className="text-[#F3CD75] flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-medium text-[#F5EBDD]">Unable to load achievement videos</p>
            <p className="text-xs text-[#F5EBDD]/75 mt-1">{hardError}</p>
          </div>
        </div>
      ) : topThree.length === 0 ? (
        <div
          style={ROYAL_ACHIEVEMENT_STYLE}
          className="border border-[#D4A63D]/45 p-8 sm:p-12 text-center rounded-sm shadow-[0_20px_50px_rgba(0,0,0,0.6)]"
        >
          <span className="w-14 h-14 rounded-full border border-[#D4A63D]/65 bg-[#4A0D16]/90 flex items-center justify-center text-[#F3CD75] mx-auto mb-4 shadow-[0_0_24px_rgba(212,166,61,0.3)]">
            <Trophy size={24} />
          </span>
          <h3 className="font-display text-3xl text-[#F5EBDD]">
            Top-Three Showcase Ready for Live Data
          </h3>
          <p className="text-sm text-[#F5EBDD]/80 mt-2.5 max-w-xl mx-auto leading-relaxed">
            No published client achievement videos are live yet. Publish verified client videos
            (Cloudflare R2 native MP4 uploads or official Instagram embeds) in{' '}
            <span className="text-[#F3CD75] font-medium">Studio Admin → Achievements</span>, and
            the top three by verified views will automatically rank here as{' '}
            <span className="text-[#F3CD75] font-semibold">#01</span>,{' '}
            <span className="text-[#F3CD75] font-semibold">#02</span>, and{' '}
            <span className="text-[#F3CD75] font-semibold">#03</span>.
          </p>
          {schemaPending && (
            <p className="text-xs text-[#F3CD75]/85 mt-4">
              Add records to <code className="text-[#F5EBDD]">achievement_videos</code> via Studio Admin to display them here.
            </p>
          )}
        </div>
      ) : (
        <div
          className={`grid grid-cols-1 gap-6 ${
            topThree.length === 1
              ? 'md:grid-cols-1 max-w-md mx-auto'
              : topThree.length === 2
                ? 'md:grid-cols-2 max-w-3xl mx-auto'
                : 'md:grid-cols-3'
          }`}
        >
          {topThree.map((video, idx) => {
            const rank = `#${String(idx + 1).padStart(2, '0')}`;
            const linkedClient = video.client_id ? clientMap.get(video.client_id) : undefined;
            const clientName = video.client_name || linkedClient?.name || null;
            const clientLogo = video.client_logo_url || linkedClient?.logo_url || null;
            const playback = resolveAchievementPlayback(video);
            const viewsFormatted = formatCompactCount(Number(video.total_views) || 0);
            const reachFormatted =
              video.reach && Number(video.reach) > 0 ? formatCompactCount(Number(video.reach)) : null;

            const rankBadge = (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-gradient-to-b from-[#F3CD75] to-[#D4A63D] text-[#180609] font-display text-lg font-bold leading-none shadow-lg rounded-sm">
                <Trophy size={12} />
                <span>{rank}</span>
              </span>
            );

            const modalMeta = [
              video.campaign_name ? `Campaign: ${video.campaign_name}` : null,
              `${viewsFormatted} views`,
              reachFormatted ? `${reachFormatted} reach` : null,
            ]
              .filter(Boolean)
              .join(' · ');

            return (
              <motion.article
                key={video.id}
                initial={reducedMotion ? false : { opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.45,
                  delay: reducedMotion ? 0 : idx * 0.08,
                  ease: [0.22, 1, 0.36, 1],
                }}
                style={ROYAL_ACHIEVEMENT_STYLE}
                className="group border border-[#D4A63D]/55 hover:border-[#F3CD75] shadow-[0_20px_48px_rgba(0,0,0,0.6)] transition-all duration-300 rounded-sm flex flex-col overflow-hidden"
              >
                {/* ==================== PLAYBACK STAGE (NATIVE R2 / EMBED FALLBACK / UNAVAILABLE) ==================== */}
                {playback.mode === 'native_r2' ? (
                  <div className="p-3.5 pb-0 bg-[#180609] border-b border-[#D4A63D]/35">
                    <SalasarNativeReelPlayer
                      src={playback.src}
                      title={video.title}
                      poster={playback.poster}
                      topLeftBadge={rankBadge}
                      className="max-w-[320px] mx-auto"
                    />
                  </div>
                ) : playback.mode === 'social_embed' ? (
                  <button
                    type="button"
                    onClick={() =>
                      onPlayVideo({
                        url: playback.embedSourceUrl,
                        title: video.title,
                        subtitle: [rank, clientName, video.platform].filter(Boolean).join(' · '),
                        poster: playback.poster,
                        meta: modalMeta,
                        playbackMode: 'embed',
                      })
                    }
                    aria-label={`Play ${rank} achievement video: ${video.title}`}
                    className="relative aspect-video w-full overflow-hidden bg-[#180609] border-b border-[#D4A63D]/35 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F3CD75]"
                  >
                    <MediaThumbnailSurface
                      videoUrl={playback.embedSourceUrl}
                      thumbnailUrl={playback.poster}
                      title={video.title}
                      fallbackIcon={<Trophy size={32} className="text-[#D4A63D]/75" />}
                    />

                    <div className="absolute top-3 left-3">{rankBadge}</div>

                    {video.platform && (
                      <span className="absolute top-3 right-3 px-2.5 py-1 text-[10px] uppercase tracking-[0.2em] text-[#F5EBDD] bg-[#180609]/90 border border-[#D4A63D]/55 backdrop-blur-sm rounded-sm">
                        {video.platform}
                      </span>
                    )}

                    <span className="absolute inset-0 flex items-center justify-center bg-[#180609]/30 group-hover:bg-[#180609]/50 transition-colors">
                      <span className="w-14 h-14 rounded-full bg-gradient-to-b from-[#710F1B] to-[#4A0D16] text-[#F3CD75] border border-[#F3CD75]/85 flex items-center justify-center shadow-[0_0_28px_rgba(212,166,61,0.45)] group-hover:scale-110 transition-transform duration-300">
                        <Play size={20} fill="currentColor" className="ml-0.5" />
                      </span>
                    </span>
                  </button>
                ) : (
                  <div className="relative aspect-video w-full overflow-hidden bg-[#180609] border-b border-[#D4A63D]/35 flex flex-col items-center justify-center gap-2 p-6 text-center">
                    <div className="absolute top-3 left-3">{rankBadge}</div>
                    <AlertCircle size={24} className="text-[#F3CD75]/80" />
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#F5EBDD]/85">
                      Media Unavailable
                    </p>
                    <p className="text-[11px] text-[#F5EBDD]/65 max-w-xs leading-relaxed">
                      {playback.reason}
                    </p>
                  </div>
                )}

                {/* ==================== CARD DETAILS & RANKING METRICS ==================== */}
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    {(clientName || clientLogo) && (
                      <div className="flex items-center gap-2.5 mb-2.5">
                        {clientLogo && (
                          <div className="w-8 h-8 p-0.5 border border-[#D4A63D]/60 bg-[#180609] flex items-center justify-center flex-shrink-0 rounded-sm overflow-hidden">
                            <img
                              src={clientLogo}
                              alt={clientName ?? 'Client logo'}
                              loading="lazy"
                              className="w-full h-full object-contain"
                            />
                          </div>
                        )}
                        {clientName && (
                          <span className="text-[11px] uppercase tracking-[0.22em] text-[#F3CD75] font-semibold truncate">
                            {clientName}
                          </span>
                        )}
                      </div>
                    )}

                    <h3 className="font-display text-2xl text-[#F5EBDD] leading-snug">
                      {video.title}
                    </h3>

                    {video.campaign_name && (
                      <p className="text-xs text-[#F5EBDD]/75 mt-1.5">
                        Campaign: <span className="text-[#F5EBDD]/90">{video.campaign_name}</span>
                      </p>
                    )}
                  </div>

                  <div className="pt-3.5 border-t border-[#D4A63D]/25 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      <span className="inline-flex items-center gap-1.5 text-[#F3CD75] font-semibold">
                        <Eye size={13} />
                        <span>{viewsFormatted} views</span>
                      </span>
                      {reachFormatted && (
                        <span className="inline-flex items-center gap-1.5 text-[#F5EBDD]/85">
                          <Share2 size={12} className="text-[#D4A63D]" />
                          <span>{reachFormatted} reach</span>
                        </span>
                      )}
                    </div>

                    {playback.mode === 'native_r2' && (
                      <button
                        type="button"
                        onClick={() =>
                          onPlayVideo({
                            url: playback.src,
                            title: video.title,
                            subtitle: [rank, clientName].filter(Boolean).join(' · '),
                            poster: playback.poster,
                            meta: modalMeta,
                            playbackMode: 'native_r2',
                          })
                        }
                        className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#F3CD75] hover:text-white underline underline-offset-4 transition-colors"
                      >
                        Theater View
                      </button>
                    )}

                    {playback.mode === 'social_embed' && (
                      <button
                        type="button"
                        onClick={() =>
                          onPlayVideo({
                            url: playback.embedSourceUrl,
                            title: video.title,
                            subtitle: [rank, clientName, video.platform].filter(Boolean).join(' · '),
                            poster: playback.poster,
                            meta: modalMeta,
                            playbackMode: 'embed',
                          })
                        }
                        className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#F3CD75] hover:text-white underline underline-offset-4 transition-colors"
                      >
                        Watch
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
