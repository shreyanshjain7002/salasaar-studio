import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import {
  FALLBACK_CATEGORIES,
  FALLBACK_CLIENTS,
  FALLBACK_CONTACT_DETAILS,
  FALLBACK_PROCESS_STAGES,
  FALLBACK_SERVICES,
  FALLBACK_SOCIAL_LINKS,
  FALLBACK_STUDIO_PROFILE,
} from '@/lib/fallbackData';

export interface StudioProfile {
  id?: number;
  studio_name: string;
  founder_name: string;
  tagline: string;
  intro: string;
  philosophy: string;
  experience: string;
  established: string;
  reach: string;
  founder_photo_url: string | null;
  logo_url: string | null;
  about_content?: string | null;
  story?: string | null;
  vision?: string | null;
  mission?: string | null;
  approach_difference?: string | null;
  growth_commitment?: string | null;
  contact_email?: string | null;
  contact_phone?: string | null;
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
}

export interface ServiceCategory {
  id: string;
  name: string;
  display_order: number;
}

export interface Service {
  id: string;
  category_id: string;
  category?: string | null;
  name: string;
  description: string | null;
  icon?: string | null;
  display_order: number;
  is_active?: boolean;
}

export interface ProcessStage {
  id: string;
  stage_number: number;
  title: string;
  description: string | null;
  image_url?: string | null;
  display_order?: number;
  is_active?: boolean;
}

export interface StudioReel {
  id: string;
  title: string;
  description: string | null;
  project_reference?: string | null;
  thumbnail_url: string | null;
  video_url: string | null;
  display_order: number;
  is_active?: boolean;
}

export interface StudioMetric {
  id: string;
  label: string;
  value: string;
  unit?: string | null;
  period?: string | null;
  description: string | null;
  display_order: number;
}

export interface AchievementVideo {
  id: string;
  client_id?: string | null;
  client_name?: string | null;
  client_logo_url?: string | null;
  campaign_name?: string | null;
  title: string;
  thumbnail_url: string | null;
  video_url: string | null;
  platform: string | null;
  total_views: number;
  reach?: number | null;
  is_published: boolean;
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

const DATA_REFRESH_EVENT = 'salasaar:data-refresh';

export function emitDataRefresh() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DATA_REFRESH_EVENT));
  }
}

function useRefreshTick(): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const handler = () => setTick((n) => n + 1);
    window.addEventListener(DATA_REFRESH_EVENT, handler);
    return () => window.removeEventListener(DATA_REFRESH_EVENT, handler);
  }, []);
  return tick;
}

