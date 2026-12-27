import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DATA_REFRESH_EVENT,
  notifyLocalDataChanged,
  readLocalDatabase,
  type LocalPortfolioDatabase,
} from '@/lib/localStore';

import { API_BASE_URL, API_ORIGIN } from '@/config/api';

export const DEFAULT_PORTFOLIO_HEADING_COLOR = '#F5E6C3';
const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

export function resolvePublicMediaDeliveryUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/api/')) {
    return `${API_ORIGIN}${trimmed}`;
  }
  return trimmed;
}

export interface PublicMainPageBackground {
  id: string;
  url: string;
  mimeType: string | null;
  sizeBytes: number | null;
  width: number | null;
  height: number | null;
  updatedAt: string | null;
}

export interface PublicMainPageAppearance {
  background: PublicMainPageBackground | null;
  backgroundFit: 'cover' | 'contain';
  portfolioHeadingColor: string;
  defaultHeadingColor: string;
  updatedAt: string | null;
}

export interface ClientRow {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  industry?: string | null;
  start_date?: string | null;
  description?: string | null;
  is_open: boolean;
  display_order: number;
  is_active?: boolean;
}

export interface ClientProject {
  id: string;
  client_id: string;
  project_name: string;
  project_description: string | null;
  first_video_url: string | null;
  thumbnail_url: string | null;
  platform: string | null;
  published_at: string | null;
  display_order?: number;
}

export interface ClientProfile {
  client_id: string;
  onboarding_date: string | null;
  first_project_video_url: string | null;
  video_thumbnail_url: string | null;
  social_stats: Record<string, string | number>;
  social_stats_updated_at: string | null;
}

export interface TimelineRow {
  id: string;
  milestone_date: string | null;
  title: string;
  description: string | null;
  display_order: number;
  highlight_type?: string | null;
  project_name?: string | null;
  media_url?: string | null;
  media_source_type?: string | null;
  thumbnail_url?: string | null;
}

export interface PublicClientSocialDashboard {
  stats: Record<string, string>;
  updatedAt: string | null;
}

export interface PublicClientHighlight {
  id: string;
  client_id: string;
  client_name?: string;
  client_slug?: string;
  client_project_id: string | null;
  project_name?: string | null;
  title: string;
  description: string | null;
  highlight_type: string;
  display_date: string | null;
  display_order: number;
  media_asset_id: string | null;
  media_source_type?: string | null;
  media_provider?: string | null;
  media_source_url?: string | null;
  media_embed_url?: string | null;
  media_public_url?: string | null;
  thumbnail_media_id: string | null;
  thumbnail_public_url?: string | null;
}

export interface StudioReel {
  id: string;
  title: string;
  description: string | null;
  project_reference?: string | null;
  project_id?: string | null;
  thumbnail_url: string | null;
  video_url: string | null;
  display_order: number;
  is_active?: boolean;
}

export interface StudioMetric {
  id: string;
  metric_key?: string | null;
  label: string;
  value: string;
  unit?: string | null;
  period?: string | null;
  description: string | null;
  display_order: number;
  updated_at?: string | null;
}

export interface StudioMetricHistory {
  id: string;
  metric_type: 'reach' | 'views';
  period_start: string;
  period_end: string;
  value: number;
  unit?: string | null;
  source?: string | null;
  updated_at?: string | null;
}

export interface StudioPlatformMetric {
  id: string;
  platform: string;
  metric_type: 'views' | 'reach';
  value: number;
  unit?: string | null;
  period_start?: string | null;
  period_end?: string | null;
  source?: string | null;
  display_order: number;
  updated_at?: string | null;
}

export interface AchievementVideo {
  id: string;
  client_id?: string | null;
  client_name?: string | null;
  client_logo_url?: string | null;
  campaign_name?: string | null;
  title: string;
  thumbnail_url: string | null;
  thumbnail_media_id?: string | null;
  video_url: string | null;
  video_media_id?: string | null;
  /** Resolved media source type from Neon `media_assets` (when linked to a public published asset). */
  video_source_type?: 'r2_upload' | 'instagram_embed' | 'youtube_embed' | null;
  /** MIME type of the linked R2 media asset (e.g. `video/mp4`). */
  video_mime_type?: string | null;
  /** Resolved public delivery URL exclusively for verified published R2 videos (never an Instagram URL). */
  native_video_url?: string | null;
  /** Preserves original external/Instagram URL metadata even when an R2 MP4 is linked via `video_media_id`. */
  source_video_url?: string | null;
  platform: string | null;
  total_views: number;
  reach?: number | null;
  display_order?: number;
  is_published: boolean;
  updated_at?: string | null;
}

