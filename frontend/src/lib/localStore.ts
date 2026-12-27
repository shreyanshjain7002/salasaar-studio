/**
 * SALASAR STUDIO — Standalone Local Storage Engine
 *
 * LocalStorage Key: salasar_studio_db_v1
 *
 * Manages all structured portfolio collections locally with:
 * - Schema versioning & safe hydration from canonical seed data
 * - Input validation & corruption recovery
 * - Full CRUD operations across all studio collections
 * - Cross-tab synchronization via BroadcastChannel + window storage event
 * - JSON export / import / reset support
 */

import type {
  ClientRow,
  ClientProfile,
  ClientProject,
  TimelineRow,
  StudioReel,
  StudioMetric,
  AchievementVideo,
  SocialLink,
  ContactDetails,
} from '@/lib/data';
import {
  FALLBACK_ACHIEVEMENT_VIDEOS,
  FALLBACK_CLIENT_PROFILES,
  FALLBACK_CLIENT_PROJECTS,
  FALLBACK_CLIENTS,
  FALLBACK_CONTACT_DETAILS,
  FALLBACK_PROJECT_TIMELINES,
  FALLBACK_SITE_SETTINGS,
  FALLBACK_SOCIAL_LINKS,
  FALLBACK_STUDIO_METRICS,
  FALLBACK_STUDIO_REELS,
} from '@/lib/fallbackData';

export const LOCAL_DB_STORAGE_KEY = 'salasar_studio_db_v1';
export const LOCAL_DB_SCHEMA_VERSION = 1;
export const DATA_REFRESH_EVENT = 'salasar:data-refresh';
const BROADCAST_CHANNEL_NAME = 'salasar_studio_db_sync';

export interface StoredTimelineRow extends TimelineRow {
  client_id: string;
}

export interface LocalPortfolioDatabase {
  schemaVersion: number;
  updatedAt: string;
  clients: ClientRow[];
  client_profiles: ClientProfile[];
  client_projects: ClientProject[];
  project_timelines: StoredTimelineRow[];
  studio_reels: StudioReel[];
  studio_metrics: StudioMetric[];
  achievement_videos: AchievementVideo[];
  social_links: SocialLink[];
  contact_details: ContactDetails;
  site_settings: Record<string, string>;
}

let memoryFallbackDb: LocalPortfolioDatabase | null = null;
let broadcastChannel: BroadcastChannel | null = null;

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function generateLocalId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createDefaultDatabase(): LocalPortfolioDatabase {
  return {
    schemaVersion: LOCAL_DB_SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
    clients: clone(FALLBACK_CLIENTS),
    client_profiles: clone(FALLBACK_CLIENT_PROFILES),
    client_projects: clone(FALLBACK_CLIENT_PROJECTS),
    project_timelines: clone(FALLBACK_PROJECT_TIMELINES),
    studio_reels: clone(FALLBACK_STUDIO_REELS),
    studio_metrics: clone(FALLBACK_STUDIO_METRICS),
    achievement_videos: clone(FALLBACK_ACHIEVEMENT_VIDEOS),
    social_links: clone(FALLBACK_SOCIAL_LINKS),
    contact_details: clone(FALLBACK_CONTACT_DETAILS),
    site_settings: clone(FALLBACK_SITE_SETTINGS),
  };
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Validates and merges a raw parsed JSON object against the canonical v1 schema.
 * Ensures missing collections fall back cleanly without discarding valid user edits.
 */
export function validateAndHydrateDatabase(raw: unknown): LocalPortfolioDatabase {
  const defaults = createDefaultDatabase();
  if (!isObjectRecord(raw)) return defaults;

  const pickArray = <T>(key: keyof LocalPortfolioDatabase, fallback: T[]): T[] => {
    const val = raw[key];
    return Array.isArray(val) ? (val as T[]) : fallback;
  };

  const rawContact = isObjectRecord(raw.contact_details) ? raw.contact_details : null;
  const hydratedContact: ContactDetails = rawContact
    ? {
        id: typeof rawContact.id === 'string' ? rawContact.id : defaults.contact_details.id,
        contact_name:
          typeof rawContact.contact_name === 'string'
            ? rawContact.contact_name
            : defaults.contact_details.contact_name,
        phone: typeof rawContact.phone === 'string' ? rawContact.phone : defaults.contact_details.phone,
        email: typeof rawContact.email === 'string' ? rawContact.email : defaults.contact_details.email,
        whatsapp_url:
          typeof rawContact.whatsapp_url === 'string' || rawContact.whatsapp_url === null
            ? (rawContact.whatsapp_url as string | null)
            : defaults.contact_details.whatsapp_url,
      }
    : defaults.contact_details;

  const rawSettings = isObjectRecord(raw.site_settings) ? raw.site_settings : null;
  const hydratedSettings: Record<string, string> = { ...defaults.site_settings };
  if (rawSettings) {
    for (const [k, v] of Object.entries(rawSettings)) {
      if (typeof v === 'string') hydratedSettings[k] = v;
    }
  }

  return {
    schemaVersion: LOCAL_DB_SCHEMA_VERSION,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : defaults.updatedAt,
    clients: pickArray<ClientRow>('clients', defaults.clients).map((c) => {
      const k = (c.name || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
      if (k === 'guptaindustry') return { ...c, name: 'Gupta Industries', slug: 'gupta-industries' };
      if (k === 'arghadesigner') return { ...c, name: 'Argha Designers', slug: 'argha-designers' };
      if (k === 'oriyabybafnas') return { ...c, name: "Osiya by Bafna's", slug: 'osiya-by-bafnas' };
      if (k === 'rajgarana' || k === 'rajgharna') return { ...c, name: 'Rajgharana', slug: 'rajgharana' };
      if (k === 'nakhralirestaurent') return { ...c, name: 'Nakhrali Restaurant', slug: 'nakhrali-restaurant' };
      if (k === 'isad') return { ...c, name: '15 AD', slug: '15-ad' };
      return c;
    }),
    client_profiles: pickArray<ClientProfile>('client_profiles', defaults.client_profiles),
    client_projects: pickArray<ClientProject>('client_projects', defaults.client_projects),
    project_timelines: pickArray<StoredTimelineRow>('project_timelines', defaults.project_timelines),
    studio_reels: pickArray<StudioReel>('studio_reels', defaults.studio_reels),
    studio_metrics: pickArray<StudioMetric>('studio_metrics', defaults.studio_metrics),
    achievement_videos: pickArray<AchievementVideo>('achievement_videos', defaults.achievement_videos),
    social_links: pickArray<SocialLink>('social_links', defaults.social_links),
    contact_details: hydratedContact,
    site_settings: hydratedSettings,
  };
}

function getBroadcastChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return null;
  if (!broadcastChannel) {
    broadcastChannel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
    broadcastChannel.onmessage = () => {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(DATA_REFRESH_EVENT));
      }
    };
  }
  return broadcastChannel;
}