function useTableData<T>(
  table: string,
  select: string,
  order?: { column: string; ascending: boolean },
  fallback?: T[],
): { data: T[]; error: string | null; loading: boolean; isFallback: boolean; refetch: () => void } {
  const [data, setData] = useState<T[]>(fallback ?? []);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [isFallback, setIsFallback] = useState(Boolean(fallback));
  const [localTick, setLocalTick] = useState(0);
  const globalTick = useRefreshTick();

  const refetch = useCallback(() => setLocalTick((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      let query = supabase.from(table).select(select);
      if (order) query = query.order(order.column, { ascending: order.ascending });
      const { data: rows, error: err } = await query;
      if (cancelled) return;
      if (err) {
        setError(err.message);
        if (fallback && fallback.length > 0) {
          setData(fallback);
          setIsFallback(true);
        } else {
          setData([]);
          setIsFallback(false);
        }
      } else {
        const list = (rows ?? []) as T[];
        if (list.length === 0 && fallback && fallback.length > 0) {
          setData(fallback);
          setIsFallback(true);
        } else {
          setData(list);
          setIsFallback(false);
        }
        setError(null);
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table, select, localTick, globalTick]);

  return { data, error, loading, isFallback, refetch };
}

export const useStudioProfile = () =>
  useTableData<StudioProfile>('studio_profile', '*', undefined, [FALLBACK_STUDIO_PROFILE]);

export const useClients = () =>
  useTableData<ClientRow>('clients', '*', { column: 'display_order', ascending: true }, FALLBACK_CLIENTS);

export const useServiceCategories = () =>
  useTableData<ServiceCategory>(
    'service_categories',
    '*',
    { column: 'display_order', ascending: true },
    FALLBACK_CATEGORIES,
  );

export const useServices = () =>
  useTableData<Service>('services', '*', { column: 'display_order', ascending: true }, FALLBACK_SERVICES);

export const useProcessStages = () =>
  useTableData<ProcessStage>(
    'process_stages',
    '*',
    { column: 'stage_number', ascending: true },
    FALLBACK_PROCESS_STAGES,
  );

export const useStudioReels = () =>
  useTableData<StudioReel>('studio_reels', '*', { column: 'display_order', ascending: true });

export const useStudioMetrics = () =>
  useTableData<StudioMetric>('studio_metrics', '*', { column: 'display_order', ascending: true });

export const useAchievementVideos = () =>
  useTableData<AchievementVideo>('achievement_videos', '*', { column: 'total_views', ascending: false });

export const useSocialLinks = () =>
  useTableData<SocialLink>('social_links', '*', { column: 'display_order', ascending: true }, FALLBACK_SOCIAL_LINKS);

export function useClientProfile(clientId: string | null) {
  const [profile, setProfile] = useState<ClientProfile | null>(null);
  const [projects, setProjects] = useState<ClientProject[]>([]);
  const [timeline, setTimeline] = useState<TimelineRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const globalTick = useRefreshTick();

  useEffect(() => {
    if (!clientId) {
      setProfile(null);
      setProjects([]);
      setTimeline([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    (async () => {
      const [profileRes, timelineRes, projectsRes] = await Promise.all([
        supabase.from('client_profiles').select('*').eq('client_id', clientId).maybeSingle(),
        supabase
          .from('project_timelines')
          .select('*')
          .eq('client_id', clientId)
          .order('display_order', { ascending: true }),
        supabase
          .from('client_projects')
          .select('*')
          .eq('client_id', clientId)
          .order('published_at', { ascending: false }),
      ]);
      if (cancelled) return;
      if (profileRes.error && !profileRes.error.message.includes('schema cache')) {
        setError(profileRes.error.message);
      } else {
        setProfile(profileRes.data ?? null);
      }
      if (!timelineRes.error) setTimeline(timelineRes.data ?? []);
      if (!projectsRes.error) setProjects((projectsRes.data ?? []) as ClientProject[]);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [clientId, globalTick]);

  return { profile, projects, timeline, error, loading };
}

export function useSiteSetting(key: string): string {
  const [value, setValue] = useState('');
  const globalTick = useRefreshTick();
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await supabase.from('site_settings').select('value').eq('key', key).maybeSingle();
      if (!cancelled && data?.value) setValue(data.value);
    })();
    return () => {
      cancelled = true;
    };
  }, [key, globalTick]);
  return value;
}

export function useContactDetails(): ContactDetails {
  const [details, setDetails] = useState<ContactDetails>(FALLBACK_CONTACT_DETAILS);
  const contactName = useSiteSetting('contact_name');
  const contactPhone = useSiteSetting('contact_phone');
  const contactEmail = useSiteSetting('contact_email');
  const globalTick = useRefreshTick();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await supabase.from('contact_details').select('*').limit(1).maybeSingle();
      if (!cancelled && data) {
        setDetails({
          id: data.id,
          contact_name: data.contact_name || contactName || 'Hardik Sharda',
          phone: data.phone || contactPhone || '',
          email: data.email || contactEmail || '',
          whatsapp_url: data.whatsapp_url ?? null,
        });
      } else if (!cancelled) {
        setDetails({
          contact_name: contactName || FALLBACK_CONTACT_DETAILS.contact_name,
          phone: contactPhone || '',
          email: contactEmail || '',
          whatsapp_url: null,
        });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [contactName, contactPhone, contactEmail, globalTick]);

  return details;
}
