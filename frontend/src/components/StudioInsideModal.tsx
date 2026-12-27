import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import {
  useAchievementVideos,
  useClients,
  usePublicClientProjects,
  useSocialLinks,
  useStudioMetricHistory,
  useStudioMetrics,
  useStudioPlatformMetrics,
  useStudioReels,
} from '@/lib/data';
import { BrandLogo, STUDIO_LOGO_PATH } from '@/components/BrandLogo';
import { useStudio } from '@/state/studioState';
import { HUB_BLOCKS, type HubSectionId } from '@/containers/hub/hubConfig';
import { GrowthSection } from '@/containers/hub/GrowthSection';
import { DashboardSection } from '@/containers/hub/DashboardSection';
import { AchievementsSection } from '@/containers/hub/AchievementsSection';
import {
  HubVideoPlayerModal,
  type ActiveHubVideo,
} from '@/containers/hub/HubVideoPlayerModal';

/**
 * Container 06 — Growth & Performance Center (Studio Hub)
 * Full-screen (100vw × 100dvh) Royal Crimson & Antique Gold experience over a dark blurred
 * portfolio backdrop — consistent with Containers 01, 02, and 07.
 */
export function StudioInsideModal() {
  const { revealed, setActive, reducedMotion } = useStudio();

  const {
    data: reels,
    loading: reelsLoading,
    error: reelsError,
    refetch: refetchReels,
  } = useStudioReels();

  const {
    data: metrics,
    loading: metricsLoading,
    error: metricsError,
    lastUpdated: metricsLastUpdated,
    refetch: refetchMetrics,
  } = useStudioMetrics();

  const { data: metricHistory, refetch: refetchMetricHistory } = useStudioMetricHistory();
  const { data: platformMetrics, refetch: refetchPlatformMetrics } = useStudioPlatformMetrics();
  const { data: projects } = usePublicClientProjects();
  const { data: socialLinks } = useSocialLinks();

  const {
    data: achievements,
    loading: achievementsLoading,
    error: achievementsError,
    refetch: refetchAchievements,
  } = useAchievementVideos();

  const { data: clients } = useClients();

  const [activeSection, setActiveSection] = useState<HubSectionId | null>(null);
  const [activeVideo, setActiveVideo] = useState<ActiveHubVideo | null>(null);

  const closeRef = useRef<HTMLButtonElement>(null);
  const scrollBodyRef = useRef<HTMLDivElement>(null);

  const isOpen = revealed === 'inside';
  const logoUrl = STUDIO_LOGO_PATH;

  const handleCloseAll = useCallback(() => {
    setActiveVideo(null);
    setActiveSection(null);
    setActive(null);
  }, [setActive]);

  useEffect(() => {
    if (!isOpen) {
      setActiveVideo(null);
      setActiveSection(null);
      return;
    }
    closeRef.current?.focus();
  }, [isOpen]);

  useEffect(() => {
    scrollBodyRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, [isOpen, activeSection]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      if (activeVideo) {
        setActiveVideo(null);
      } else if (activeSection) {
        setActiveSection(null);
      } else {
        handleCloseAll();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, activeVideo, activeSection, handleCloseAll]);

  if (typeof document === 'undefined') return null;

  const activeBlockMeta = activeSection
    ? HUB_BLOCKS.find((b) => b.id === activeSection) ?? null
    : null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="container-06-growth-center"
          className="fixed inset-0 z-[70] w-screen h-[100dvh] flex flex-col overflow-hidden backdrop-blur-xl text-[#F5EBDD]"
          style={{
            background:
              'radial-gradient(circle at 50% 0%, rgba(113, 15, 27, 0.92) 0%, rgba(74, 13, 22, 0.94) 38%, rgba(24, 6, 9, 0.97) 100%)',
          }}
          initial={reducedMotion ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
          role="dialog"
          aria-modal="true"
          aria-label="Container 06 — Growth & Performance Center"
        >
          {/* Top Golden Hairline Accent */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#F3CD75]/80 to-transparent"
          />

          {/* ==================== FULL-WIDTH TOP ROYAL HEADER BAR ==================== */}
          <header className="relative z-20 w-full flex items-center justify-between gap-2.5 sm:gap-4 px-3.5 sm:px-8 lg:px-12 py-3 sm:py-4 border-b border-[#D4A63D]/40 bg-[#180609]/95 backdrop-blur-md flex-shrink-0">
            {activeBlockMeta ? (
              <div className="flex items-center gap-3 sm:gap-5 min-w-0">
                <button
                  type="button"
                  onClick={() => setActiveSection(null)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#F3CD75] border border-[#D4A63D]/70 bg-[#4A0D16]/90 hover:bg-[#710F1B] hover:border-[#F3CD75] shadow-[0_4px_16px_rgba(0,0,0,0.45)] transition-all rounded-sm flex-shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F3CD75]"
                >
                  <ArrowLeft size={14} />
                  <span>Back to Hub</span>
                </button>

                <div className="min-w-0 hidden sm:block">
                  <p className="text-[10px] uppercase tracking-[0.3em] text-[#D4A63D] truncate">
                    06 / GROWTH &amp; PERFORMANCE CENTER
                  </p>
                  <p className="font-display text-xl sm:text-2xl text-[#F5EBDD] leading-tight truncate">
                    {activeBlockMeta.number} · {activeBlockMeta.title}
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-10 h-10 sm:w-11 sm:h-11 p-0.5 bg-gradient-to-b from-[#F3CD75] via-[#D4A63D] to-[#7D5A1C] flex-shrink-0 rounded-sm shadow-[0_6px_18px_rgba(0,0,0,0.5)]">
                  <BrandLogo logoUrl={logoUrl} variant="hero" className="!w-full !h-full" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] uppercase tracking-[0.32em] text-[#F3CD75] truncate">
                    06 / STUDIO HUB · SALASAR STUDIO
                  </p>
                  <h1 className="font-display text-xl sm:text-2xl md:text-3xl text-[#F5EBDD] leading-tight truncate">
                    Growth &amp; Performance Center
                  </h1>
                </div>
              </div>
            )}

            {/* Section Quick-Switch Pills When Viewing an Inner Section (Desktop) */}
            {activeBlockMeta && (
              <nav
                aria-label="Growth & Performance Center sections"
                className="hidden lg:flex items-center gap-1.5"
              >
                {HUB_BLOCKS.map((b) => {
                  const isCurrent = b.id === activeSection;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setActiveSection(b.id)}
                      className={`px-3.5 py-1.5 text-[10px] uppercase tracking-[0.22em] rounded-sm border transition-all ${
                        isCurrent
                          ? 'border-[#F3CD75] bg-[#710F1B] text-[#F3CD75] shadow-[0_0_16px_rgba(212,166,61,0.3)]'
                          : 'border-[#D4A63D]/25 bg-[#180609]/60 text-[#F5EBDD]/75 hover:text-[#F3CD75] hover:border-[#D4A63D]/60'
                      }`}
                    >
                      <span className="opacity-75 mr-1.5">{b.number}</span>
                      {b.title}
                    </button>
                  );
                })}
              </nav>
            )}

            <button
              ref={closeRef}
              type="button"
              onClick={handleCloseAll}
              aria-label="Close Growth & Performance Center and return to container yard"
              className="inline-flex items-center gap-2 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-[#F3CD75] border border-[#D4A63D]/70 bg-[#4A0D16]/90 hover:bg-[#710F1B] hover:border-[#F3CD75] hover:shadow-[0_0_20px_rgba(212,166,61,0.35)] transition-all rounded-sm flex-shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F3CD75]"
            >
              <span>CLOSE</span>
              <X size={15} />
            </button>
          </header>

          {/* Mobile & Tablet Section Quick-Switch Strip When Viewing an Inner Section */}
          {activeBlockMeta && (
            <nav
              aria-label="Growth & Performance Center sections mobile"
              className="lg:hidden relative z-20 flex items-center gap-1.5 overflow-x-auto no-scrollbar px-3.5 sm:px-8 py-2 border-b border-[#D4A63D]/25 bg-[#180609]/92 flex-shrink-0"
            >
              {HUB_BLOCKS.map((b) => {
                const isCurrent = b.id === activeSection;
                return (
                  <button
                    key={`mob-${b.id}`}
                    type="button"
                    onClick={() => setActiveSection(b.id)}
                    className={`flex-shrink-0 px-3 py-1.5 text-[10px] uppercase tracking-[0.18em] rounded-sm border transition-all ${
                      isCurrent
                        ? 'border-[#F3CD75] bg-[#710F1B] text-[#F3CD75] font-semibold'
                        : 'border-[#D4A63D]/30 bg-[#180609]/70 text-[#F5EBDD]/80'
                    }`}
                  >
                    <span className="opacity-75 mr-1">{b.number}</span>
                    {b.title}
                  </button>
                );
              })}
            </nav>
          )}

          {/* ==================== FULL-VIEWPORT CONTENT STAGE ==================== */}
          <div
            ref={scrollBodyRef}
            className="relative z-10 flex-1 w-full overflow-y-auto overflow-x-hidden no-scrollbar px-3.5 sm:px-8 lg:px-12 py-4 sm:py-7 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
          >
            <AnimatePresence mode="wait">
              {activeSection === null ? (
                /* ---------- MAIN HUB SCREEN: THREE BALANCED CLICKABLE BLOCKS ---------- */
                <motion.div
                  key="hub-main-blocks"
                  initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -12 }}
                  transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                  className="min-h-full w-full max-w-7xl mx-auto flex flex-col justify-center gap-6 lg:gap-8"
                >
                  <div className="text-center max-w-3xl mx-auto">
                    <p className="text-[10px] sm:text-[11px] uppercase tracking-[0.38em] text-[#F3CD75] font-semibold">
                      SALASAR STUDIO · PERFORMANCE &amp; PRODUCTION
                    </p>
                    <h2
                      className="font-display text-3xl sm:text-4xl lg:text-5xl font-semibold mt-1.5 leading-[1.08] text-transparent bg-clip-text"
                      style={{
                        backgroundImage:
                          'linear-gradient(180deg, #FFF5D6 0%, #F3CD75 50%, #D4A63D 100%)',
                      }}
                    >
                      Growth &amp; Performance Center
                    </h2>
                    <p className="mt-2 text-xs sm:text-sm md:text-base text-[#F5EBDD]/85 leading-relaxed">
                      Step behind the camera, explore our studio growth performance, and discover
                      our highest-reaching client campaigns.
                    </p>
                  </div>

                  {/* Three Symmetrical Clickable Gateway Blocks */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-5 lg:gap-7 items-stretch">
                    {HUB_BLOCKS.map((block, idx) => {
                      const Icon = block.icon;
                      return (
                        <motion.button
                          key={block.id}
                          type="button"
                          onClick={() => setActiveSection(block.id)}
                          initial={reducedMotion ? false : { opacity: 0, y: 18 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{
                            duration: 0.42,
                            delay: reducedMotion ? 0 : idx * 0.07,
                            ease: [0.22, 1, 0.36, 1],
                          }}
                          style={{
                            background:
                              'linear-gradient(180deg, rgba(74, 13, 22, 0.96) 0%, rgba(43, 7, 14, 0.98) 55%, rgba(24, 6, 9, 1) 100%)',
                          }}
                          className="group text-left border border-[#D4A63D]/55 hover:border-[#F3CD75] shadow-[0_20px_48px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(243,205,117,0.22)] hover:shadow-[0_26px_60px_rgba(0,0,0,0.8),0_0_28px_rgba(212,166,61,0.26)] transition-all duration-300 rounded-sm overflow-hidden flex flex-col focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F3CD75]"
                        >
                          {/* Balanced Cover Visual (controlled height so cards never bloat or clip) */}
                          <div className="relative h-40 sm:h-44 lg:h-48 w-full overflow-hidden border-b border-[#D4A63D]/40 bg-[#180609] flex-shrink-0">
                            <img
                              src={block.coverImage}
                              alt={`${block.title} — ${block.eyebrow}`}
                              loading="lazy"
                              className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                            />
                            <div
                              aria-hidden="true"
                              className="absolute inset-0 bg-gradient-to-t from-[#180609]/90 via-[#180609]/25 to-transparent"
                            />

                            {/* Section Number Crest */}
                            <span className="absolute top-3 left-3.5 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.28em] text-[#F3CD75] bg-[#180609]/90 border border-[#D4A63D]/65 backdrop-blur-sm rounded-sm">
                              {block.number}
                            </span>

                            {/* Gold-Outlined Icon Medallion */}
                            <span className="absolute bottom-3 right-3.5 w-10 h-10 rounded-sm border border-[#F3CD75]/80 bg-gradient-to-b from-[#710F1B] to-[#4A0D16] text-[#F3CD75] flex items-center justify-center shadow-[0_8px_20px_rgba(0,0,0,0.65)] group-hover:scale-105 transition-transform">
                              <Icon size={18} />
                            </span>
                          </div>

                          {/* Card Typography & Clear Click Affordance */}
                          <div className="p-5 lg:p-6 flex-1 flex flex-col justify-between gap-4">
                            <div>
                              <p className="text-[10px] uppercase tracking-[0.3em] text-[#D4A63D] font-semibold">
                                {block.eyebrow}
                              </p>
                              <h3 className="font-display text-2xl lg:text-3xl text-[#F5EBDD] group-hover:text-[#F3CD75] transition-colors mt-1">
                                {block.title}
                              </h3>
                              <p className="text-xs sm:text-sm text-[#F5EBDD]/85 mt-2 leading-relaxed">
                                {block.description}
                              </p>
                            </div>

                            <div className="pt-3.5 border-t border-[#D4A63D]/25 flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.24em] text-[#F3CD75]">
                              <span>Open {block.title}</span>
                              <ArrowRight
                                size={15}
                                className="transition-transform duration-300 group-hover:translate-x-1.5"
                              />
                            </div>
                          </div>
                        </motion.button>
                      );
                    })}
                  </div>
                </motion.div>
              ) : activeSection === 'growth' ? (
                /* ---------- DEDICATED FULL-SCREEN SECTION 01: GROWTH ---------- */
                <motion.div
                  key="hub-section-growth"
                  initial={reducedMotion ? { opacity: 1 } : { opacity: 0, x: 22 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -18 }}
                  transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                  className="w-full max-w-7xl mx-auto py-2"
                >
                  <GrowthSection
                    reels={reels}
                    loading={reelsLoading}
                    error={reelsError}
                    reducedMotion={reducedMotion}
                    onRefresh={refetchReels}
                    onPlayVideo={setActiveVideo}
                  />
                </motion.div>
              ) : activeSection === 'dashboard' ? (
                /* ---------- DEDICATED FULL-SCREEN SECTION 02: DASHBOARD ---------- */
                <motion.div
                  key="hub-section-dashboard"
                  initial={reducedMotion ? { opacity: 1 } : { opacity: 0, x: 22 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -18 }}
                  transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                  className="w-full max-w-7xl mx-auto py-2"
                >
                  <DashboardSection
                    metrics={metrics}
                    metricHistory={metricHistory}
                    platformMetrics={platformMetrics}
                    achievements={achievements}
                    clients={clients}
                    projects={projects}
                    reels={reels}
                    socialLinks={socialLinks}
                    loading={metricsLoading}
                    error={metricsError}
                    lastUpdated={metricsLastUpdated}
                    reducedMotion={reducedMotion}
                    onRefresh={() => {
                      refetchMetrics();
                      refetchMetricHistory();
                      refetchPlatformMetrics();
                      refetchAchievements();
                    }}
                  />
                </motion.div>
              ) : (
                /* ---------- DEDICATED FULL-SCREEN SECTION 03: ACHIEVEMENTS ---------- */
                <motion.div
                  key="hub-section-achievements"
                  initial={reducedMotion ? { opacity: 1 } : { opacity: 0, x: 22 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -18 }}
                  transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                  className="w-full max-w-7xl mx-auto py-2"
                >
                  <AchievementsSection
                    achievements={achievements}
                    clients={clients}
                    loading={achievementsLoading}
                    error={achievementsError}
                    reducedMotion={reducedMotion}
                    onRefresh={refetchAchievements}
                    onPlayVideo={setActiveVideo}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* ==================== SHARED INLINE VIDEO PLAYER MODAL ==================== */}
          <AnimatePresence>
            {activeVideo && (
              <HubVideoPlayerModal
                video={activeVideo}
                reducedMotion={reducedMotion}
                onClose={() => setActiveVideo(null)}
              />
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