if (typeof window !== 'undefined') {
  getBroadcastChannel();
  window.addEventListener('storage', (e) => {
    if (e.key === LOCAL_DB_STORAGE_KEY) {
      window.dispatchEvent(new CustomEvent(DATA_REFRESH_EVENT));
    }
  });
}

export function notifyLocalDataChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DATA_REFRESH_EVENT));
  }
  try {
    getBroadcastChannel()?.postMessage({ type: 'refresh', at: Date.now() });
  } catch {
    // Ignore BroadcastChannel errors in restricted contexts
  }
}

export function readLocalDatabase(): LocalPortfolioDatabase {
  if (typeof window === 'undefined' || !window.localStorage) {
    if (!memoryFallbackDb) memoryFallbackDb = createDefaultDatabase();
    return clone(memoryFallbackDb);
  }

  try {
    const raw = window.localStorage.getItem(LOCAL_DB_STORAGE_KEY);
    if (!raw) {
      const seeded = createDefaultDatabase();
      window.localStorage.setItem(LOCAL_DB_STORAGE_KEY, JSON.stringify(seeded));
      return clone(seeded);
    }
    const parsed: unknown = JSON.parse(raw);
    const hydrated = validateAndHydrateDatabase(parsed);
    if (
      !isObjectRecord(parsed) ||
      parsed.schemaVersion !== LOCAL_DB_SCHEMA_VERSION
    ) {
      window.localStorage.setItem(LOCAL_DB_STORAGE_KEY, JSON.stringify(hydrated));
    }
    return hydrated;
  } catch {
    const recovered = createDefaultDatabase();
    try {
      window.localStorage.setItem(LOCAL_DB_STORAGE_KEY, JSON.stringify(recovered));
    } catch {
      memoryFallbackDb = recovered;
    }
    return clone(recovered);
  }
}

export function writeLocalDatabase(next: LocalPortfolioDatabase): { ok: boolean; error?: string } {
  const stamped: LocalPortfolioDatabase = {
    ...next,
    schemaVersion: LOCAL_DB_SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
  };

  if (typeof window === 'undefined' || !window.localStorage) {
    memoryFallbackDb = clone(stamped);
    notifyLocalDataChanged();
    return { ok: true };
  }

  try {
    window.localStorage.setItem(LOCAL_DB_STORAGE_KEY, JSON.stringify(stamped));
    notifyLocalDataChanged();
    return { ok: true };
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'Unable to save to LocalStorage (browser storage quota may be full).';
    return { ok: false, error: message };
  }
}