export interface SocialLink {
  id?: string;
  platform: string;
  label: string;
  url: string | null;
  icon?: string | null;
  is_active?: boolean;
  display_order: number;
}

export interface ContactDetails {
  id?: string;
  contact_name: string;
  phone: string;
  email: string;
  whatsapp_url?: string | null;
}

interface PublicMediaAssetRow {
  id: string;
  source_type: 'r2_upload' | 'instagram_embed' | 'youtube_embed';
  provider: string;
  source_url: string | null;
  embed_url: string | null;
  public_url: string | null;
  mime_type?: string | null;
}

interface LivePublicPortfolioPayload {
  contactDetails: (ContactDetails & { id?: number }) | null;
  siteSettings: { key: string; value: string | null }[];
  clients: (ClientRow & { logo_media_id?: string | null })[];
  clientProjects: (ClientProject & {
    video_media_id?: string | null;
    thumbnail_media_id?: string | null;
  })[];
  publicHighlights: PublicClientHighlight[];
  reels: (StudioReel & {
    video_media_id?: string | null;
    thumbnail_media_id?: string | null;
  })[];
  metrics: StudioMetric[];
  metricHistory?: StudioMetricHistory[];
  platformMetrics?: StudioPlatformMetric[];
  achievements: (AchievementVideo & {
    video_media_id?: string | null;
    thumbnail_media_id?: string | null;
  })[];
  socialLinks: SocialLink[];
  mediaAssets: PublicMediaAssetRow[];
  mainPageAppearance?: PublicMainPageAppearance | null;
}

interface PublicStoreState {
  status: 'idle' | 'loading' | 'live' | 'error';
  payload: LivePublicPortfolioPayload | null;
  error: string | null;
  lastUpdated: Date | null;
  localRevision: number;
}

let cachedLocalDb: LocalPortfolioDatabase | null = null;
let cachedLocalRevision = 0;

function getCachedLocalDatabase(revision?: number): LocalPortfolioDatabase {
  void revision;
  if (!cachedLocalDb) {
    cachedLocalDb = readLocalDatabase();
  }
  return cachedLocalDb;
}

function invalidateLocalDbCache() {
  cachedLocalDb = null;
  cachedLocalRevision += 1;
}

let storeState: PublicStoreState = {
  status: 'idle',
  payload: null,
  error: null,
  lastUpdated: null,
  localRevision: 0,
};

let inflightFetch: Promise<void> | null = null;
const listeners = new Set<() => void>();

function notifyListeners() {
  for (const listener of listeners) listener();
}

async function loadPublicPortfolioFromApi(force = false): Promise<void> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return;
  if (!force && storeState.status === 'live' && storeState.payload) return;
  if (inflightFetch) return inflightFetch;

  storeState = {
    ...storeState,
    status: storeState.payload ? storeState.status : 'loading',
    error: null,
  };
  notifyListeners();

  inflightFetch = (async () => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 6000);
    try {
      const res = await fetch(`${API_BASE_URL}/portfolio/public`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
        signal: controller.signal,
      });

      if (!res.ok) {
        throw new Error(`Public portfolio API returned HTTP ${res.status}`);
      }

      const json = (await res.json()) as {
        success?: boolean;
        data?: LivePublicPortfolioPayload;
      };

      if (!json.success || !json.data) {
        throw new Error('Malformed public portfolio API response.');
      }

      storeState = {
        status: 'live',
        payload: json.data,
        error: null,
        lastUpdated: new Date(),
        localRevision: cachedLocalRevision,
      };
    } catch (err) {
      storeState = {
        status: 'error',
        payload: storeState.payload,
        error: err instanceof Error ? err.message : 'Unable to reach public portfolio API.',
        lastUpdated: storeState.lastUpdated,
        localRevision: cachedLocalRevision,
      };
    } finally {
      window.clearTimeout(timer);
      inflightFetch = null;
      notifyListeners();
    }
  })();

  return inflightFetch;
}

