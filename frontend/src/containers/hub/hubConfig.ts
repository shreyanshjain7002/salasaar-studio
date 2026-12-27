import {
  BarChart3,
  Briefcase,
  Clapperboard,
  Eye,
  Film,
  Globe2,
  Share2,
  Trophy,
  Users,
} from 'lucide-react';
import type { StudioMetric } from '@/lib/data';

export type HubSectionId = 'growth' | 'dashboard' | 'achievements';

export const HUB_PALETTE = {
  deepCrimson: '#4A0D16',
  royalBurgundy: '#710F1B',
  midnightMaroon: '#180609',
  antiqueGold: '#D4A63D',
  champagneGold: '#F3CD75',
  warmIvory: '#F5EBDD',
} as const;

export interface HubBlockMeta {
  id: HubSectionId;
  number: string;
  title: string;
  eyebrow: string;
  description: string;
  coverImage: string;
  icon: typeof Clapperboard;
}

export const HUB_BLOCKS: readonly HubBlockMeta[] = [
  {
    id: 'growth',
    number: '01',
    title: 'GROWTH',
    eyebrow: 'BEHIND THE SCENES',
    description: 'Behind the Scenes — The Creative Process Behind Our Work.',
    coverImage: '/assets/hub/hub-growth.jpg',
    icon: Clapperboard,
  },
  {
    id: 'dashboard',
    number: '02',
    title: 'DASHBOARD',
    eyebrow: 'STUDIO PERFORMANCE',
    description: 'Studio Performance — Our Numbers, Growth and Reach.',
    coverImage: '/assets/hub/hub-dashboard.jpg',
    icon: BarChart3,
  },
  {
    id: 'achievements',
    number: '03',
    title: 'ACHIEVEMENTS',
    eyebrow: 'CLIENT SUCCESS',
    description: 'Client Success — Our Highest-Reaching Creative Work.',
    coverImage: '/assets/hub/hub-achievements.jpg',
    icon: Trophy,
  },
] as const;

export type CanonicalKpiKey =
  | 'total_projects_completed'
  | 'total_clients'
  | 'content_pieces_produced'
  | 'combined_social_media_reach'
  | 'total_views_generated'
  | 'social_media_platforms_covered';

export interface CanonicalMetricSlot {
  key: CanonicalKpiKey;
  label: string;
  shortHint: string;
  icon: typeof Briefcase;
  matchTerms: readonly string[];
}

/**
 * Six canonical approved public-facing SALASAR Studio performance metrics.
 * Matched strictly by `studio_metrics.metric_key` first, then legacy label match.
 * Never fabricates values — unmatched slots display verified calculated DB values or an explicit unavailable state.
 */
export const CANONICAL_DASHBOARD_METRICS: readonly CanonicalMetricSlot[] = [
  {
    key: 'total_projects_completed',
    label: 'TOTAL PROJECTS COMPLETED',
    shortHint: 'Delivered studio engagements',
    icon: Briefcase,
    matchTerms: ['total projects completed', 'projects completed', 'total projects', 'projects'],
  },
  {
    key: 'total_clients',
    label: 'TOTAL CLIENTS',
    shortHint: 'Partner brands served',
    icon: Users,
    matchTerms: ['total clients', 'active clients', 'clients served', 'clients'],
  },
  {
    key: 'content_pieces_produced',
    label: 'CONTENT PIECES PRODUCED',
    shortHint: 'Reels, films & brand creatives',
    icon: Film,
    matchTerms: ['content pieces produced', 'content produced', 'published content', 'content pieces', 'creatives'],
  },
  {
    key: 'combined_social_media_reach',
    label: 'COMBINED SOCIAL MEDIA REACH',
    shortHint: 'Cumulative cross-platform reach',
    icon: Share2,
    matchTerms: ['combined social media reach', 'social media reach', 'total reach', 'combined reach', 'reach'],
  },
  {
    key: 'total_views_generated',
    label: 'TOTAL VIEWS GENERATED',
    shortHint: 'Verified organic & campaign views',
    icon: Eye,
    matchTerms: ['total views generated', 'total views', 'video views', 'views'],
  },
  {
    key: 'social_media_platforms_covered',
    label: 'SOCIAL MEDIA PLATFORMS COVERED',
    shortHint: 'Active distribution channels',
    icon: Globe2,
    matchTerms: ['social media platforms covered', 'platforms covered', 'social platforms', 'platforms'],
  },
] as const;

export function matchMetricToSlot(
  metrics: StudioMetric[],
  slot: CanonicalMetricSlot,
  usedIds: Set<string>,
): StudioMetric | null {
  // 1. Authoritative canonical metric_key match
  const byKey = metrics.find(
    (m) => !usedIds.has(m.id) && m.metric_key === slot.key,
  );
  if (byKey) {
    usedIds.add(byKey.id);
    return byKey;
  }

  // 2. Fallback label match only for legacy rows without a metric_key
  for (const term of slot.matchTerms) {
    const exact = metrics.find(
      (m) => !usedIds.has(m.id) && !m.metric_key && m.label.trim().toLowerCase() === term,
    );
    if (exact) {
      usedIds.add(exact.id);
      return exact;
    }
  }
  for (const term of slot.matchTerms) {
    const partial = metrics.find(
      (m) => !usedIds.has(m.id) && !m.metric_key && m.label.trim().toLowerCase().includes(term),
    );
    if (partial) {
      usedIds.add(partial.id);
      return partial;
    }
  }
  return null;
}

export function formatCompactCount(n: number): string {
  if (!Number.isFinite(n)) return '0';
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString();
}

export function parseNumericMetric(raw: string): {
  numeric: number | null;
  prefix: string;
  suffix: string;
  decimals: number;
} {
  const trimmed = raw.trim();
  const match = trimmed.match(/^([^0-9-]*)(-?[0-9][0-9,]*(?:\.[0-9]+)?)(.*)$/);
  if (!match) {
    return { numeric: null, prefix: '', suffix: '', decimals: 0 };
  }
  const [, prefix, numPart, suffix] = match;
  const cleaned = numPart.replace(/,/g, '');
  const numeric = Number(cleaned);
  if (!Number.isFinite(numeric)) {
    return { numeric: null, prefix: '', suffix: '', decimals: 0 };
  }
  const dotIdx = cleaned.indexOf('.');
  const decimals = dotIdx >= 0 ? cleaned.length - dotIdx - 1 : 0;
  return { numeric, prefix, suffix, decimals };
}

export function isSchemaCacheError(err: string | null): boolean {
  if (!err) return false;
  const lower = err.toLowerCase();
  return lower.includes('schema cache') || lower.includes('could not find the table');
}

export function formatLastUpdated(date: Date | null): string {
  if (!date) return 'Awaiting live sync';
  return date.toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
