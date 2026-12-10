import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Clapperboard, BarChart3, Trophy, X, Play, AlertCircle } from 'lucide-react';
import {
  useStudioReels,
  useStudioMetrics,
  useAchievementVideos,
  useClients,
} from '@/lib/data';
import { OverlayShell } from '@/components/OverlayShell';
import { useStudio } from '@/state/studioState';

function formatCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

/**
 * Container 06 — Studio Hub
 * Full-screen Luxury Pastel modal with three distinct panels:
 * Panel A: Growth (behind-the-scenes reels)
 * Panel B: Dashboard (real Supabase metrics + proportional visual bars)
 * Panel C: Business Milestones (top 3 highest-viewed client videos)
 */
export function StudioInsideModal() {
  const { revealed, setActive } = useStudio();
  const {
    data: reels,
    loading: reelsLoading,
    error: reelsError,
  } = useStudioReels();
  const {
    data: metrics,
    loading: metricsLoading,
    error: metricsError,
  } = useStudioMetrics();
  const {
    data: achievements,
    loading: achievementsLoading,
    error: achievementsError,
  } = useAchievementVideos();
  const { data: clients } = useClients();
  const [videoModal, setVideoModal] = useState<{ url: string; title: string } | null>(null);

  const isOpen = revealed === 'inside';

  const clientMap = useMemo(() => {
    const m = new Map<string, { name: string; logo_url: string | null }>();
    clients.forEach((c) => m.set(c.id, { name: c.name, logo_url: c.logo_url }));
    return m;
  }, [clients]);

  const topThree = useMemo(
    () =>
      [...achievements]
        .filter((a) => a.is_published)
        .sort((a, b) => Number(b.total_views) - Number(a.total_views))
        .slice(0, 3),
    [achievements],
  );

  // Extract numeric values strictly from real Supabase metrics for visual bars (never inventing values)
  const numericMetricMax = useMemo(() => {
    const nums = metrics
      .map((m) => Number(String(m.value).replace(/[^0-9.]/g, '')))
      .filter((n) => Number.isFinite(n) && n > 0);
    return nums.length > 0 ? Math.max(...nums) : 0;
  }, [metrics]);

  return (
    <>
      <OverlayShell
        open={isOpen}
        onClose={() => setActive(null)}
        title="Studio Hub"
        eyebrow="06 / STUDIO HUB"
        fullStage
      >
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* PANEL A — GROWTH */}
          <section
            className="border border-champagne/35 bg-pearl p-6 flex flex-col"
            aria-label="Growth — behind the scenes"
          >
            <div className="flex items-center gap-3 mb-5 pb-4 border-b border-champagne/20">
              <span className="w-10 h-10 flex items-center justify-center bg-sagemint border border-champagne/40">
                <Clapperboard size={18} className="text-champagneDeep" />
              </span>
              <div>
                <h3 className="font-display text-2xl text-charcoal">Growth</h3>
                <p className="text-[10px] uppercase tracking-[0.24em] text-champagneDeep">
                  Behind-the-scenes reels
                </p>
              </div>
            </div>

            {reelsLoading ? (
              <p className="text-sm text-charcoalMuted">Loading behind-the-scenes reels…</p>
            ) : reelsError && !reelsError.includes('schema cache') ? (
              <p className="text-xs text-red-700 flex items-center gap-1.5">
                <AlertCircle size={14} /> {reelsError}
              </p>
            ) : reels.length === 0 ? (
              <p className="text-sm text-charcoalMuted italic">
                Behind-the-scenes shoot, editing, and studio preparation reels will appear here once uploaded in Studio Admin.
              </p>
            ) : (
              <ul className="space-y-4">
                {reels.slice(0, 3).map((r) => (
                  <li key={r.id} className="group border border-champagne/25 bg-ivory/70 p-3">
                    <button
                      onClick={() => r.video_url && setVideoModal({ url: r.video_url, title: r.title })}
                      disabled={!r.video_url}
                      className="w-full text-left disabled:cursor-default"
                      aria-label={r.video_url ? `Play reel: ${r.title}` : r.title}
                    >
                      <div className="relative aspect-video overflow-hidden border border-champagne/25 bg-champagnecream/45">
                        {r.thumbnail_url ? (
                          <img
                            src={r.thumbnail_url}
                            alt={r.title}
                            loading="lazy"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <Clapperboard size={26} className="text-champagne" />
                          </div>
                        )}
                        {r.video_url && (
                          <span className="absolute inset-0 flex items-center justify-center bg-charcoal/10 group-hover:bg-charcoal/20 transition-colors">
                            <span className="w-10 h-10 rounded-full bg-pearl/95 text-champagneDeep border border-champagne flex items-center justify-center shadow-md group-hover:scale-110 transition-transform">
                              <Play size={16} fill="currentColor" />
                            </span>
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-charcoal mt-2.5 font-medium">{r.title}</p>
                      {r.project_reference && (
                        <p className="text-[10px] uppercase tracking-[0.18em] text-champagneDeep mt-0.5">
                          Ref: {r.project_reference}
                        </p>
                      )}
                      {r.description && (
                        <p className="text-xs text-charcoal/75 mt-1 leading-relaxed">{r.description}</p>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* PANEL B — DASHBOARD */}
          <section
            className="border border-champagne/35 bg-pearl p-6 flex flex-col"
            aria-label="Dashboard — studio performance"
          >
            <div className="flex items-center gap-3 mb-5 pb-4 border-b border-champagne/20">
              <span className="w-10 h-10 flex items-center justify-center bg-powderblue border border-champagne/40">
                <BarChart3 size={18} className="text-champagneDeep" />
              </span>
              <div>
                <h3 className="font-display text-2xl text-charcoal">Dashboard</h3>
                <p className="text-[10px] uppercase tracking-[0.24em] text-champagneDeep">
                  Studio performance &amp; analytics
                </p>
              </div>
            </div>

            {metricsLoading ? (
              <p className="text-sm text-charcoalMuted">Loading studio metrics…</p>
            ) : metricsError && !metricsError.includes('schema cache') ? (
              <p className="text-xs text-red-700 flex items-center gap-1.5">
                <AlertCircle size={14} /> {metricsError}
              </p>
            ) : metrics.length === 0 ? (
              <p className="text-sm text-charcoalMuted italic">
                Verified studio metrics (projects, active clients, published content, reach) will appear here once recorded in Studio Admin. No figures are invented.
              </p>
            ) : (
              <div className="space-y-3">
                {metrics.map((m) => {
                  const num = Number(String(m.value).replace(/[^0-9.]/g, ''));
                  const pct =
                    numericMetricMax > 0 && Number.isFinite(num) && num > 0
                      ? Math.max(8, Math.round((num / numericMetricMax) * 100))
                      : 0;
                  return (
                    <div key={m.id} className="border border-champagne/25 bg-ivory/75 px-4 py-3.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-[10px] uppercase tracking-[0.2em] text-charcoalMuted">{m.label}</p>
                        {m.period && (
                          <span className="text-[10px] text-champagneDeep">{m.period}</span>
                        )}
                      </div>
                      <p className="text-2xl font-display text-charcoal mt-0.5">
                        {m.value}
                        {m.unit ? <span className="text-xs text-champagneDeep ml-1.5">{m.unit}</span> : null}
                      </p>
                      {pct > 0 && (
                        <div className="mt-2 h-1.5 w-full bg-champagnecream/70 overflow-hidden">
                          <div
                            className="h-full bg-champagne transition-all duration-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      )}
                      {m.description && <p className="text-xs text-charcoal/70 mt-1.5">{m.description}</p>}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* PANEL C — BUSINESS MILESTONES */}
          <section
            className="border border-champagne/35 bg-pearl p-6 flex flex-col"
            aria-label="Business Milestones — top three highest-viewed videos"
          >
            <div className="flex items-center gap-3 mb-5 pb-4 border-b border-champagne/20">
              <span className="w-10 h-10 flex items-center justify-center bg-softbutter border border-champagne/40">
                <Trophy size={18} className="text-champagneDeep" />
              </span>
              <div>
                <h3 className="font-display text-2xl text-charcoal">Business Milestones</h3>
                <p className="text-[10px] uppercase tracking-[0.24em] text-champagneDeep">
                  Top 3 highest-viewed videos
                </p>
              </div>
            </div>

            {achievementsLoading ? (
              <p className="text-sm text-charcoalMuted">Loading milestone videos…</p>
            ) : achievementsError && !achievementsError.includes('schema cache') ? (
              <p className="text-xs text-red-700 flex items-center gap-1.5">
                <AlertCircle size={14} /> {achievementsError}
              </p>
            ) : topThree.length === 0 ? (
              <p className="text-sm text-charcoalMuted italic">
                The three highest-viewed verified client reels/videos will rank here automatically once added in Studio Admin.
              </p>
            ) : (
              <ol className="space-y-4">
                {topThree.map((v, i) => {
                  const linkedClient = v.client_id ? clientMap.get(v.client_id) : undefined;
                  const cName = v.client_name || linkedClient?.name || null;
                  const cLogo = v.client_logo_url || linkedClient?.logo_url || null;
                  return (
                    <li
                      key={v.id}
                      className="border border-champagne/25 bg-ivory/75 p-3.5 flex gap-3 items-start"
                    >
                      <span className="font-display text-2xl text-champagneDeep leading-none pt-0.5">
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="relative aspect-video overflow-hidden border border-champagne/25 bg-champagnecream/45">
                          {v.thumbnail_url ? (
                            <img
                              src={v.thumbnail_url}
                              alt={v.title}
                              loading="lazy"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center">
                              <Play size={22} className="text-champagne" />
                            </div>
                          )}
                        </div>

                        {(cName || cLogo) && (
                          <div className="flex items-center gap-2 mt-2.5">
                            {cLogo && (
                              <img
                                src={cLogo}
                                alt={cName ?? 'Client logo'}
                                className="w-5 h-5 object-contain border border-champagne/25 bg-pearl"
                                loading="lazy"
                              />
                            )}
                            {cName && (
                              <span className="text-[10px] uppercase tracking-[0.18em] text-champagneDeep font-medium">
                                {cName}
                              </span>
                            )}
                          </div>
                        )}

                        <p className="text-sm text-charcoal mt-1 font-medium">{v.title}</p>
                        {v.campaign_name && (
                          <p className="text-[11px] text-charcoalMuted">Campaign: {v.campaign_name}</p>
                        )}
                        <div className="flex flex-wrap items-center justify-between gap-2 mt-2 text-xs text-charcoal/80">
                          <span>
                            <strong>{formatCount(Number(v.total_views))}</strong> views
                            {v.reach ? ` · ${formatCount(Number(v.reach))} reach` : ''}
                            {v.platform ? ` · ${v.platform}` : ''}
                          </span>
                          {v.video_url && (
                            <button
                              onClick={() => setVideoModal({ url: v.video_url!, title: v.title })}
                              className="text-[10px] uppercase tracking-widest text-champagneDeep hover:text-charcoal underline underline-offset-4"
                            >
                              Watch
                            </button>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </div>
      </OverlayShell>

      {/* Inline video player modal */}
      <AnimatePresence>
        {videoModal && (
          <motion.div
            className="fixed inset-0 z-[60] flex items-center justify-center p-6 bg-charcoal/80 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setVideoModal(null)}
          >
            <motion.div
              className="relative max-w-4xl w-full bg-pearl border border-champagne/50 p-3 shadow-2xl"
              initial={{ scale: 0.96 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.97 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-2 pb-2">
                <p className="font-display text-lg text-charcoal">{videoModal.title}</p>
                <button
                  onClick={() => setVideoModal(null)}
                  aria-label="Close video player"
                  className="p-1.5 text-charcoal hover:text-champagneDeep"
                >
                  <X size={20} />
                </button>
              </div>
              <video
                src={videoModal.url}
                controls
                autoPlay
                className="w-full max-h-[75vh] bg-ivory"
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
