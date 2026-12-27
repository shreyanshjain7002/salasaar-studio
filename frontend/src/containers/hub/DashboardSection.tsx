import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Activity,
  AlertCircle,
  BarChart3,
  Clock,
  Globe2,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';
import type {
  AchievementVideo,
  ClientProject,
  ClientRow,
  SocialLink,
  StudioMetric,
  StudioMetricHistory,
  StudioPlatformMetric,
  StudioReel,
} from '@/lib/data';
import {
  CANONICAL_DASHBOARD_METRICS,
  formatCompactCount,
  formatLastUpdated,
  isSchemaCacheError,
  matchMetricToSlot,
  parseNumericMetric,
  type CanonicalKpiKey,
} from './hubConfig';

const ROYAL_METRIC_CARD_STYLE = {
  background:
    'linear-gradient(180deg, rgba(74, 13, 22, 0.95) 0%, rgba(42, 7, 14, 0.97) 55%, rgba(24, 6, 9, 0.99) 100%)',
};

const ROYAL_PANEL_STYLE = {
  background:
    'linear-gradient(180deg, rgba(58, 10, 18, 0.94) 0%, rgba(24, 6, 9, 0.98) 100%)',
};

function formatPeriodMonthYear(isoDate: string): string {
  const parts = isoDate.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

function formatDateRangeShort(start?: string | null, end?: string | null): string | null {
  if (!start || !end) return null;
  const s = formatPeriodMonthYear(start);
  const e = formatPeriodMonthYear(end);
  return s === e ? s : `${s} – ${e}`;
}

function AnimatedMetricValue({
  rawValue,
  unit,
  reducedMotion,
}: {
  rawValue: string;
  unit?: string | null;
  reducedMotion: boolean;
}) {
  const parsed = useMemo(() => parseNumericMetric(rawValue), [rawValue]);
  const [displayNum, setDisplayNum] = useState<number | null>(
    reducedMotion ? parsed.numeric : parsed.numeric !== null ? 0 : null,
  );

  useEffect(() => {
    if (parsed.numeric === null) {
      setDisplayNum(null);
      return;
    }
    if (reducedMotion) {
      setDisplayNum(parsed.numeric);
      return;
    }

    const target = parsed.numeric;
    const duration = 720;
    const start = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayNum(target * eased);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplayNum(target);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [parsed.numeric, reducedMotion]);

  if (parsed.numeric === null || displayNum === null) {
    return (
      <span>
        {rawValue}
        {unit ? <span className="text-sm text-[#F3CD75] ml-1.5 font-sans">{unit}</span> : null}
      </span>
    );
  }

  const formatted =
    parsed.decimals > 0
      ? displayNum.toLocaleString(undefined, {
          minimumFractionDigits: parsed.decimals,
          maximumFractionDigits: parsed.decimals,
        })
      : Math.round(displayNum).toLocaleString();

  return (
    <span>
      {parsed.prefix}
      {formatted}
      {parsed.suffix}
      {unit ? <span className="text-sm text-[#F3CD75] ml-1.5 font-sans">{unit}</span> : null}
    </span>
  );
}

interface MonthlyChartSlot {
  key: string; // YYYY-MM-DD (period_start)
  label: string; // e.g. Jul 2026
  reach: number | null;
  views: number | null;
}

function RoyalDualSeriesChart({ slots }: { slots: MonthlyChartSlot[] }) {
  const width = 680;
  const height = 235;
  const padX = 44;
  const padTop = 30;
  const padBottom = 34;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;

  const allValues = slots.flatMap((s) => [s.reach ?? 0, s.views ?? 0]);
  const maxVal = Math.max(...allValues, 1);

  const getX = (idx: number) =>
    slots.length === 1 ? padX + plotW / 2 : padX + (idx / (slots.length - 1)) * plotW;
  const getY = (val: number) => padTop + plotH - (val / maxVal) * plotH;

  const reachCoords = slots
    .map((s, idx) =>
      s.reach !== null ? { x: getX(idx), y: getY(s.reach), val: s.reach, label: s.label } : null,
    )
    .filter((c): c is NonNullable<typeof c> => c !== null);

  const viewsCoords = slots
    .map((s, idx) =>
      s.views !== null ? { x: getX(idx), y: getY(s.views), val: s.views, label: s.label } : null,
    )
    .filter((c): c is NonNullable<typeof c> => c !== null);

  const buildPath = (pts: Array<{ x: number; y: number }>) =>
    pts.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');

  const reachLine = buildPath(reachCoords);
  const viewsLine = buildPath(viewsCoords);
  const reachArea =
    reachCoords.length > 1
      ? `${reachLine} L ${reachCoords[reachCoords.length - 1].x} ${padTop + plotH} L ${reachCoords[0].x} ${padTop + plotH} Z`
      : '';

  return (
    <div className="w-full space-y-3">
      <div className="flex flex-wrap items-center gap-4 text-[11px] uppercase tracking-[0.2em]">
        {reachCoords.length > 0 && (
          <span className="inline-flex items-center gap-2 text-[#F3CD75]">
            <span className="w-3 h-0.5 bg-[#F3CD75] inline-block" />
            Reach ({reachCoords.length} mo)
          </span>
        )}
        {viewsCoords.length > 0 && (
          <span className="inline-flex items-center gap-2 text-[#F5EBDD]">
            <span className="w-3 h-0.5 bg-[#E88D67] inline-block" />
            Views ({viewsCoords.length} mo)
          </span>
        )}
      </div>

      <div className="w-full overflow-x-auto no-scrollbar">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[440px] h-auto"
          role="img"
          aria-label="Monthly Reach and Views Trajectory chart"
        >
          <defs>
            <linearGradient id="hubGoldArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#F3CD75" stopOpacity="0.26" />
              <stop offset="100%" stopColor="#4A0D16" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {[0, 0.33, 0.66, 1].map((t, i) => {
            const gy = padTop + plotH * t;
            return (
              <line
                key={i}
                x1={padX}
                x2={width - padX}
                y1={gy}
                y2={gy}
                stroke="#D4A63D"
                strokeOpacity="0.2"
                strokeDasharray="4 4"
              />
            );
          })}

          {reachArea && <path d={reachArea} fill="url(#hubGoldArea)" />}
          {reachCoords.length > 1 && (
            <path
              d={reachLine}
              fill="none"
              stroke="#F3CD75"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
          {viewsCoords.length > 1 && (
            <path
              d={viewsLine}
              fill="none"
              stroke="#E88D67"
              strokeWidth="2.5"
              strokeDasharray="6 3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {reachCoords.map((c, i) => (
            <g key={`reach-${i}`}>
              <circle cx={c.x} cy={c.y} r="5" fill="#4A0D16" stroke="#F3CD75" strokeWidth="2.2" />
              <text
                x={c.x}
                y={c.y - 11}
                textAnchor="middle"
                fill="#F3CD75"
                fontSize="10.5"
                fontFamily="Space Grotesk, sans-serif"
              >
                {formatCompactCount(c.val)}
              </text>
            </g>
          ))}

          {viewsCoords.map((c, i) => (
            <g key={`views-${i}`}>
              <rect
                x={c.x - 4.2}
                y={c.y - 4.2}
                width="8.4"
                height="8.4"
                fill="#710F1B"
                stroke="#E88D67"
                strokeWidth="2"
              />
              <text
                x={c.x}
                y={c.y + 16}
                textAnchor="middle"
                fill="#F5EBDD"
                fontSize="10"
                fontFamily="Space Grotesk, sans-serif"
              >
                {formatCompactCount(c.val)}
              </text>
            </g>
          ))}

          {slots.map((s, idx) => (
            <text
              key={s.key}
              x={getX(idx)}
              y={height - 8}
              textAnchor="middle"
              fill="#F5EBDD"
              fillOpacity="0.8"
              fontSize="10"
              fontFamily="Space Grotesk, sans-serif"
            >
              {s.label}
            </text>
          ))}
        </svg>
      </div>
    </div>
  );
}

interface DashboardSectionProps {
  metrics: StudioMetric[];
  metricHistory?: StudioMetricHistory[];
  platformMetrics?: StudioPlatformMetric[];
  achievements: AchievementVideo[];
  clients?: ClientRow[];
  projects?: ClientProject[];
  reels?: StudioReel[];
  socialLinks?: SocialLink[];
  loading: boolean;
  error: string | null;
  lastUpdated: Date | null;
  reducedMotion: boolean;
  onRefresh: () => void;
}

/**
 * Container 06 — Section 02: DASHBOARD (Live Studio Performance Analytics)
 * Connected to all three Neon PostgreSQL analytics tables:
 * 1. `studio_metrics` (+ verified calculated Neon totals) -> Six KPI Cards
 * 2. `studio_metric_history` (is_public = true)           -> Monthly Reach & Views Trajectory
 * 3. `studio_platform_metrics` (is_public = true)         -> Distribution by Channel
 */
export function DashboardSection({
  metrics,
  metricHistory = [],
  platformMetrics = [],
  achievements,
  clients = [],
  projects = [],
  reels = [],
  socialLinks = [],
  loading,
  error,
  lastUpdated,
  reducedMotion,
  onRefresh,
}: DashboardSectionProps) {
  const schemaPending = isSchemaCacheError(error);
  const hardError = error && !schemaPending ? error : null;

  // Live verified counts derived strictly from real database records (zero fake figures)
  const calculatedKpis = useMemo<Record<CanonicalKpiKey, { value: number; hint: string }>>(() => {
    const activeClients = clients.filter((c) => c.is_active !== false).length;
    const publishedProjects = projects.length;
    const publishedAchievements = achievements.filter((a) => a.is_published).length;
    const activeReels = reels.filter((r) => r.is_active !== false).length;
    const contentPieces = activeReels + publishedAchievements + publishedProjects;

    const platformViews = platformMetrics
      .filter((p) => p.metric_type === 'views')
      .reduce((sum, p) => sum + (Number(p.value) || 0), 0);
    const platformReach = platformMetrics
      .filter((p) => p.metric_type === 'reach')
      .reduce((sum, p) => sum + (Number(p.value) || 0), 0);

    const distinctPlatforms = new Set<string>();
    socialLinks
      .filter((s) => s.is_active !== false && s.platform?.trim())
      .forEach((s) => distinctPlatforms.add(s.platform.trim().toLowerCase()));
    platformMetrics
      .filter((p) => p.platform?.trim())
      .forEach((p) => distinctPlatforms.add(p.platform.trim().toLowerCase()));

    return {
      total_projects_completed: {
        value: publishedProjects,
        hint: 'Calculated from published Neon client projects',
      },
      total_clients: {
        value: activeClients,
        hint: 'Calculated from active Neon client records',
      },
      content_pieces_produced: {
        value: contentPieces,
        hint: 'Calculated from published projects, reels & achievements',
      },
      combined_social_media_reach: {
        value: platformReach,
        hint: 'Calculated from public platform reach records',
      },
      total_views_generated: {
        value: platformViews,
        hint: 'Calculated from public platform views records',
      },
      social_media_platforms_covered: {
        value: distinctPlatforms.size,
        hint: 'Calculated from active Neon channels & platform analytics',
      },
    };
  }, [clients, projects, achievements, reels, socialLinks, platformMetrics]);

  // 1. Six Headline KPI Cards (Admin-maintained manual KPI record OR verified calculated Neon count)
  const canonicalCards = useMemo(() => {
    const usedIds = new Set<string>();
    return CANONICAL_DASHBOARD_METRICS.map((slot) => {
      const manual = matchMetricToSlot(metrics, slot, usedIds);
      if (manual?.value?.trim()) {
        return {
          slot,
          sourceKind: 'manual' as const,
          displayLabel: manual.label || slot.label,
          displayValue: manual.value,
          unit: manual.unit ?? null,
          description: manual.description || slot.shortHint,
          period: manual.period ?? null,
        };
      }

      const calc = calculatedKpis[slot.key];
      if (calc && calc.value > 0) {
        return {
          slot,
          sourceKind: 'calculated' as const,
          displayLabel: slot.label,
          displayValue: formatCompactCount(calc.value),
          unit: null,
          description: calc.hint,
          period: null,
        };
      }

      return {
        slot,
        sourceKind: 'empty' as const,
        displayLabel: slot.label,
        displayValue: null,
        unit: null,
        description: slot.shortHint,
        period: null,
      };
    });
  }, [metrics, calculatedKpis]);

  // 2. Monthly Reach & Views Trajectory (strictly from public `studio_metric_history`)
  const monthlySlots = useMemo<MonthlyChartSlot[]>(() => {
    const byPeriod = new Map<string, MonthlyChartSlot>();
    const sorted = [...metricHistory].sort((a, b) => a.period_start.localeCompare(b.period_start));
    for (const row of sorted) {
      const key = row.period_start.slice(0, 10);
      const existing = byPeriod.get(key) ?? {
        key,
        label: formatPeriodMonthYear(key),
        reach: null,
        views: null,
      };
      const val = Number(row.value);
      if (Number.isFinite(val) && val >= 0) {
        if (row.metric_type === 'reach') existing.reach = val;
        if (row.metric_type === 'views') existing.views = val;
      }
      byPeriod.set(key, existing);
    }
    return Array.from(byPeriod.values()).sort((a, b) => a.key.localeCompare(b.key));
  }, [metricHistory]);

  // 3. Distribution by Channel (strictly from public `studio_platform_metrics`)
  const channelDistribution = useMemo(() => {
    const rows = [...platformMetrics].sort(
      (a, b) => a.display_order - b.display_order || a.platform.localeCompare(b.platform),
    );
    const maxVal = rows.length > 0 ? Math.max(...rows.map((r) => Number(r.value) || 0), 1) : 1;
    return { rows, maxVal };
  }, [platformMetrics]);

  const effectiveUpdatedAt = useMemo(() => {
    let latest: Date | null = lastUpdated;
    const consider = (ts?: string | null) => {
      if (!ts) return;
      const d = new Date(ts);
      if (!Number.isNaN(d.getTime()) && (!latest || d > latest)) latest = d;
    };
    metrics.forEach((m) => consider(m.updated_at));
    metricHistory.forEach((h) => consider(h.updated_at));
    platformMetrics.forEach((p) => consider(p.updated_at));
    return latest;
  }, [metrics, metricHistory, platformMetrics, lastUpdated]);

  const populatedCount = canonicalCards.filter((c) => c.displayValue !== null).length;

  return (
    <div className="space-y-8">
      {/* Section Header & Live Sync Controls */}
      <div className="border-b border-[#D4A63D]/35 pb-6 flex flex-col lg:flex-row lg:items-end justify-between gap-5">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.34em] text-[#F3CD75] font-semibold">
            <BarChart3 size={14} />
            <span>02 · DASHBOARD · STUDIO PERFORMANCE</span>
          </div>
          <h2
            className="font-display text-4xl sm:text-5xl font-semibold mt-2 leading-[1.08] text-transparent bg-clip-text"
            style={{
              backgroundImage: 'linear-gradient(180deg, #FFF5D6 0%, #F3CD75 50%, #D4A63D 100%)',
            }}
          >
            Our Numbers, Growth &amp; Reach.
          </h2>
          <p className="mt-3 text-sm sm:text-base text-[#F5EBDD]/85 leading-relaxed">
            Verified public performance indicators synchronized directly from SALASAR Studio’s
            Neon PostgreSQL analytics database. No figures are simulated or estimated.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 self-start lg:self-end">
          <div className="inline-flex items-center gap-2 px-3.5 py-2 border border-[#D4A63D]/45 bg-[#180609]/90 rounded-sm text-[11px] text-[#F5EBDD]/85">
            <Clock size={13} className="text-[#F3CD75]" />
            <span className="uppercase tracking-[0.18em] text-[#D4A63D] text-[10px]">
              Last Updated:
            </span>
            <span>{formatLastUpdated(effectiveUpdatedAt)}</span>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-2 px-4 py-2 text-[10px] uppercase tracking-[0.24em] text-[#F3CD75] border border-[#D4A63D]/60 bg-[#4A0D16]/85 hover:bg-[#710F1B] hover:border-[#F3CD75] transition-colors rounded-sm"
          >
            <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
            <span>Refresh Live</span>
          </button>
        </div>
      </div>

      {hardError && (
        <div
          style={ROYAL_PANEL_STYLE}
          className="border border-[#D4A63D]/45 p-5 rounded-sm flex items-start gap-3"
        >
          <AlertCircle size={18} className="text-[#F3CD75] flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-medium text-[#F5EBDD]">Database sync notice</p>
            <p className="text-xs text-[#F5EBDD]/75 mt-1">{hardError}</p>
          </div>
        </div>
      )}

      {/* ==================== A. PERFORMANCE OVERVIEW (SIX HEADLINE KPI CARDS) ==================== */}
      <section aria-label="Performance Overview">
        <div className="flex items-center justify-between gap-4 mb-4">
          <h3 className="text-xs uppercase tracking-[0.3em] text-[#F3CD75] font-semibold flex items-center gap-2">
            <Activity size={14} /> Performance Overview
          </h3>
          <span className="text-[10px] uppercase tracking-[0.22em] text-[#F5EBDD]/70">
            {populatedCount} of 6 Verified Metrics Active
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {canonicalCards.map((card, idx) => {
            const Icon = card.slot.icon;
            return (
              <motion.article
                key={card.slot.key}
                initial={reducedMotion ? false : { opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.4,
                  delay: reducedMotion ? 0 : idx * 0.055,
                  ease: [0.22, 1, 0.36, 1],
                }}
                style={ROYAL_METRIC_CARD_STYLE}
                className="relative p-5 sm:p-6 border border-[#D4A63D]/50 shadow-[0_16px_38px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(243,205,117,0.2)] rounded-sm flex flex-col justify-between min-h-[164px]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-[10px] sm:text-[11px] uppercase tracking-[0.24em] text-[#F3CD75] font-semibold leading-snug">
                      {card.displayLabel}
                    </p>
                    {card.sourceKind !== 'empty' && (
                      <span className="inline-block text-[9px] uppercase tracking-[0.2em] px-1.5 py-0.5 border border-[#D4A63D]/35 bg-[#180609]/80 text-[#F5EBDD]/70 rounded-sm">
                        {card.sourceKind === 'calculated' ? 'Calculated · Live DB' : 'Verified KPI'}
                      </span>
                    )}
                  </div>
                  <span className="w-9 h-9 rounded-sm border border-[#D4A63D]/60 bg-[#710F1B]/85 flex items-center justify-center text-[#F3CD75] flex-shrink-0">
                    <Icon size={16} />
                  </span>
                </div>

                <div className="mt-4">
                  {loading && !card.displayValue ? (
                    <div className="h-9 w-28 bg-[#4A0D16]/75 rounded-sm animate-pulse" />
                  ) : card.displayValue ? (
                    <p
                      className="font-display text-4xl sm:text-5xl font-semibold leading-none text-transparent bg-clip-text"
                      style={{
                        backgroundImage:
                          'linear-gradient(180deg, #FFF5D6 0%, #F3CD75 55%, #D4A63D 100%)',
                      }}
                    >
                      <AnimatedMetricValue
                        rawValue={card.displayValue}
                        unit={card.unit}
                        reducedMotion={reducedMotion}
                      />
                    </p>
                  ) : (
                    <p className="font-display text-2xl text-[#F5EBDD]/55 italic">
                      Awaiting Live Data
                    </p>
                  )}

                  <p className="text-xs text-[#F5EBDD]/75 mt-2.5 leading-relaxed">
                    {card.description}
                  </p>
                  {card.period && (
                    <p className="text-[10px] uppercase tracking-[0.22em] text-[#D4A63D] mt-1.5">
                      Period: {card.period}
                    </p>
                  )}
                </div>
              </motion.article>
            );
          })}
        </div>
      </section>

      {/* ==================== B. MONTHLY TRAJECTORY & C. DISTRIBUTION BY CHANNEL ==================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section
          aria-label="Performance Trend"
          style={ROYAL_PANEL_STYLE}
          className="lg:col-span-7 border border-[#D4A63D]/45 p-5 sm:p-6 rounded-sm flex flex-col justify-between shadow-[0_16px_38px_rgba(0,0,0,0.5)]"
        >
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#D4A63D]/25">
            <div>
              <p className="text-[10px] uppercase tracking-[0.28em] text-[#F3CD75] font-semibold flex items-center gap-2">
                <TrendingUp size={13} /> Performance Trend
              </p>
              <h3 className="font-display text-2xl text-[#F5EBDD] mt-0.5">
                Monthly Reach &amp; Views Trajectory
              </h3>
            </div>
          </div>

          <div className="mt-5 flex-1 flex items-center justify-center">
            {monthlySlots.length > 0 ? (
              <RoyalDualSeriesChart slots={monthlySlots} />
            ) : (
              <div className="w-full py-10 px-5 border border-dashed border-[#D4A63D]/35 bg-[#180609]/85 text-center rounded-sm">
                <TrendingUp size={24} className="text-[#D4A63D]/75 mx-auto mb-2.5" />
                <p className="font-display text-xl text-[#F5EBDD]/90">
                  Historical Trend Data Unavailable
                </p>
                <p className="text-xs text-[#F5EBDD]/70 mt-1.5 max-w-md mx-auto leading-relaxed">
                  To protect data authenticity, this chart renders only verified monthly Reach and
                  Views records published via Studio Admin in{' '}
                  <code className="text-[#F3CD75]">studio_metric_history</code>.
                </p>
              </div>
            )}
          </div>
        </section>

        <section
          aria-label="Platform Overview"
          style={ROYAL_PANEL_STYLE}
          className="lg:col-span-5 border border-[#D4A63D]/45 p-5 sm:p-6 rounded-sm flex flex-col justify-between shadow-[0_16px_38px_rgba(0,0,0,0.5)]"
        >
          <div className="pb-4 border-b border-[#D4A63D]/25">
            <p className="text-[10px] uppercase tracking-[0.28em] text-[#F3CD75] font-semibold flex items-center gap-2">
              <Globe2 size={13} /> Platform Overview
            </p>
            <h3 className="font-display text-2xl text-[#F5EBDD] mt-0.5">
              Distribution by Channel
            </h3>
          </div>

          <div className="mt-5 flex-1 flex flex-col justify-center">
            {channelDistribution.rows.length > 0 ? (
              <ul className="space-y-4">
                {channelDistribution.rows.map((item) => {
                  const numVal = Number(item.value) || 0;
                  const pct = Math.max(
                    8,
                    Math.round((numVal / channelDistribution.maxVal) * 100),
                  );
                  const periodLabel = formatDateRangeShort(item.period_start, item.period_end);
                  return (
                    <li key={item.id} className="space-y-1.5">
                      <div className="flex items-baseline justify-between gap-2 text-xs">
                        <div>
                          <span className="font-medium uppercase tracking-[0.18em] text-[#F5EBDD]">
                            {item.platform}
                          </span>
                          <span className="ml-2 text-[10px] uppercase tracking-[0.16em] text-[#D4A63D]">
                            {item.metric_type}
                          </span>
                        </div>
                        <span className="text-[#F3CD75] font-medium">
                          {formatCompactCount(numVal)}
                          {item.unit ? ` ${item.unit}` : ` ${item.metric_type}`}
                        </span>
                      </div>
                      <div className="h-2 w-full bg-[#4A0D16]/75 border border-[#D4A63D]/30 overflow-hidden rounded-sm">
                        <div
                          className="h-full bg-gradient-to-r from-[#D4A63D] to-[#F3CD75] transition-all duration-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      {(periodLabel || item.source) && (
                        <p className="text-[10px] text-[#F5EBDD]/60">
                          {[periodLabel, item.source].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="w-full py-10 px-5 border border-dashed border-[#D4A63D]/35 bg-[#180609]/85 text-center rounded-sm">
                <Globe2 size={24} className="text-[#D4A63D]/75 mx-auto mb-2.5" />
                <p className="font-display text-xl text-[#F5EBDD]/90">
                  Platform Breakdown Pending
                </p>
                <p className="text-xs text-[#F5EBDD]/70 mt-1.5 leading-relaxed">
                  Populates automatically from published records in{' '}
                  <code className="text-[#F3CD75]">studio_platform_metrics</code> managed via
                  Studio Admin.
                </p>
              </div>
            )}
          </div>
        </section>
      </div>

      {schemaPending && (
        <p className="text-xs text-[#F3CD75]/85 text-center">
          Dashboard analytics tables are ready — publish verified records in Studio Admin to display
          them live.
        </p>
      )}
    </div>
  );
}
