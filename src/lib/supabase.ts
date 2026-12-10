import { createClient } from '@supabase/supabase-js';

function normalizeSupabaseUrl(raw: string | undefined): string {
  if (!raw) return 'https://placeholder.supabase.co';
  const trimmed = raw.trim().replace(/^['"]|['"]$/g, '');
  try {
    return new URL(trimmed).origin;
  } catch {
    return trimmed;
  }
}

const rawUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const rawAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(rawUrl?.trim() && rawAnonKey?.trim());
export const supabaseUrl = normalizeSupabaseUrl(rawUrl);
const supabaseAnonKey = (rawAnonKey ?? '').trim().replace(/^['"]|['"]$/g, '') || 'placeholder-anon-key';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