/**
 * Immediately patches `mainPageAppearance` in the in-memory public portfolio store
 * so admin background/fit/heading-colour updates reflect on frame 0 with zero refetch lag.
 */
export function applyPublicAppearanceUpdate(next: PublicMainPageAppearance) {
  if (storeState.payload) {
    storeState = {
      ...storeState,
      payload: {
        ...storeState.payload,
        mainPageAppearance: next,
      },
      lastUpdated: new Date(),
    };
    notifyListeners();
  }
}

export function emitDataRefresh() {
  invalidateLocalDbCache();
  // notifyLocalDataChanged triggers the DATA_REFRESH_EVENT listener below which refreshes once
  notifyLocalDataChanged();
}

if (typeof window !== 'undefined') {
  window.addEventListener(DATA_REFRESH_EVENT, () => {
    invalidateLocalDbCache();
    storeState = { ...storeState, localRevision: cachedLocalRevision };
    notifyListeners();
    void loadPublicPortfolioFromApi(true);
  });
}

function usePublicPortfolioStore() {
  const [snapshot, setSnapshot] = useState<PublicStoreState>(storeState);

  useEffect(() => {
    const onChange = () => setSnapshot(storeState);
    listeners.add(onChange);
    if (storeState.status === 'idle') {
      void loadPublicPortfolioFromApi(false);
    }
    return () => {
      listeners.delete(onChange);
    };
  }, []);

  const refetch = useCallback(() => {
    void loadPublicPortfolioFromApi(true);
  }, []);

  return { ...snapshot, refetch };
}

function resolveCanonicalMediaUrl(
  mediaMap: Map<string, PublicMediaAssetRow>,
  mediaId: string | null | undefined,
  fallbackUrl: string | null | undefined,
): string | null {
  if (mediaId) {
    const asset = mediaMap.get(mediaId);
    if (asset) {
      if (asset.source_type === 'r2_upload') {
        return resolvePublicMediaDeliveryUrl(
          asset.public_url || `/api/media/${encodeURIComponent(asset.id)}/content`,
        );
      }
      if (
        (asset.source_type === 'instagram_embed' || asset.source_type === 'youtube_embed') &&
        (asset.source_url || asset.embed_url)
      ) {
        return asset.source_url || asset.embed_url;
      }
    }
  }

  const trimmed = fallbackUrl?.trim() || '';
  if (!trimmed) return null;

  // Never serve an admin-only media endpoint to public portfolio views
  if (/\/api\/media\/admin\/[^/]+\/content$/i.test(trimmed)) {
    return null;
  }

  return resolvePublicMediaDeliveryUrl(trimmed);
}

function buildMediaMap(payload: LivePublicPortfolioPayload | null): Map<string, PublicMediaAssetRow> {
  const map = new Map<string, PublicMediaAssetRow>();
  if (payload?.mediaAssets) {
    for (const m of payload.mediaAssets) {
      map.set(m.id, m);
    }
  }
  return map;
}

interface CollectionHookResult<T> {
  data: T[];
  error: string | null;
  loading: boolean;
  isFallback: boolean;
  lastUpdated: Date | null;
  refetch: () => void;
}

function useLiveOrFallbackCollection<T>(
  extractLive: (payload: LivePublicPortfolioPayload, mediaMap: Map<string, PublicMediaAssetRow>) => T[],
  extractFallback: (db: LocalPortfolioDatabase) => T[],
): CollectionHookResult<T> {
  const store = usePublicPortfolioStore();

  // Memoize fallback data strictly by localRevision so idle -> loading -> live(empty)/error
  // transitions NEVER mint new array references and never trigger re-renders in open 3D scenes.
  const extractFallbackRef = useRef(extractFallback);
  extractFallbackRef.current = extractFallback;
  const fallbackData = useMemo(
    () => extractFallbackRef.current(getCachedLocalDatabase(store.localRevision)),
    [store.localRevision],
  );

  const extractLiveRef = useRef(extractLive);
  extractLiveRef.current = extractLive;
  const liveData = useMemo(() => {
    if (store.status !== 'live' || !store.payload) return null;
    const mediaMap = buildMediaMap(store.payload);
    const liveRows = extractLiveRef.current(store.payload, mediaMap);
    return liveRows.length > 0 ? liveRows : null;
  }, [store.status, store.payload]);

  const data = liveData ?? fallbackData;
  const isFallback = liveData === null;

  return {
    data,
    error: store.status === 'error' ? store.error : null,
    loading: store.status === 'loading',
    isFallback,
    lastUpdated: store.lastUpdated,
    refetch: store.refetch,
  };
}

