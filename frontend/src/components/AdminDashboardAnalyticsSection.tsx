import { memo, useMemo, useState } from 'react';
import {
  createMetricApi,
  createMetricHistoryApi,
  createPlatformMetricApi,
  deleteMetricApi,
  deleteMetricHistoryApi,
  deletePlatformMetricApi,
  updateMetricApi,
  updateMetricHistoryApi,
  updatePlatformMetricApi,
  type AdminDashboardSnapshot,
  type ApiResult,
  type NeonStudioMetric,
  type NeonStudioMetricHistory,
  type NeonStudioPlatformMetric,
  type StudioKpiKey,
} from '@/services/adminApi';

const KPI_DEFINITIONS: ReadonlyArray<{
  key: StudioKpiKey;
  defaultLabel: string;
  hint: string;
  order: number;
  derivableFromDb: boolean;
}> = [
  {
    key: 'total_projects_completed',
    defaultLabel: 'Total Projects Completed',
    hint: 'Published projects in Neon (or manual total)',
    order: 1,
    derivableFromDb: true,
  },
  {
    key: 'total_clients',
    defaultLabel: 'Total Clients',
    hint: 'Active client records in Neon (or manual override)',
    order: 2,
    derivableFromDb: true,
  },
  {
    key: 'content_pieces_produced',
    defaultLabel: 'Content Pieces Produced',
    hint: 'Reels, films & creatives produced',
    order: 3,
    derivableFromDb: true,
  },
  {
    key: 'combined_social_media_reach',
    defaultLabel: 'Combined Social Media Reach',
    hint: 'Sum of public platform reach (or manual total)',
    order: 4,
    derivableFromDb: true,
  },
  {
    key: 'total_views_generated',
    defaultLabel: 'Total Views Generated',
    hint: 'Sum of public platform views (or manual total)',
    order: 5,
    derivableFromDb: true,
  },
  {
    key: 'social_media_platforms_covered',
    defaultLabel: 'Social Media Platforms Covered',
    hint: 'Distinct active channels in Neon (or manual override)',
    order: 6,
    derivableFromDb: true,
  },
];

const MONTHS = [
  { value: 1, label: 'January' },
  { value: 2, label: 'February' },
  { value: 3, label: 'March' },
  { value: 4, label: 'April' },
  { value: 5, label: 'May' },
  { value: 6, label: 'June' },
  { value: 7, label: 'July' },
  { value: 8, label: 'August' },
  { value: 9, label: 'September' },
  { value: 10, label: 'October' },
  { value: 11, label: 'November' },
  { value: 12, label: 'December' },
] as const;

const PLATFORM_SUGGESTIONS = ['Instagram', 'YouTube', 'Facebook', 'LinkedIn', 'WhatsApp', 'X (Twitter)'];

function buildMonthDateRange(year: number, month: number): { periodStart: string; periodEnd: string } {
  const mm = String(month).padStart(2, '0');
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const dd = String(lastDay).padStart(2, '0');
  return {
    periodStart: `${year}-${mm}-01`,
    periodEnd: `${year}-${mm}-${dd}`,
  };
}

