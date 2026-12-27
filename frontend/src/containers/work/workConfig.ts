import { normalizeOfficialClientName, type ClientRow } from '@/lib/data';

/**
 * Verified local client logo assets confirmed to exist on disk under `public/assets/clients/`.
 * Clients without a local file on disk (04, 06, 07, 10) are intentionally omitted so no
 * spurious 404 requests occur; database/IndexedDB `client.logo_url` is always respected first.
 */
const VERIFIED_LOCAL_LOGOS_BY_SLUG: Record<string, string> = {
  'kalyan-medicare': '/assets/clients/client-01-logo.webp',
  'gupta-industries': '/assets/clients/client-02-logo.webp',
  'gupta-industry': '/assets/clients/client-02-logo.webp',
  'diya-enterprises': '/assets/clients/client-03-logo.webp',
  'shree-duggar': '/assets/clients/client-05-logo.webp',
  'shree-duggars': '/assets/clients/client-05-logo.webp',
  'salasar-wedding-decor': '/assets/clients/client-08-logo.webp',
  'nakhrali-restaurant': '/assets/clients/client-09-logo.webp',
  'nakhrali-restaurent': '/assets/clients/client-09-logo.webp',
};

const VERIFIED_LOCAL_LOGOS_BY_ID: Record<string, string> = {
  'cl-1': '/assets/clients/client-01-logo.webp',
  'cl-2': '/assets/clients/client-02-logo.webp',
  'cl-3': '/assets/clients/client-03-logo.webp',
  'cl-5': '/assets/clients/client-05-logo.webp',
  'cl-8': '/assets/clients/client-08-logo.webp',
  'cl-9': '/assets/clients/client-09-logo.webp',
};

function normalizeClientKey(raw: string | undefined | null): string {
  if (!raw) return '';
  return raw
    .trim()
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Resolves a verified logo URL for a client:
 * 1. Explicit `client.logo_url` from local DB / Neon (allows Admin overrides to work immediately)
 * 2. Verified permanent asset in `public/assets/clients/`
 * 3. `null` when unavailable (never fabricates a logo or probes missing paths)
 */
export function resolveVerifiedClientLogo(
  client: Pick<ClientRow, 'id' | 'slug' | 'name' | 'logo_url'>,
): string | null {
  if (client.logo_url?.trim()) return client.logo_url.trim();
  const slugKey = normalizeClientKey(client.slug);
  if (VERIFIED_LOCAL_LOGOS_BY_SLUG[slugKey]) return VERIFIED_LOCAL_LOGOS_BY_SLUG[slugKey];
  const nameKey = normalizeClientKey(client.name);
  if (VERIFIED_LOCAL_LOGOS_BY_SLUG[nameKey]) return VERIFIED_LOCAL_LOGOS_BY_SLUG[nameKey];
  const idKey = normalizeClientKey(client.id);
  if (VERIFIED_LOCAL_LOGOS_BY_ID[idKey]) return VERIFIED_LOCAL_LOGOS_BY_ID[idKey];
  return null;
}

/**
 * Preserves the approved boxed "15 AD" brand identity regardless of legacy slug/name aliases.
 */
export function isBoxedBrand(name: string, slug?: string): boolean {
  const upper = name.trim().toUpperCase();
  const normSlug = normalizeClientKey(slug);
  return upper === '15 AD' || upper === 'IS AD' || normSlug === '15-ad' || normSlug === 'is-ad';
}

export function getClientDisplayName(client: Pick<ClientRow, 'name' | 'slug'>): string {
  return isBoxedBrand(client.name, client.slug) ? '15 AD' : normalizeOfficialClientName(client);
}

export function getClientMonogram(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'SS';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}