const CANONICAL_CLIENT_NAMES_BY_KEY: Record<string, string> = {
  guptaindustry: 'Gupta Industries',
  guptaindustries: 'Gupta Industries',
  arghadesigner: 'Argha Designers',
  arghadesigners: 'Argha Designers',
  oriyabybafnas: "Osiya by Bafna's",
  osiyabybafnas: "Osiya by Bafna's",
  rajgarana: 'Rajgharana',
  rajgharna: 'Rajgharana',
  rajgharana: 'Rajgharana',
  nakhralirestaurent: 'Nakhrali Restaurant',
  nakhralirestaurant: 'Nakhrali Restaurant',
  isad: '15 AD',
  '15ad': '15 AD',
};

/**
 * Normalizes known legacy client display spellings to official SALASAR Studio brand names
 * while strictly preserving canonical client IDs, slugs, relationships, and media links.
 */
// Locally maintained client start dates. These override API values for the
// public client dashboard until the dates are moved into the live admin data flow.
const LOCAL_CLIENT_START_DATES: Record<string, string> = {
  'kalyanmedicare': '2026-08-17',
  'guptaindustries': '2026-08-08',
  'diyaenterprises': '2026-07-05',
  'arghadesigners': '2026-10-05',
  'shreeduggar': '2026-04-04',
  'osiyabybafnas': '2026-07-01',
  'rajgharana': '2026-11-02',
  'salasarweddingdecor': '2026-11-08',
  'nakhralirestaurant': '2026-02-02',
  '15ad': '2026-10-03',
};