function formatMonthLabel(isoDate: string): string {
  const parts = isoDate.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

interface AdminDashboardAnalyticsSectionProps {
  data: AdminDashboardSnapshot;
  onOutcome: <T>(res: ApiResult<T>, successMessage?: string) => boolean;
  onReload: () => Promise<void>;
  onFlash: (msg: string) => void;
}

export const AdminDashboardAnalyticsSection = memo(function AdminDashboardAnalyticsSection({
  data,
  onOutcome,
  onReload,
  onFlash,
}: AdminDashboardAnalyticsSectionProps) {
  const [busy, setBusy] = useState<string | null>(null);

  // Live verified calculated counts derived strictly from real Neon records
  const calculated = useMemo(() => {
    const activeClients = data.clients.filter((c) => c.is_active).length;
    const publishedProjects = data.clientProjects.filter((p) => p.is_published).length;
    const activeReels = data.reels.filter((r) => r.is_active).length;
    const publishedAchievements = data.achievements.filter((a) => a.is_published).length;
    const contentPieces = activeReels + publishedAchievements + publishedProjects;

    const publicPlatforms = data.platformMetrics.filter((p) => p.is_public);
    const totalViews = publicPlatforms
      .filter((p) => p.metric_type === 'views')
      .reduce((acc, p) => acc + (Number(p.value) || 0), 0);
    const totalReach = publicPlatforms
      .filter((p) => p.metric_type === 'reach')
      .reduce((acc, p) => acc + (Number(p.value) || 0), 0);

    const distinctPlatforms = new Set<string>();
    data.socialLinks
      .filter((s) => s.is_active)
      .forEach((s) => distinctPlatforms.add(s.platform.trim().toLowerCase()));
    publicPlatforms.forEach((p) => distinctPlatforms.add(p.platform.trim().toLowerCase()));

    return {
      total_clients: activeClients,
      total_projects_completed: publishedProjects,
      content_pieces_produced: contentPieces,
      combined_social_media_reach: totalReach,
      total_views_generated: totalViews,
      social_media_platforms_covered: distinctPlatforms.size,
      activeReels,
      publishedAchievements,
      publicHighlights: data.clientPublicHighlights.filter((h) => h.is_public && h.is_published)
        .length,
    };
  }, [data]);

  const usedKpiKeys = useMemo(
    () => new Set(data.metrics.map((m) => m.metric_key).filter(Boolean) as StudioKpiKey[]),
    [data.metrics],
  );

  // ---- A. New Headline KPI form state ----
  const firstUnusedKey =
    KPI_DEFINITIONS.find((k) => !usedKpiKeys.has(k.key))?.key ?? 'total_projects_completed';
  const [newKpi, setNewKpi] = useState<{
    metricKey: StudioKpiKey;
    label: string;
    value: string;
    unit: string;
    period: string;
    description: string;
    displayOrder: string;
    isPublic: boolean;
  }>({
    metricKey: firstUnusedKey,
    label: KPI_DEFINITIONS.find((k) => k.key === firstUnusedKey)?.defaultLabel ?? '',
    value: '',
    unit: '',
    period: '',
    description: '',
    displayOrder: String(KPI_DEFINITIONS.find((k) => k.key === firstUnusedKey)?.order ?? 1),
    isPublic: true,
  });

  // ---- B. New Monthly Reach & Views History form state ----
  const nowYear = new Date().getFullYear();
  const [newHistory, setNewHistory] = useState({
    metricType: 'views' as 'reach' | 'views',
    year: String(nowYear),
    month: String(new Date().getMonth() + 1),
    value: '',
    unit: '',
    source: '',
    verificationNotes: '',
    isPublic: false,
  });

  // ---- C. New Platform Performance form state ----
  const [newPlatform, setNewPlatform] = useState({
    platform: 'Instagram',
    metricType: 'views' as 'views' | 'reach',
    value: '',
    unit: '',
    periodStart: '',
    periodEnd: '',
    source: '',
    verificationNotes: '',
    displayOrder: String(data.platformMetrics.length + 1),
    isPublic: false,
  });

  const handleCreateKpi = async () => {
    if (busy) return;
    if (usedKpiKeys.has(newKpi.metricKey)) {
      return onFlash(
        `A KPI record for "${newKpi.metricKey}" already exists. Edit the existing row instead.`,
      );
    }
    if (!newKpi.label.trim() || !newKpi.value.trim()) {
      return onFlash('KPI label and value are required.');
    }
    if (/^\s*-\s*\d/.test(newKpi.value)) {
      return onFlash('KPI value cannot be negative.');
    }
    setBusy('create-kpi');
    try {
      const res = await createMetricApi({
        metricKey: newKpi.metricKey,
        label: newKpi.label.trim(),
        value: newKpi.value.trim(),
        unit: newKpi.unit.trim() || null,
        period: newKpi.period.trim() || null,
        description: newKpi.description.trim() || null,
        displayOrder: parseInt(newKpi.displayOrder, 10) || 0,
        isPublic: newKpi.isPublic,
      });
      if (onOutcome(res, 'Headline KPI saved to Neon.')) {
        const nextUnused = KPI_DEFINITIONS.find(
          (k) => k.key !== newKpi.metricKey && !usedKpiKeys.has(k.key),
        );
        setNewKpi({
          metricKey: nextUnused?.key ?? 'total_projects_completed',
          label: nextUnused?.defaultLabel ?? '',
          value: '',
          unit: '',
          period: '',
          description: '',
          displayOrder: String(nextUnused?.order ?? 1),
          isPublic: true,
        });
        await onReload();
      }
    } finally {
      setBusy(null);
    }
  };

  const handleCreateHistory = async () => {
    if (busy) return;
    const yearNum = Number.parseInt(newHistory.year, 10);
    const monthNum = Number.parseInt(newHistory.month, 10);
    const valNum = Number(newHistory.value);
    if (!Number.isInteger(yearNum) || yearNum < 2000 || yearNum > 2100) {
      return onFlash('Enter a valid 4-digit year (2000–2100).');
    }
    if (!Number.isInteger(monthNum) || monthNum < 1 || monthNum > 12) {
      return onFlash('Select a valid month.');
    }
    if (newHistory.value.trim() === '' || !Number.isFinite(valNum) || valNum < 0) {
      return onFlash('Enter a verified non-negative numeric value.');
    }

    const { periodStart, periodEnd } = buildMonthDateRange(yearNum, monthNum);
    setBusy('create-history');
    try {
      const res = await createMetricHistoryApi({
        metricType: newHistory.metricType,
        periodStart,
        periodEnd,
        value: valNum,
        unit: newHistory.unit.trim() || null,
        source: newHistory.source.trim() || null,
        verificationNotes: newHistory.verificationNotes.trim() || null,
        isPublic: newHistory.isPublic,
      });
      if (onOutcome(res, `Saved ${newHistory.metricType} history for ${formatMonthLabel(periodStart)}.`)) {
        setNewHistory((h) => ({
          ...h,
          value: '',
          unit: '',
          source: '',
          verificationNotes: '',
          isPublic: false,
        }));
        await onReload();
      }
    } finally {
      setBusy(null);
    }
  };

  const handleCreatePlatform = async () => {
    if (busy) return;
    const valNum = Number(newPlatform.value);
    if (!newPlatform.platform.trim()) {
      return onFlash('Platform name is required.');
    }
    if (newPlatform.value.trim() === '' || !Number.isFinite(valNum) || valNum < 0) {
      return onFlash('Enter a verified non-negative numeric value.');
    }
    const hasStart = Boolean(newPlatform.periodStart.trim());
    const hasEnd = Boolean(newPlatform.periodEnd.trim());
    if (hasStart !== hasEnd) {
      return onFlash('Enter both Period Start and Period End dates (or leave both blank).');
    }
    if (hasStart && hasEnd && newPlatform.periodEnd < newPlatform.periodStart) {
      return onFlash('Period End must be on or after Period Start.');
    }

    setBusy('create-platform');
    try {
      const res = await createPlatformMetricApi({
        platform: newPlatform.platform.trim(),
        metricType: newPlatform.metricType,
        value: valNum,
        unit: newPlatform.unit.trim() || null,
        periodStart: hasStart ? newPlatform.periodStart : null,
        periodEnd: hasEnd ? newPlatform.periodEnd : null,
        source: newPlatform.source.trim() || null,
        verificationNotes: newPlatform.verificationNotes.trim() || null,
        displayOrder: parseInt(newPlatform.displayOrder, 10) || 0,
        isPublic: newPlatform.isPublic,
      });
      if (onOutcome(res, `Saved ${newPlatform.platform.trim()} (${newPlatform.metricType}) to Neon.`)) {
        setNewPlatform((p) => ({
          ...p,
          value: '',
          unit: '',
          periodStart: '',
          periodEnd: '',
          source: '',
          verificationNotes: '',
          displayOrder: String(data.platformMetrics.length + 2),
          isPublic: false,
        }));
        await onReload();
      }
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* ==================== SECTION A: HEADLINE KPI MANAGEMENT ==================== */}
      <section className="panel p-6 space-y-5">
        <div>
          <p className="text-[10px] uppercase tracking-[0.28em] text-[#F3CD75]">
            Section A · Container 06 Dashboard KPI Cards
          </p>
          <h2 className="font-display text-xl text-gold mt-0.5">
            Headline KPI Management ({data.metrics.length} stored · 6 canonical slots)
          </h2>
          <p className="text-xs text-[#F5EBDD]/70 mt-1">
            Each of the 6 public KPI cards displays either an Admin-maintained public{' '}
            <code className="text-[#F3CD75]">studio_metrics</code> record (matched by unique{' '}
            <code className="text-[#F3CD75]">metric_key</code>) or the live verified Neon
            calculated count below when no manual override is published.
          </p>
        </div>

        {/* Calculated vs Manual Status Overview for all 6 KPI Slots */}
        <div className="border border-gold/25 bg-black/40 p-4 space-y-3">
          <p className="text-[10px] uppercase tracking-[0.25em] text-[#F3CD75]">
            Live Neon Calculated Reference &amp; Active Source per KPI Slot
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
            {KPI_DEFINITIONS.map((def) => {
              const manualRow = data.metrics.find((m) => m.metric_key === def.key);
              const calcVal = calculated[def.key];
              const isManualPublic = Boolean(manualRow?.is_public);
              return (
                <div key={def.key} className="border border-gold/20 bg-black/45 px-3 py-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] uppercase tracking-wider text-[#F5EBDD]/80 font-medium">
                      {def.defaultLabel}
                    </span>
                    <span
                      className={`text-[9px] uppercase tracking-widest px-1.5 py-0.5 border ${
                        isManualPublic
                          ? 'border-[#F3CD75]/70 text-[#F3CD75] bg-gold/10'
                          : 'border-emerald-400/50 text-emerald-300 bg-emerald-950/40'
                      }`}
                    >
                      {isManualPublic ? 'Manual KPI' : 'Calculated DB'}
                    </span>
                  </div>
                  <p className="text-gold font-semibold text-sm">
                    {isManualPublic && manualRow
                      ? `${manualRow.value}${manualRow.unit ? ` ${manualRow.unit}` : ''}`
                      : calcVal.toLocaleString()}
                  </p>
                  <p className="text-[10px] text-[#F5EBDD]/55">
                    Live DB count: {calcVal.toLocaleString()}
                    {manualRow && !manualRow.is_public ? ' · Manual draft saved (unpublished)' : ''}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Existing KPI Records */}
        <div className="space-y-3">
          {data.metrics.length === 0 ? (
            <p className="text-xs text-[#F5EBDD]/60">
              No manual KPI overrides stored yet. Add one below or rely on live Neon calculated totals.
            </p>
          ) : (
            data.metrics.map((m) => (
              <HeadlineKpiRow
                key={m.id}
                metric={m}
                usedKpiKeys={usedKpiKeys}
                calculatedMap={calculated}
                onOutcome={onOutcome}
                onReload={onReload}
                onFlash={onFlash}
              />
            ))
          )}
        </div>

        {/* Add New Headline KPI Form */}
        <div className="border-t border-gold/20 pt-4 space-y-3">
          <h3 className="text-xs uppercase tracking-[0.22em] text-gold/85">
            Add Headline KPI Record
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block">
              <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
                Canonical KPI Metric
              </span>
              <select
                aria-label="Canonical KPI Metric"
                value={newKpi.metricKey}
                onChange={(e) => {
                  const key = e.target.value as StudioKpiKey;
                  const def = KPI_DEFINITIONS.find((k) => k.key === key);
                  setNewKpi((prev) => ({
                    ...prev,
                    metricKey: key,
                    label: def?.defaultLabel ?? prev.label,
                    displayOrder: String(def?.order ?? prev.displayOrder),
                  }));
                }}
                className="w-full bg-black/60 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD]"
              >
                {KPI_DEFINITIONS.map((def) => (
                  <option key={def.key} value={def.key} disabled={usedKpiKeys.has(def.key)}>
                    {def.defaultLabel} {usedKpiKeys.has(def.key) ? '(Already Added)' : ''}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
                Display Label
              </span>
              <input
                type="text"
                value={newKpi.label}
                onChange={(e) => setNewKpi((k) => ({ ...k, label: e.target.value }))}
                className="w-full bg-black/50 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD]"
              />
            </label>
            <label className="block">
              <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
                Value
              </span>
              <input
                type="text"
                placeholder="e.g. 25+ or 1.2M"
                value={newKpi.value}
                onChange={(e) => setNewKpi((k) => ({ ...k, value: e.target.value }))}
                className="w-full bg-black/50 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD]"
              />
            </label>
            <label className="block">
              <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
                Unit (optional)
              </span>
              <input
                type="text"
                placeholder="e.g. views, brands"
                value={newKpi.unit}
                onChange={(e) => setNewKpi((k) => ({ ...k, unit: e.target.value }))}
                className="w-full bg-black/50 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD]"
              />
            </label>
            <label className="block">
              <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
                Reporting Period (optional)
              </span>
              <input
                type="text"
                placeholder="e.g. Jul – Dec 2026"
                value={newKpi.period}
                onChange={(e) => setNewKpi((k) => ({ ...k, period: e.target.value }))}
                className="w-full bg-black/50 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD]"
              />
            </label>
            <label className="block">
              <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
                Display Order
              </span>
              <input
                type="number"
                value={newKpi.displayOrder}
                onChange={(e) => setNewKpi((k) => ({ ...k, displayOrder: e.target.value }))}
                className="w-full bg-black/50 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD]"
              />
            </label>
          </div>
          <label className="block">
            <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
              Description (optional)
            </span>
            <input
              type="text"
              value={newKpi.description}
              onChange={(e) => setNewKpi((k) => ({ ...k, description: e.target.value }))}
              className="w-full bg-black/50 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD]"
            />
          </label>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs text-[#F5EBDD]/85">
              <input
                type="checkbox"
                checked={newKpi.isPublic}
                onChange={(e) => setNewKpi((k) => ({ ...k, isPublic: e.target.checked }))}
                className="accent-[#F5C52E]"
              />
              Publish publicly on Dashboard KPI card
            </label>
            <button
              type="button"
              disabled={busy === 'create-kpi' || usedKpiKeys.size >= KPI_DEFINITIONS.length}
              onClick={() => void handleCreateKpi()}
              className="btn-gold !py-2 !px-4 !text-xs disabled:opacity-50"
            >
              {busy === 'create-kpi' ? 'Saving KPI…' : 'Save Headline KPI'}
            </button>
          </div>
        </div>
      </section>

      {/* ==================== SECTION B: MONTHLY REACH & VIEWS HISTORY ==================== */}
      <section className="panel p-6 space-y-5">
        <div>
          <p className="text-[10px] uppercase tracking-[0.28em] text-[#F3CD75]">
            Section B · Trajectory Chart Source (`studio_metric_history`)
          </p>
          <h2 className="font-display text-xl text-gold mt-0.5">
            Monthly Reach &amp; Views History ({data.metricHistory.length})
          </h2>
          <p className="text-xs text-[#F5EBDD]/70 mt-1">
            Only records marked <strong>Public</strong> appear in the public Monthly Reach &amp;
            Views Trajectory chart. Verification notes remain strictly Admin-only and are never
            returned by public APIs.
          </p>
        </div>

        {/* Add Monthly History Record Form */}
        <div className="border border-gold/25 bg-black/35 p-4 space-y-3">
          <h3 className="text-xs uppercase tracking-[0.22em] text-gold/85">
            Add Monthly Performance Record
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <label className="block">
              <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
                Metric Type
              </span>
              <select
                aria-label="Monthly Metric Type"
                value={newHistory.metricType}
                onChange={(e) =>
                  setNewHistory((h) => ({ ...h, metricType: e.target.value as 'reach' | 'views' }))
                }
                className="w-full bg-black/60 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD]"
              >
                <option value="reach">Reach</option>
                <option value="views">Views</option>
              </select>
            </label>
            <label className="block">
              <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
                Month
              </span>
              <select
                aria-label="History Month"
                value={newHistory.month}
                onChange={(e) => setNewHistory((h) => ({ ...h, month: e.target.value }))}
                className="w-full bg-black/60 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD]"
              >
                {MONTHS.map((m) => (
                  <option key={m.value} value={String(m.value)}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
                Year
              </span>
              <input
                type="number"
                min={2000}
                max={2100}
                value={newHistory.year}
                onChange={(e) => setNewHistory((h) => ({ ...h, year: e.target.value }))}
                className="w-full bg-black/50 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD]"
              />
            </label>
            <label className="block">
              <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
                Verified Value
              </span>
              <input
                type="number"
                min={0}
                step="any"
                placeholder="e.g. 45000"
                value={newHistory.value}
                onChange={(e) => setNewHistory((h) => ({ ...h, value: e.target.value }))}
                className="w-full bg-black/50 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD]"
              />
            </label>
            <label className="block">
              <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
                Unit (optional)
              </span>
              <input
                type="text"
                placeholder="e.g. views / accounts"
                value={newHistory.unit}
                onChange={(e) => setNewHistory((h) => ({ ...h, unit: e.target.value }))}
                className="w-full bg-black/50 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD]"
              />
            </label>
            <label className="block">
              <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
                Source (optional)
              </span>
              <input
                type="text"
                placeholder="e.g. Meta Insights / YouTube Studio"
                value={newHistory.source}
                onChange={(e) => setNewHistory((h) => ({ ...h, source: e.target.value }))}
                className="w-full bg-black/50 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD]"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
                Verification Notes (Admin-Only · Never Public)
              </span>
              <input
                type="text"
                placeholder="Internal audit reference or screenshot date"
                value={newHistory.verificationNotes}
                onChange={(e) => setNewHistory((h) => ({ ...h, verificationNotes: e.target.value }))}
                className="w-full bg-black/50 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD]"
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs text-[#F5EBDD]/85">
              <input
                type="checkbox"
                checked={newHistory.isPublic}
                onChange={(e) => setNewHistory((h) => ({ ...h, isPublic: e.target.checked }))}
                className="accent-[#F5C52E]"
              />
              Publish publicly in Monthly Trajectory Chart
            </label>
            <button
              type="button"
              disabled={busy === 'create-history'}
              onClick={() => void handleCreateHistory()}
              className="btn-gold !py-2 !px-4 !text-xs disabled:opacity-50"
            >
              {busy === 'create-history' ? 'Saving…' : 'Add Monthly Record'}
            </button>
          </div>
        </div>

        {/* Editable History Table */}
        {data.metricHistory.length === 0 ? (
          <p className="text-xs text-[#F5EBDD]/60">
            No monthly history records stored yet. Add verified monthly Reach or Views entries above.
          </p>
        ) : (
          <div className="overflow-x-auto border border-gold/25">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-black/60 border-b border-gold/25 text-[10px] uppercase tracking-[0.2em] text-gold/85">
                  <th className="p-2.5">Metric</th>
                  <th className="p-2.5">Period</th>
                  <th className="p-2.5">Value</th>
                  <th className="p-2.5">Source &amp; Notes</th>
                  <th className="p-2.5">Public</th>
                  <th className="p-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gold/15">
                {data.metricHistory.map((row) => (
                  <MetricHistoryTableRow
                    key={row.id}
                    row={row}
                    onOutcome={onOutcome}
                    onReload={onReload}
                    onFlash={onFlash}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* ==================== SECTION C: PLATFORM PERFORMANCE MANAGEMENT ==================== */}
      <section className="panel p-6 space-y-5">
        <div>
          <p className="text-[10px] uppercase tracking-[0.28em] text-[#F3CD75]">
            Section C · Channel Distribution Source (`studio_platform_metrics`)
          </p>
          <h2 className="font-display text-xl text-gold mt-0.5">
            Platform Performance Management ({data.platformMetrics.length})
          </h2>
          <p className="text-xs text-[#F5EBDD]/70 mt-1">
            Controls the public <strong>Distribution by Channel</strong> panel directly from Neon.
            Supports Instagram, YouTube, Facebook, and custom platforms across Views and Reach.
          </p>
        </div>

        {/* Add Platform Metric Form */}
        <div className="border border-gold/25 bg-black/35 p-4 space-y-3">
          <h3 className="text-xs uppercase tracking-[0.22em] text-gold/85">
            Add Platform Analytics Record
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <label className="block">
              <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
                Platform
              </span>
              <input
                type="text"
                list="salasar-platform-suggestions"
                value={newPlatform.platform}
                onChange={(e) => setNewPlatform((p) => ({ ...p, platform: e.target.value }))}
                placeholder="Instagram, YouTube, Facebook…"
                className="w-full bg-black/50 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD]"
              />
              <datalist id="salasar-platform-suggestions">
                {PLATFORM_SUGGESTIONS.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </label>
            <label className="block">
              <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
                Metric Type
              </span>
              <select
                aria-label="Platform Metric Type"
                value={newPlatform.metricType}
                onChange={(e) =>
                  setNewPlatform((p) => ({ ...p, metricType: e.target.value as 'views' | 'reach' }))
                }
                className="w-full bg-black/60 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD]"
              >
                <option value="views">Views</option>
                <option value="reach">Reach</option>
              </select>
            </label>
            <label className="block">
              <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
                Verified Value
              </span>
              <input
                type="number"
                min={0}
                step="any"
                placeholder="e.g. 125000"
                value={newPlatform.value}
                onChange={(e) => setNewPlatform((p) => ({ ...p, value: e.target.value }))}
                className="w-full bg-black/50 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD]"
              />
            </label>
            <label className="block">
              <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
                Display Order
              </span>
              <input
                type="number"
                value={newPlatform.displayOrder}
                onChange={(e) => setNewPlatform((p) => ({ ...p, displayOrder: e.target.value }))}
                className="w-full bg-black/50 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD]"
              />
            </label>
            <label className="block">
              <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
                Period Start (optional)
              </span>
              <input
                type="date"
                value={newPlatform.periodStart}
                onChange={(e) => setNewPlatform((p) => ({ ...p, periodStart: e.target.value }))}
                className="w-full bg-black/50 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD]"
              />
            </label>
            <label className="block">
              <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
                Period End (optional)
              </span>
              <input
                type="date"
                value={newPlatform.periodEnd}
                onChange={(e) => setNewPlatform((p) => ({ ...p, periodEnd: e.target.value }))}
                className="w-full bg-black/50 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD]"
              />
            </label>
            <label className="block">
              <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
                Source (optional)
              </span>
              <input
                type="text"
                placeholder="e.g. Instagram Insights"
                value={newPlatform.source}
                onChange={(e) => setNewPlatform((p) => ({ ...p, source: e.target.value }))}
                className="w-full bg-black/50 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD]"
              />
            </label>
            <label className="block">
              <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
                Unit (optional)
              </span>
              <input
                type="text"
                placeholder="e.g. views / accounts"
                value={newPlatform.unit}
                onChange={(e) => setNewPlatform((p) => ({ ...p, unit: e.target.value }))}
                className="w-full bg-black/50 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD]"
              />
            </label>
          </div>
          <label className="block">
            <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
              Verification Notes (Admin-Only · Never Public)
            </span>
            <input
              type="text"
              placeholder="Internal verification note or export timestamp"
              value={newPlatform.verificationNotes}
              onChange={(e) => setNewPlatform((p) => ({ ...p, verificationNotes: e.target.value }))}
              className="w-full bg-black/50 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD]"
            />
          </label>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs text-[#F5EBDD]/85">
              <input
                type="checkbox"
                checked={newPlatform.isPublic}
                onChange={(e) => setNewPlatform((p) => ({ ...p, isPublic: e.target.checked }))}
                className="accent-[#F5C52E]"
              />
              Publish publicly in Distribution by Channel
            </label>
            <button
              type="button"
              disabled={busy === 'create-platform'}
              onClick={() => void handleCreatePlatform()}
              className="btn-gold !py-2 !px-4 !text-xs disabled:opacity-50"
            >
              {busy === 'create-platform' ? 'Saving…' : 'Add Platform Record'}
            </button>
          </div>
        </div>

        {/* Organized Platform Table */}
        {data.platformMetrics.length === 0 ? (
          <p className="text-xs text-[#F5EBDD]/60">
            No platform performance records stored yet. Add verified Instagram, YouTube, or other
            platform Views/Reach records above.
          </p>
        ) : (
          <div className="overflow-x-auto border border-gold/25">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-black/60 border-b border-gold/25 text-[10px] uppercase tracking-[0.2em] text-gold/85">
                  <th className="p-2.5">Platform</th>
                  <th className="p-2.5">Metric</th>
                  <th className="p-2.5">Value</th>
                  <th className="p-2.5">Period &amp; Order</th>
                  <th className="p-2.5">Source &amp; Notes</th>
                  <th className="p-2.5">Public</th>
                  <th className="p-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gold/15">
                {data.platformMetrics.map((row) => (
                  <PlatformMetricTableRow
                    key={row.id}
                    row={row}
                    onOutcome={onOutcome}
                    onReload={onReload}
                    onFlash={onFlash}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
});

const HeadlineKpiRow = memo(function HeadlineKpiRow({
  metric,
  usedKpiKeys,
  calculatedMap,
  onOutcome,
  onReload,
  onFlash,
}: {
  metric: NeonStudioMetric;
  usedKpiKeys: Set<StudioKpiKey>;
  calculatedMap: Record<StudioKpiKey, number>;
  onOutcome: <T>(res: ApiResult<T>, successMessage?: string) => boolean;
  onReload: () => Promise<void>;
  onFlash: (msg: string) => void;
}) {
  const [metricKey, setMetricKey] = useState<string>(metric.metric_key ?? '');
  const [label, setLabel] = useState(metric.label);
  const [value, setValue] = useState(metric.value);
  const [unit, setUnit] = useState(metric.unit ?? '');
  const [period, setPeriod] = useState(metric.period ?? '');
  const [description, setDescription] = useState(metric.description ?? '');
  const [displayOrder, setDisplayOrder] = useState(String(metric.display_order));
  const [isPublic, setIsPublic] = useState(metric.is_public);
  const [saving, setSaving] = useState(false);

  const isLegacyUnmapped = !metric.metric_key;

  return (
    <div className="border border-gold/25 p-4 space-y-3 bg-black/30">
      {isLegacyUnmapped && (
        <div className="border border-amber-400/50 bg-amber-950/35 px-3 py-2 text-[11px] text-amber-200">
          Legacy unmapped metric record (kept unpublished until assigned a canonical KPI key and
          confirmed).
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="block">
          <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
            KPI Key
          </span>
          <select
            value={metricKey}
            onChange={(e) => setMetricKey(e.target.value)}
            className="w-full bg-black/60 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD]"
          >
            <option value="">Unassigned (Legacy / Draft)</option>
            {KPI_DEFINITIONS.map((def) => {
              const takenByOther = usedKpiKeys.has(def.key) && metric.metric_key !== def.key;
              return (
                <option key={def.key} value={def.key} disabled={takenByOther}>
                  {def.defaultLabel} {takenByOther ? '(Assigned)' : ''}
                </option>
              );
            })}
          </select>
        </label>
        <label className="block">
          <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
            Label
          </span>
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="w-full bg-black/50 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD]"
          />
        </label>
        <label className="block">
          <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
            Value
          </span>
          <input
            type="text"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="w-full bg-black/50 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD]"
          />
        </label>
        <label className="block">
          <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
            Unit
          </span>
          <input
            type="text"
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            className="w-full bg-black/50 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD]"
          />
        </label>
        <label className="block">
          <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
            Reporting Period
          </span>
          <input
            type="text"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="w-full bg-black/50 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD]"
          />
        </label>
        <label className="block">
          <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
            Display Order
          </span>
          <input
            type="number"
            value={displayOrder}
            onChange={(e) => setDisplayOrder(e.target.value)}
            className="w-full bg-black/50 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD]"
          />
        </label>
      </div>
      <label className="block">
        <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
          Description
        </span>
        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="w-full bg-black/50 border border-gold/30 px-3 py-2 text-sm text-[#F5EBDD]"
        />
      </label>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-xs text-[#F5EBDD]/85">
          <input
            type="checkbox"
            checked={isPublic}
            onChange={(e) => setIsPublic(e.target.checked)}
            className="accent-[#F5C52E]"
          />
          Publicly visible on Container 06 Dashboard
          {metricKey && metricKey in calculatedMap && (
            <span className="text-[10px] text-gold/75 ml-2">
              (Live DB calculated: {calculatedMap[metricKey as StudioKpiKey].toLocaleString()})
            </span>
          )}
        </label>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={async () => {
              if (/^\s*-\s*\d/.test(value)) return onFlash('Value cannot be negative.');
              setSaving(true);
              try {
                const res = await updateMetricApi(metric.id, {
                  metricKey: metricKey || null,
                  label: label.trim() || metric.label,
                  value: value.trim(),
                  unit: unit.trim() || null,
                  period: period.trim() || null,
                  description: description.trim() || null,
                  displayOrder: parseInt(displayOrder, 10) || 0,
                  isPublic,
                });
                if (onOutcome(res, 'KPI updated in Neon.')) await onReload();
              } finally {
                setSaving(false);
              }
            }}
            className="btn-gold !py-1.5 !px-3.5 !text-xs disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={async () => {
              if (!window.confirm(`Delete KPI "${metric.label}"?`)) return;
              setSaving(true);
              try {
                const res = await deleteMetricApi(metric.id);
                if (onOutcome(res, 'KPI deleted from Neon.')) await onReload();
              } finally {
                setSaving(false);
              }
            }}
            className="btn-ghost !py-1.5 !px-3 !text-xs !border-red-400/50 !text-red-300"
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  );
});

const MetricHistoryTableRow = memo(function MetricHistoryTableRow({
  row,
  onOutcome,
  onReload,
  onFlash,
}: {
  row: NeonStudioMetricHistory;
  onOutcome: <T>(res: ApiResult<T>, successMessage?: string) => boolean;
  onReload: () => Promise<void>;
  onFlash: (msg: string) => void;
}) {
  const [metricType, setMetricType] = useState<'reach' | 'views'>(row.metric_type);
  const [periodStart, setPeriodStart] = useState(row.period_start.slice(0, 10));
  const [periodEnd, setPeriodEnd] = useState(row.period_end.slice(0, 10));
  const [value, setValue] = useState(String(row.value));
  const [source, setSource] = useState(row.source ?? '');
  const [notes, setNotes] = useState(row.verification_notes ?? '');
  const [isPublic, setIsPublic] = useState(row.is_public);
  const [saving, setSaving] = useState(false);

  return (
    <tr className="bg-black/25 align-top">
      <td className="p-2">
        <select
          value={metricType}
          onChange={(e) => setMetricType(e.target.value as 'reach' | 'views')}
          className="bg-black/60 border border-gold/30 px-2 py-1 text-xs text-[#F5EBDD]"
        >
          <option value="reach">Reach</option>
          <option value="views">Views</option>
        </select>
      </td>
      <td className="p-2 space-y-1">
        <p className="text-[10px] uppercase tracking-wider text-[#F3CD75]">
          {formatMonthLabel(periodStart)}
        </p>
        <div className="flex gap-1">
          <input
            type="date"
            value={periodStart}
            onChange={(e) => setPeriodStart(e.target.value)}
            className="bg-black/50 border border-gold/25 px-1.5 py-1 text-[11px] text-[#F5EBDD]"
          />
          <input
            type="date"
            value={periodEnd}
            onChange={(e) => setPeriodEnd(e.target.value)}
            className="bg-black/50 border border-gold/25 px-1.5 py-1 text-[11px] text-[#F5EBDD]"
          />
        </div>
      </td>
      <td className="p-2">
        <input
          type="number"
          min={0}
          step="any"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="w-28 bg-black/50 border border-gold/30 px-2 py-1 text-xs text-[#F5EBDD]"
        />
      </td>
      <td className="p-2 space-y-1">
        <input
          type="text"
          placeholder="Source"
          value={source}
          onChange={(e) => setSource(e.target.value)}
          className="w-full bg-black/50 border border-gold/25 px-2 py-1 text-[11px] text-[#F5EBDD]"
        />
        <input
          type="text"
          placeholder="Private verification notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="w-full bg-black/50 border border-gold/25 px-2 py-1 text-[11px] text-[#F5EBDD]/80"
        />
      </td>
      <td className="p-2">
        <label className="inline-flex items-center gap-1.5 text-[11px]">
          <input
            type="checkbox"
            checked={isPublic}
            onChange={(e) => setIsPublic(e.target.checked)}
            className="accent-[#F5C52E]"
          />
          <span>{isPublic ? 'Public' : 'Private'}</span>
        </label>
      </td>
      <td className="p-2 text-right whitespace-nowrap space-x-1.5">
        <button
          type="button"
          disabled={saving}
          onClick={async () => {
            const num = Number(value);
            if (!Number.isFinite(num) || num < 0) return onFlash('Value must be non-negative.');
            if (periodEnd < periodStart) return onFlash('Period End must be >= Period Start.');
            setSaving(true);
            try {
              const res = await updateMetricHistoryApi(row.id, {
                metricType,
                periodStart,
                periodEnd,
                value: num,
                source: source.trim() || null,
                verificationNotes: notes.trim() || null,
                isPublic,
              });
              if (onOutcome(res, 'Monthly history updated.')) await onReload();
            } finally {
              setSaving(false);
            }
          }}
          className="btn-gold !py-1 !px-2.5 !text-[10px]"
        >
          Save
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={async () => {
            if (!window.confirm(`Delete ${row.metric_type} history for ${formatMonthLabel(row.period_start)}?`)) return;
            setSaving(true);
            try {
              const res = await deleteMetricHistoryApi(row.id);
              if (onOutcome(res, 'Monthly history deleted.')) await onReload();
            } finally {
              setSaving(false);
            }
          }}
          className="btn-ghost !py-1 !px-2.5 !text-[10px] !border-red-400/50 !text-red-300"
        >
          Delete
        </button>
      </td>
    </tr>
  );
});

const PlatformMetricTableRow = memo(function PlatformMetricTableRow({
  row,
  onOutcome,
  onReload,
  onFlash,
}: {
  row: NeonStudioPlatformMetric;
  onOutcome: <T>(res: ApiResult<T>, successMessage?: string) => boolean;
  onReload: () => Promise<void>;
  onFlash: (msg: string) => void;
}) {
  const [platform, setPlatform] = useState(row.platform);
  const [metricType, setMetricType] = useState<'views' | 'reach'>(row.metric_type);
  const [value, setValue] = useState(String(row.value));
  const [periodStart, setPeriodStart] = useState(row.period_start?.slice(0, 10) ?? '');
  const [periodEnd, setPeriodEnd] = useState(row.period_end?.slice(0, 10) ?? '');
  const [displayOrder, setDisplayOrder] = useState(String(row.display_order));
  const [source, setSource] = useState(row.source ?? '');
  const [notes, setNotes] = useState(row.verification_notes ?? '');
  const [isPublic, setIsPublic] = useState(row.is_public);
  const [saving, setSaving] = useState(false);

  return (
    <tr className="bg-black/25 align-top">
      <td className="p-2">
        <input
          type="text"
          value={platform}
          onChange={(e) => setPlatform(e.target.value)}
          className="w-28 bg-black/50 border border-gold/30 px-2 py-1 text-xs text-[#F5EBDD]"
        />
      </td>
      <td className="p-2">
        <select
          value={metricType}
          onChange={(e) => setMetricType(e.target.value as 'views' | 'reach')}
          className="bg-black/60 border border-gold/30 px-2 py-1 text-xs text-[#F5EBDD]"
        >
          <option value="views">Views</option>
          <option value="reach">Reach</option>
        </select>
      </td>
      <td className="p-2">
        <input
          type="number"
          min={0}
          step="any"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="w-24 bg-black/50 border border-gold/30 px-2 py-1 text-xs text-[#F5EBDD]"
        />
      </td>
      <td className="p-2 space-y-1">
        <div className="flex gap-1">
          <input
            type="date"
            value={periodStart}
            onChange={(e) => setPeriodStart(e.target.value)}
            className="bg-black/50 border border-gold/25 px-1.5 py-1 text-[11px] text-[#F5EBDD]"
          />
          <input
            type="date"
            value={periodEnd}
            onChange={(e) => setPeriodEnd(e.target.value)}
            className="bg-black/50 border border-gold/25 px-1.5 py-1 text-[11px] text-[#F5EBDD]"
          />
        </div>
        <label className="inline-flex items-center gap-1 text-[10px] text-gold/75">
          Order:
          <input
            type="number"
            value={displayOrder}
            onChange={(e) => setDisplayOrder(e.target.value)}
            className="w-14 bg-black/50 border border-gold/25 px-1.5 py-0.5 text-[11px] text-[#F5EBDD]"
          />
        </label>
      </td>
      <td className="p-2 space-y-1">
        <input
          type="text"
          placeholder="Source"
          value={source}
          onChange={(e) => setSource(e.target.value)}
          className="w-full bg-black/50 border border-gold/25 px-2 py-1 text-[11px] text-[#F5EBDD]"
        />
        <input
          type="text"
          placeholder="Private verification notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="w-full bg-black/50 border border-gold/25 px-2 py-1 text-[11px] text-[#F5EBDD]/80"
        />
      </td>
      <td className="p-2">
        <label className="inline-flex items-center gap-1.5 text-[11px]">
          <input
            type="checkbox"
            checked={isPublic}
            onChange={(e) => setIsPublic(e.target.checked)}
            className="accent-[#F5C52E]"
          />
          <span>{isPublic ? 'Public' : 'Private'}</span>
        </label>
      </td>
      <td className="p-2 text-right whitespace-nowrap space-x-1.5">
        <button
          type="button"
          disabled={saving}
          onClick={async () => {
            const num = Number(value);
            if (!platform.trim()) return onFlash('Platform name is required.');
            if (!Number.isFinite(num) || num < 0) return onFlash('Value must be non-negative.');
            const hasStart = Boolean(periodStart);
            const hasEnd = Boolean(periodEnd);
            if (hasStart !== hasEnd) {
              return onFlash('Provide both Period Start and Period End (or clear both).');
            }
            if (hasStart && hasEnd && periodEnd < periodStart) {
              return onFlash('Period End must be >= Period Start.');
            }
            setSaving(true);
            try {
              const res = await updatePlatformMetricApi(row.id, {
                platform: platform.trim(),
                metricType,
                value: num,
                periodStart: hasStart ? periodStart : null,
                periodEnd: hasEnd ? periodEnd : null,
                displayOrder: parseInt(displayOrder, 10) || 0,
                source: source.trim() || null,
                verificationNotes: notes.trim() || null,
                isPublic,
              });
              if (onOutcome(res, `Updated ${platform.trim()} (${metricType}).`)) await onReload();
            } finally {
              setSaving(false);
            }
          }}
          className="btn-gold !py-1 !px-2.5 !text-[10px]"
        >
          Save
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={async () => {
            if (!window.confirm(`Delete ${row.platform} (${row.metric_type}) record?`)) return;
            setSaving(true);
            try {
              const res = await deletePlatformMetricApi(row.id);
              if (onOutcome(res, 'Platform metric deleted.')) await onReload();
            } finally {
              setSaving(false);
            }
          }}
          className="btn-ghost !py-1 !px-2.5 !text-[10px] !border-red-400/50 !text-red-300"
        >
          Delete
        </button>
      </td>
    </tr>
  );
});