export function updateLocalDatabase(
  mutator: (db: LocalPortfolioDatabase) => LocalPortfolioDatabase | void,
): { ok: boolean; error?: string; db: LocalPortfolioDatabase } {
  const current = readLocalDatabase();
  const maybeNext = mutator(current);
  const next = maybeNext ?? current;
  const res = writeLocalDatabase(next);
  return { ...res, db: next };
}

export function resetLocalDatabase(): { ok: boolean; error?: string } {
  return writeLocalDatabase(createDefaultDatabase());
}

export function exportLocalDatabaseJson(): string {
  return JSON.stringify(readLocalDatabase(), null, 2);
}

export function importLocalDatabaseJson(jsonText: string): { ok: boolean; error?: string } {
  try {
    const parsed: unknown = JSON.parse(jsonText);
    if (!isObjectRecord(parsed)) {
      return { ok: false, error: 'Backup JSON must be an object.' };
    }
    const hydrated = validateAndHydrateDatabase(parsed);
    return writeLocalDatabase(hydrated);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid JSON file.',
    };
  }
}

/* ==================== TYPED COLLECTION CRUD HELPERS ==================== */

export function updateContactDetailsRecord(updates: Partial<ContactDetails>) {
  return updateLocalDatabase((db) => {
    db.contact_details = {
      ...db.contact_details,
      ...updates,
    };
    if (updates.contact_name !== undefined) db.site_settings.contact_name = updates.contact_name;
    if (updates.phone !== undefined) db.site_settings.contact_phone = updates.phone;
    if (updates.email !== undefined) db.site_settings.contact_email = updates.email;
  });
}

export function setSiteSettingRecord(key: string, value: string) {
  return updateLocalDatabase((db) => {
    db.site_settings[key] = value;
    if (key === 'contact_name') db.contact_details.contact_name = value;
    if (key === 'contact_phone') db.contact_details.phone = value;
    if (key === 'contact_email') db.contact_details.email = value;
  });
}

export function upsertSocialLinkRecord(platform: string, updates: Partial<SocialLink>) {
  return updateLocalDatabase((db) => {
    const idx = db.social_links.findIndex((s) => s.platform === platform);
    if (idx >= 0) {
      db.social_links[idx] = { ...db.social_links[idx], ...updates, platform };
    } else {
      db.social_links.push({
        id: generateLocalId('social'),
        platform,
        label: updates.label || platform,
        url: updates.url ?? null,
        icon: updates.icon ?? platform,
        is_active: updates.is_active ?? true,
        display_order: updates.display_order ?? db.social_links.length + 1,
      });
    }
  });
}

export function deleteSocialLinkRecord(platform: string) {
  return updateLocalDatabase((db) => {
    db.social_links = db.social_links.filter((s) => s.platform !== platform);
  });
}

export function addClientRecord(
  input: {
    name: string;
    slug?: string;
    industry?: string | null;
    start_date?: string | null;
    description?: string | null;
    logo_url?: string | null;
    is_open?: boolean;
  },
  onboardingDate?: string,
) {
  let createdId = '';
  const result = updateLocalDatabase((db) => {
    createdId = generateLocalId('cl');
    const slug =
      input.slug?.trim() ||
      input.name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') ||
      createdId;
    db.clients.push({
      id: createdId,
      name: input.name.trim(),
      slug,
      logo_url: input.logo_url ?? null,
      industry: input.industry ?? null,
      start_date: input.start_date ?? onboardingDate ?? null,
      description: input.description ?? null,
      is_open: input.is_open ?? true,
      display_order: db.clients.length + 1,
      is_active: true,
    });
    if (onboardingDate) {
      db.client_profiles.push({
        client_id: createdId,
        onboarding_date: onboardingDate,
        first_project_video_url: null,
        video_thumbnail_url: null,
        social_stats: {},
        social_stats_updated_at: new Date().toISOString(),
      });
    }
  });
  return { ...result, createdId };
}

export function updateClientRecord(id: string, updates: Partial<ClientRow>) {
  return updateLocalDatabase((db) => {
    const idx = db.clients.findIndex((c) => c.id === id);
    if (idx >= 0) db.clients[idx] = { ...db.clients[idx], ...updates };
  });
}

export function deleteClientRecord(id: string) {
  return updateLocalDatabase((db) => {
    db.clients = db.clients.filter((c) => c.id !== id);
    db.client_profiles = db.client_profiles.filter((p) => p.client_id !== id);
    db.client_projects = db.client_projects.filter((p) => p.client_id !== id);
    db.project_timelines = db.project_timelines.filter((t) => t.client_id !== id);
  });
}