export function normalizeOfficialClientName(
  client: Pick<ClientRow, 'name' | 'slug'>,
): string {
  const nameKey = (client.name || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  if (CANONICAL_CLIENT_NAMES_BY_KEY[nameKey]) {
    return CANONICAL_CLIENT_NAMES_BY_KEY[nameKey];
  }
  const slugKey = (client.slug || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  if (CANONICAL_CLIENT_NAMES_BY_KEY[slugKey]) {
    return CANONICAL_CLIENT_NAMES_BY_KEY[slugKey];
  }
  return client.name;
}

export function useClients() {
  const res = useLiveOrFallbackCollection<ClientRow>(
    (payload, mediaMap) =>
      payload.clients
        .map((c) => ({
          ...c,
          logo_url: resolveCanonicalMediaUrl(mediaMap, c.logo_media_id, c.logo_url),
        }))
        .sort((a, b) => a.display_order - b.display_order),
    (db) => [...db.clients].sort((a, b) => a.display_order - b.display_order),
  );

  const normalized = useMemo(
    () =>
      res.data.map((c) => {
        const officialName = normalizeOfficialClientName(c);
        const clientKey = officialName.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
        const localStartDate = LOCAL_CLIENT_START_DATES[clientKey];
        return {
          ...c,
          name: officialName,
          start_date: c.start_date || localStartDate || null,
        };
      }),
    [res.data],
  );
  return { ...res, data: normalized };
}

export const useStudioReels = () =>
  useLiveOrFallbackCollection<StudioReel>(
    (payload, mediaMap) =>
      payload.reels
        .filter((r) => r.is_active !== false)
        .map((r) => ({
          ...r,
          video_url: resolveCanonicalMediaUrl(mediaMap, r.video_media_id, r.video_url),
          thumbnail_url: resolveCanonicalMediaUrl(mediaMap, r.thumbnail_media_id, r.thumbnail_url),
        }))
        .sort((a, b) => a.display_order - b.display_order),
    (db) =>
      db.studio_reels
        .filter((r) => r.is_active !== false)
        .sort((a, b) => a.display_order - b.display_order),
  );

export const useStudioMetrics = () =>
  useLiveOrFallbackCollection<StudioMetric>(
    (payload) => [...payload.metrics].sort((a, b) => a.display_order - b.display_order),
    (db) => [...db.studio_metrics].sort((a, b) => a.display_order - b.display_order),
  );

export const useStudioMetricHistory = () =>
  useLiveOrFallbackCollection<StudioMetricHistory>(
    (payload) =>
      [...(payload.metricHistory ?? [])]
        .map((h) => ({ ...h, value: Number(h.value) || 0 }))
        .sort((a, b) => a.period_start.localeCompare(b.period_start)),
    () => [],
  );

export const useStudioPlatformMetrics = () =>
  useLiveOrFallbackCollection<StudioPlatformMetric>(
    (payload) =>
      [...(payload.platformMetrics ?? [])]
        .map((p) => ({ ...p, value: Number(p.value) || 0 }))
        .sort(
          (a, b) =>
            a.display_order - b.display_order || a.platform.localeCompare(b.platform),
        ),
    () => [],
  );

export const usePublicClientProjects = () =>
  useLiveOrFallbackCollection<ClientProject>(
    (payload) => [...payload.clientProjects],
    (db) => [...db.client_projects],
  );

export const useAchievementVideos = () =>
  useLiveOrFallbackCollection<AchievementVideo>(
    (payload, mediaMap) => {
      const clientsById = new Map(payload.clients.map((c) => [c.id, c]));
      return payload.achievements
        .map((a) => {
          const client = a.client_id ? clientsById.get(a.client_id) : undefined;
          const linkedVideoAsset = a.video_media_id ? mediaMap.get(a.video_media_id) : undefined;
          const isPublishedR2Video =
            linkedVideoAsset?.source_type === 'r2_upload' &&
            (!linkedVideoAsset.mime_type || linkedVideoAsset.mime_type.startsWith('video/'));

          const nativeVideoUrl = isPublishedR2Video
            ? resolvePublicMediaDeliveryUrl(
                linkedVideoAsset.public_url ||
                  `/api/media/${encodeURIComponent(linkedVideoAsset.id)}/content`,
              )
            : null;

          const preservedSourceUrl = a.video_url?.trim() || null;

          return {
            ...a,
            client_name: a.client_name ?? client?.name ?? null,
            client_logo_url:
              a.client_logo_url ??
              (client
                ? resolveCanonicalMediaUrl(mediaMap, client.logo_media_id, client.logo_url)
                : null),
            video_media_id: a.video_media_id ?? null,
            thumbnail_media_id: a.thumbnail_media_id ?? null,
            video_source_type: linkedVideoAsset?.source_type ?? null,
            video_mime_type: linkedVideoAsset?.mime_type ?? null,
            native_video_url: nativeVideoUrl,
            source_video_url: preservedSourceUrl,
            video_url:
              nativeVideoUrl ??
              resolveCanonicalMediaUrl(mediaMap, a.video_media_id, a.video_url),
            thumbnail_url: resolveCanonicalMediaUrl(
              mediaMap,
              a.thumbnail_media_id,
              a.thumbnail_url,
            ),
            total_views: Number(a.total_views) || 0,
            reach: a.reach !== null && a.reach !== undefined ? Number(a.reach) : null,
            is_published: a.is_published === true,
          };
        })
        .sort((a, b) => (Number(b.total_views) || 0) - (Number(a.total_views) || 0));
    },
    (db) =>
      [...db.achievement_videos].sort(
        (a, b) => (Number(b.total_views) || 0) - (Number(a.total_views) || 0),
      ),
  );

export const useSocialLinks = () =>
  useLiveOrFallbackCollection<SocialLink>(
    (payload) => [...payload.socialLinks].sort((a, b) => a.display_order - b.display_order),
    (db) => [...db.social_links].sort((a, b) => a.display_order - b.display_order),
  );

/**
 * Public Container 03 & Container 05 Client Showcase Hook.
 * Strictly returns ONLY published public `client_projects`, curated public
 * `client_public_highlights` (Project Timeline), and explicitly published public
 * `site_settings` projections (featured project ID & verified manual social stats).
 * NEVER fetches or exposes private `client_profiles` or internal `project_timelines`.
 */
export function useClientProfile(clientId: string | null) {
  const store = usePublicPortfolioStore();

  return useMemo(() => {
    if (!clientId) {
      return {
        profile: null as ClientProfile | null,
        projects: [] as ClientProject[],
        featuredProject: null as ClientProject | null,
        timeline: [] as TimelineRow[],
        socialStats: null as PublicClientSocialDashboard | null,
        error: null as string | null,
        loading: false,
      };
    }

    if (store.status === 'live' && store.payload && store.payload.clients.length > 0) {
      const mediaMap = buildMediaMap(store.payload);
      const settingsMap = new Map<string, string>();
      for (const s of store.payload.siteSettings ?? []) {
        if (s.key && s.value) settingsMap.set(s.key, s.value);
      }

      const projects: ClientProject[] = store.payload.clientProjects
        .filter((p) => p.client_id === clientId)
        .map((p) => ({
          ...p,
          first_video_url: resolveCanonicalMediaUrl(mediaMap, p.video_media_id, p.first_video_url),
          thumbnail_url: resolveCanonicalMediaUrl(mediaMap, p.thumbnail_media_id, p.thumbnail_url),
        }))
        .sort((a, b) => (b.published_at ?? '').localeCompare(a.published_at ?? ''));

      const featuredId = settingsMap.get(`client_featured_project:${clientId}`)?.trim() || null;
      const featuredProject =
        (featuredId ? projects.find((p) => p.id === featuredId) ?? null : null) ??
        projects.find((p) => Boolean(p.first_video_url)) ??
        projects[0] ??
        null;

      let socialStats: PublicClientSocialDashboard | null = null;
      const rawSocial = settingsMap.get(`client_public_social_stats:${clientId}`)?.trim();
      if (rawSocial) {
        try {
          const parsed = JSON.parse(rawSocial) as {
            stats?: Record<string, unknown>;
            updatedAt?: string | null;
          };
          if (parsed?.stats && typeof parsed.stats === 'object') {
            const cleanStats: Record<string, string> = {};
            for (const [k, v] of Object.entries(parsed.stats)) {
              const key = k.trim();
              const val = String(v ?? '').trim();
              if (key && val) cleanStats[key] = val;
            }
            if (Object.keys(cleanStats).length > 0) {
              socialStats = { stats: cleanStats, updatedAt: parsed.updatedAt ?? null };
            }
          }
        } catch {
          socialStats = null;
        }
      }

      const highlights: TimelineRow[] = store.payload.publicHighlights
        .filter((h) => h.client_id === clientId)
        .map((h) => {
          const mediaUrl = resolveCanonicalMediaUrl(
            mediaMap,
            h.media_asset_id,
            h.media_public_url || h.media_source_url || h.media_embed_url || null,
          );
          const thumbUrl = resolveCanonicalMediaUrl(
            mediaMap,
            h.thumbnail_media_id,
            h.thumbnail_public_url || null,
          );
          return {
            id: h.id,
            milestone_date: h.display_date,
            title: h.title,
            description: h.description,
            display_order: h.display_order,
            highlight_type: h.highlight_type,
            project_name: h.project_name ?? null,
            media_url: mediaUrl,
            media_source_type: h.media_source_type ?? null,
            thumbnail_url: thumbUrl,
          };
        })
        .sort((a, b) => a.display_order - b.display_order);

      return {
        // Private client_profiles are strictly admin-only and never exposed publicly
        profile: null as ClientProfile | null,
        projects,
        featuredProject,
        timeline: highlights,
        socialStats,
        error: null as string | null,
        loading: false,
      };
    }

    // Safe fallback when Neon DB is still empty or backend is unreachable
    const db = getCachedLocalDatabase(store.localRevision);
    const fallbackProjects = db.client_projects
      .filter((p) => p.client_id === clientId)
      .sort((a, b) => (b.published_at ?? '').localeCompare(a.published_at ?? ''));
    return {
      profile: null as ClientProfile | null,
      projects: fallbackProjects,
      featuredProject:
        fallbackProjects.find((p) => Boolean(p.first_video_url)) ?? fallbackProjects[0] ?? null,
      timeline: [] as TimelineRow[],
      socialStats: null as PublicClientSocialDashboard | null,
      error: store.status === 'error' ? store.error : null,
      loading: store.status === 'loading',
    };
  }, [clientId, store.status, store.payload, store.error, store.localRevision]);
}

export function useSiteSetting(key: string): string {
  const { data } = useSiteSettings();
  return data[key] ?? '';
}

export function useSiteSettings() {
  const store = usePublicPortfolioStore();

  const fallbackSettings = useMemo(
    () => getCachedLocalDatabase(store.localRevision).site_settings,
    [store.localRevision],
  );

  const data = useMemo(() => {
    if (store.status === 'live' && store.payload && store.payload.siteSettings.length > 0) {
      const merged: Record<string, string> = { ...fallbackSettings };
      for (const s of store.payload.siteSettings) {
        if (s.value !== null && s.value !== undefined) {
          merged[s.key] = s.value;
        }
      }
      return merged;
    }
    return fallbackSettings;
  }, [store.status, store.payload, fallbackSettings]);

  return {
    data,
    error: store.status === 'error' ? store.error : null,
    loading: store.status === 'loading',
    isFallback: !(store.status === 'live' && (store.payload?.siteSettings.length ?? 0) > 0),
    lastUpdated: store.lastUpdated,
    refetch: store.refetch,
  };
}

export function useContactDetails(): ContactDetails {
  const store = usePublicPortfolioStore();
  const { data: settings } = useSiteSettings();

  const fallbackContact = useMemo(
    () => getCachedLocalDatabase(store.localRevision).contact_details,
    [store.localRevision],
  );

  return useMemo(() => {
    if (store.status === 'live' && store.payload?.contactDetails) {
      const d = store.payload.contactDetails;
      return {
        id: String(d.id ?? '1'),
        contact_name: d.contact_name || settings.contact_name || 'Hardik Sharda',
        phone: d.phone || settings.contact_phone || '',
        email: d.email || settings.contact_email || '',
        whatsapp_url: d.whatsapp_url ?? null,
      };
    }

    const d = fallbackContact;
    return {
      id: d.id,
      contact_name: d.contact_name || settings.contact_name || 'Hardik Sharda',
      phone: d.phone || settings.contact_phone || '',
      email: d.email || settings.contact_email || '',
      whatsapp_url: d.whatsapp_url ?? null,
    };
  }, [store.status, store.payload, settings, fallbackContact]);
}

/**
 * Public Main Page Appearance hook backed by Neon `public.main_page_appearance`.
 * Defaults strictly to plain white (`background: null`) and original champagne gold (`#F5E6C3`)
 * whenever no custom background or heading colour is published.
 */
export function useMainPageAppearance(): PublicMainPageAppearance & {
  loading: boolean;
  refetch: () => void;
} {
  const store = usePublicPortfolioStore();

  const resolved = useMemo<PublicMainPageAppearance>(() => {
    const raw = store.payload?.mainPageAppearance;
    const rawColor = raw?.portfolioHeadingColor?.trim() || '';
    const safeColor = HEX_COLOR_RE.test(rawColor)
      ? rawColor.toUpperCase()
      : DEFAULT_PORTFOLIO_HEADING_COLOR;
    const fit: 'cover' | 'contain' = raw?.backgroundFit === 'contain' ? 'contain' : 'cover';

    const bgUrl = resolvePublicMediaDeliveryUrl(raw?.background?.url);
    const background: PublicMainPageBackground | null =
      raw?.background && bgUrl
        ? {
            id: raw.background.id,
            url: bgUrl,
            mimeType: raw.background.mimeType ?? null,
            sizeBytes: raw.background.sizeBytes ?? null,
            width: raw.background.width ?? null,
            height: raw.background.height ?? null,
            updatedAt: raw.background.updatedAt ?? null,
          }
        : null;

    return {
      background,
      backgroundFit: fit,
      portfolioHeadingColor: safeColor,
      defaultHeadingColor: DEFAULT_PORTFOLIO_HEADING_COLOR,
      updatedAt: raw?.updatedAt ?? null,
    };
  }, [store.payload]);

  return {
    ...resolved,
    loading: store.status === 'loading',
    refetch: store.refetch,
  };
}
