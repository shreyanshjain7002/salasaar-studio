import { normalizeOfficialClientName, type ClientRow } from '@/lib/data';

/**
 * SALASAR STUDIO — Royal Crimson & Antique Gold UI tokens for Container 03.
 */
export const WORK_ROYAL_THEME = {
  deepCrimson: '#4A0D16',
  royalBurgundy: '#710F1B',
  midnightMaroon: '#180609',
  antiqueGold: '#D4A63D',
  champagneGold: '#F3CD75',
  warmIvory: '#F5EBDD',
} as const;

/**
 * Vibrant, natural industrial shipping-container palette for the 10 primary interactive
 * client containers — resembles an authentic colourful international cargo fleet while
 * contrasting cleanly against the white & Royal Crimson vessel hull.
 */
export const MARITIME_CLIENT_PALETTE: readonly string[] = [
  // Upper Level (Clients 01–05)
  '#1F5FA0', // 01 — Kalyan Medicare · Ocean Blue
  '#1F7A66', // 02 — Gupta Industries · Sea Green
  '#C2551F', // 03 — Diya Enterprises · Burnt Orange
  '#12664A', // 04 — Argha Designers · Emerald Green
  '#A3121D', // 05 — Shree Duggar · Royal Crimson
  // Lower Level (Clients 06–10)
  '#5E2F94', // 06 — Osiya by Bafna's · Bright Purple
  '#A62A62', // 07 — Rajgharana · Purple-Pink
  '#D0931B', // 08 — Salasar Wedding Decor · Golden Yellow
  '#1C7F86', // 09 — Nakhrali Restaurant · Turquoise
  '#1D3F86', // 10 — 15 AD · Deep Maritime Cobalt (signature gold-boxed stencil)
];

/**
 * Weathered international ocean-freight palette for non-interactive supporting &
 * background cargo stacks — cohesive maritime realism that lets the 10 vibrant
 * client containers stand out clearly.
 */
export const BACKGROUND_CARGO_PALETTE: readonly string[] = [
  '#2E6385',
  '#3A7A6C',
  '#9E4735',
  '#4B5E72',
  '#B58732',
  '#2C747A',
  '#7D2C3A',
  '#3D6B59',
  '#56687A',
  '#A65D34',
];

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

/**
 * Dimensions of a standard 40ft-proportioned client shipping container on deck.
 * Length along X = 4.2, Height along Y = 1.62, Width along Z = 1.84.
 */
export const CLIENT_CONTAINER_DIMS = {
  length: 4.2,
  height: 1.62,
  width: 1.84,
} as const;

/** Exact X centers for the 5 cargo bays running midship-to-bow. */
export const CLIENT_BAY_XS: readonly number[] = [-4.4, 0.25, 4.9, 9.55, 14.2];

/** Deck elevation constants (steel deck top sits at Y = 0.32; container height = 1.62). */
export const LOWER_LEVEL_Y = 1.13; // Flush on steel deck (0.32 + 0.81)
export const UPPER_LEVEL_Y = 2.75; // Flush atop the Tier-1 supporting cargo layer (1.94 + 0.81)
export const UPPER_ROW_Z = -1.75; // Port elevated row (Clients 01–05 + 5 supporting containers below)
export const LOWER_ROW_Z = 1.75; // Starboard lower deck row (Clients 06–10 directly on deck)

export type ClientDeckLevel = 'upper' | 'lower';

/**
 * Finalized Two-Level Client Container Arrangement:
 * - Upper Level (Clients 01–05): Y = 2.75, Z = -1.75 — resting atop a complete supporting layer
 *   of 5 non-interactive ordinary cargo containers directly underneath at Y = 1.13, Z = -1.75.
 * - Lower Level (Clients 06–10): Y = 1.13, Z = +1.75 — seated directly on the main steel deck.
 */
export const PRIMARY_CLIENT_BAY_SLOTS: ReadonlyArray<readonly [number, number, number]> = [
  // Upper Level: Clients 01–05 (supported by 5 ordinary cargo containers underneath)
  [CLIENT_BAY_XS[0], UPPER_LEVEL_Y, UPPER_ROW_Z],
  [CLIENT_BAY_XS[1], UPPER_LEVEL_Y, UPPER_ROW_Z],
  [CLIENT_BAY_XS[2], UPPER_LEVEL_Y, UPPER_ROW_Z],
  [CLIENT_BAY_XS[3], UPPER_LEVEL_Y, UPPER_ROW_Z],
  [CLIENT_BAY_XS[4], UPPER_LEVEL_Y, UPPER_ROW_Z],
  // Lower Level: Clients 06–10 (directly on deck)
  [CLIENT_BAY_XS[0], LOWER_LEVEL_Y, LOWER_ROW_Z],
  [CLIENT_BAY_XS[1], LOWER_LEVEL_Y, LOWER_ROW_Z],
  [CLIENT_BAY_XS[2], LOWER_LEVEL_Y, LOWER_ROW_Z],
  [CLIENT_BAY_XS[3], LOWER_LEVEL_Y, LOWER_ROW_Z],
  [CLIENT_BAY_XS[4], LOWER_LEVEL_Y, LOWER_ROW_Z],
];

export function getClientDeckLevel(index: number): ClientDeckLevel {
  return index < 5 ? 'upper' : 'lower';
}

export type ShipViewMode = 'quarter' | 'birdseye';