export function upsertClientProfileRecord(
  clientId: string,
  profileUpdates: Partial<Omit<ClientProfile, 'client_id'>>,
  replaceTimelines?: Array<{ title: string; milestone_date?: string | null; description?: string | null }>,
) {
  return updateLocalDatabase((db) => {
    const idx = db.client_profiles.findIndex((p) => p.client_id === clientId);
    const base: ClientProfile =
      idx >= 0
        ? db.client_profiles[idx]
        : {
            client_id: clientId,
            onboarding_date: null,
            first_project_video_url: null,
            video_thumbnail_url: null,
            social_stats: {},
            social_stats_updated_at: null,
          };
    const next: ClientProfile = {
      ...base,
      ...profileUpdates,
      client_id: clientId,
      social_stats_updated_at: new Date().toISOString(),
    };
    if (idx >= 0) {
      db.client_profiles[idx] = next;
    } else {
      db.client_profiles.push(next);
    }

    if (replaceTimelines) {
      db.project_timelines = db.project_timelines.filter((t) => t.client_id !== clientId);
      replaceTimelines.forEach((t, i) => {
        db.project_timelines.push({
          id: generateLocalId('tl'),
          client_id: clientId,
          title: t.title,
          milestone_date: t.milestone_date ?? null,
          description: t.description ?? null,
          display_order: i + 1,
        });
      });
    }
  });
}

export function addClientProjectRecord(input: Omit<ClientProject, 'id'>) {
  return updateLocalDatabase((db) => {
    db.client_projects.push({
      ...input,
      id: generateLocalId('proj'),
    });
  });
}

export function updateClientProjectRecord(id: string, updates: Partial<ClientProject>) {
  return updateLocalDatabase((db) => {
    const idx = db.client_projects.findIndex((p) => p.id === id);
    if (idx >= 0) db.client_projects[idx] = { ...db.client_projects[idx], ...updates };
  });
}

export function deleteClientProjectRecord(id: string) {
  return updateLocalDatabase((db) => {
    db.client_projects = db.client_projects.filter((p) => p.id !== id);
  });
}

export function addStudioReelRecord(input: Omit<StudioReel, 'id'>) {
  return updateLocalDatabase((db) => {
    db.studio_reels.push({
      ...input,
      id: generateLocalId('reel'),
      is_active: input.is_active ?? true,
    });
  });
}

export function updateStudioReelRecord(id: string, updates: Partial<StudioReel>) {
  return updateLocalDatabase((db) => {
    const idx = db.studio_reels.findIndex((r) => r.id === id);
    if (idx >= 0) db.studio_reels[idx] = { ...db.studio_reels[idx], ...updates };
  });
}

export function deleteStudioReelRecord(id: string) {
  return updateLocalDatabase((db) => {
    db.studio_reels = db.studio_reels.filter((r) => r.id !== id);
  });
}

export function addStudioMetricRecord(input: Omit<StudioMetric, 'id'>) {
  return updateLocalDatabase((db) => {
    db.studio_metrics.push({
      ...input,
      id: generateLocalId('metric'),
      updated_at: new Date().toISOString(),
    });
  });
}

export function updateStudioMetricRecord(id: string, updates: Partial<StudioMetric>) {
  return updateLocalDatabase((db) => {
    const idx = db.studio_metrics.findIndex((m) => m.id === id);
    if (idx >= 0) {
      db.studio_metrics[idx] = {
        ...db.studio_metrics[idx],
        ...updates,
        updated_at: new Date().toISOString(),
      };
    }
  });
}

export function deleteStudioMetricRecord(id: string) {
  return updateLocalDatabase((db) => {
    db.studio_metrics = db.studio_metrics.filter((m) => m.id !== id);
  });
}

export function addAchievementVideoRecord(input: Omit<AchievementVideo, 'id'>) {
  return updateLocalDatabase((db) => {
    db.achievement_videos.push({
      ...input,
      id: generateLocalId('ach'),
      updated_at: new Date().toISOString(),
    });
  });
}

export function updateAchievementVideoRecord(id: string, updates: Partial<AchievementVideo>) {
  return updateLocalDatabase((db) => {
    const idx = db.achievement_videos.findIndex((v) => v.id === id);
    if (idx >= 0) {
      db.achievement_videos[idx] = {
        ...db.achievement_videos[idx],
        ...updates,
        updated_at: new Date().toISOString(),
      };
    }
  });
}

export function deleteAchievementVideoRecord(id: string) {
  return updateLocalDatabase((db) => {
    db.achievement_videos = db.achievement_videos.filter((v) => v.id !== id);
  });
}
