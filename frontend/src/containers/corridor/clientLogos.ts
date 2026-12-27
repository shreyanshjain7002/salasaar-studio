import type { ClientRow } from '@/lib/data';

export interface LocalClientLogoEntry {
  /** 1-based client number matching permanent asset naming (`client-01-logo`..`client-10-logo`) */
  index: number;
  /** Stable client slug matching canonical local client records */
  slug: string;
  /** Canonical display name for reference */
  clientName: string;
  /** Primary permanent local asset path under public/assets/clients/ */
  primaryPath: string;
  /** Ordered local asset paths tried before falling back to the royal monogram crest */
  candidatePaths: readonly string[];
}

function buildNumberedAndSlugCandidates(index: number, slug: string): readonly string[] {
  const num = String(index).padStart(2, '0');
  const numberedBase = `/assets/clients/client-${num}-logo`;
  const slugBase = `/assets/clients/${slug}`;
  return [
    `${numberedBase}.jpeg`,
    `${numberedBase}.jpg`,
    `${numberedBase}.png`,
    `${numberedBase}.webp`,
    `${numberedBase}.svg`,
    `${slugBase}.jpeg`,
    `${slugBase}.jpg`,
    `${slugBase}.png`,
    `${slugBase}.webp`,
    `${slugBase}.svg`,
  ];
}

/**
 * Centralized permanent local client logo registry for Container 05 — The Client Corridor.
 *
 * Architectural separation:
 * - Client names, IDs & dynamic metadata: local `clients` store (`useClients()`)
 * - Permanent client logos: static local assets in `public/assets/clients/`
 * - Videos, reels & uploaded media: `public/media/` + IndexedDB for browser-local uploads
 *
 * Always loads permanent local corridor logos directly from project assets.
 */
export const CLIENT_LOCAL_LOGO_MAP: Record<string, LocalClientLogoEntry> = {
  'kalyan-medicare': {
    index: 1,
    slug: 'kalyan-medicare',
    clientName: 'Kalyan Medicare',
    primaryPath: '/assets/clients/client-01-logo.jpeg',
    candidatePaths: buildNumberedAndSlugCandidates(1, 'kalyan-medicare'),
  },
  'gupta-industries': {
    index: 2,
    slug: 'gupta-industries',
    clientName: 'Gupta Industries',
    primaryPath: '/assets/clients/client-02-logo.jpeg',
    candidatePaths: buildNumberedAndSlugCandidates(2, 'gupta-industries'),
  },
  'diya-enterprises': {
    index: 3,
    slug: 'diya-enterprises',
    clientName: 'Diya Enterprises',
    primaryPath: '/assets/clients/client-03-logo.jpeg',
    candidatePaths: buildNumberedAndSlugCandidates(3, 'diya-enterprises'),
  },
  'argha-designers': {
    index: 4,
    slug: 'argha-designers',
    clientName: 'Argha Designers',
    primaryPath: '/assets/clients/client-04-logo.jpeg',
    candidatePaths: buildNumberedAndSlugCandidates(4, 'argha-designers'),
  },
  'shree-duggar': {
    index: 5,
    slug: 'shree-duggar',
    clientName: 'Shree Duggar',
    primaryPath: '/assets/clients/client-05-logo.jpeg',
    candidatePaths: buildNumberedAndSlugCandidates(5, 'shree-duggar'),
  },
  'osiya-by-bafnas': {
    index: 6,
    slug: 'osiya-by-bafnas',
    clientName: "Osiya by Bafna's",
    primaryPath: '/assets/clients/client-06-logo.jpeg',
    candidatePaths: buildNumberedAndSlugCandidates(6, 'osiya-by-bafnas'),
  },
  rajgharana: {
    index: 7,
    slug: 'rajgharana',
    clientName: 'Rajgharana',
    primaryPath: '/assets/clients/client-07-logo.jpeg',
    candidatePaths: buildNumberedAndSlugCandidates(7, 'rajgharana'),
  },
  'salasar-wedding-decor': {
    index: 8,
    slug: 'salasar-wedding-decor',
    clientName: 'Salasar Wedding Decor',
    primaryPath: '/assets/clients/client-08-logo.jpeg',
    candidatePaths: buildNumberedAndSlugCandidates(8, 'salasar-wedding-decor'),
  },
  'nakhrali-restaurant': {
    index: 9,
    slug: 'nakhrali-restaurant',
    clientName: 'Nakhrali Restaurant',
    primaryPath: '/assets/clients/client-09-logo.jpeg',
    candidatePaths: buildNumberedAndSlugCandidates(9, 'nakhrali-restaurant'),
  },
  '15-ad': {
    index: 10,
    slug: '15-ad',
    clientName: '15 AD',
    primaryPath: '/assets/clients/client-10-logo.jpeg',
    candidatePaths: buildNumberedAndSlugCandidates(10, '15-ad'),
  },
};

/** Lookup by fallback ID (`cl-1`..`cl-10`), `display_order` (1..10), or legacy slug aliases */
const ALIAS_TO_SLUG: Record<string, string> = {
  'cl-1': 'kalyan-medicare',
  'cl-2': 'gupta-industries',
  'cl-3': 'diya-enterprises',
  'cl-4': 'argha-designers',
  'cl-5': 'shree-duggar',
  'cl-6': 'osiya-by-bafnas',
  'cl-7': 'rajgharana',
  'cl-8': 'salasar-wedding-decor',
  'cl-9': 'nakhrali-restaurant',
  'cl-10': '15-ad',
  'gupta-industry': 'gupta-industries',
  'argha-designer': 'argha-designers',
  'oriya-by-bafnas': 'osiya-by-bafnas',
  'raj-gharna': 'rajgharana',
  'raj-gharana': 'rajgharana',
  rajgarana: 'rajgharana',
  'nakhrali-restaurent': 'nakhrali-restaurant',
  'is-ad': '15-ad',
};

const ORDER_TO_SLUG: Record<number, string> = {
  1: 'kalyan-medicare',
  2: 'gupta-industries',
  3: 'diya-enterprises',
  4: 'argha-designers',
  5: 'shree-duggar',
  6: 'osiya-by-bafnas',
  7: 'rajgharana',
  8: 'salasar-wedding-decor',
  9: 'nakhrali-restaurant',
  10: '15-ad',
};

function normalizeKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Resolves the permanent local static logo candidate paths in `public/assets/clients/`
 * for any existing client record directly from local static project assets.
 */
export function resolveLocalClientLogoCandidates(
  client: Pick<ClientRow, 'id' | 'slug' | 'name' | 'display_order'>,
): readonly string[] {
  const slugKey = normalizeKey(client.slug || '');
  const idKey = normalizeKey(client.id || '');
  const nameKey = normalizeKey(client.name || '');

  const direct =
    CLIENT_LOCAL_LOGO_MAP[slugKey] ??
    CLIENT_LOCAL_LOGO_MAP[ALIAS_TO_SLUG[slugKey] ?? ''] ??
    CLIENT_LOCAL_LOGO_MAP[ALIAS_TO_SLUG[idKey] ?? ''] ??
    CLIENT_LOCAL_LOGO_MAP[nameKey] ??
    CLIENT_LOCAL_LOGO_MAP[ALIAS_TO_SLUG[nameKey] ?? ''] ??
    CLIENT_LOCAL_LOGO_MAP[ORDER_TO_SLUG[client.display_order] ?? ''];

  if (direct) return direct.candidatePaths;

  const fallbackOrder = client.display_order >= 1 && client.display_order <= 10 ? client.display_order : 0;
  const fallbackSlug = slugKey || nameKey;
  if (fallbackOrder > 0 && fallbackSlug) {
    return buildNumberedAndSlugCandidates(fallbackOrder, fallbackSlug);
  }
  return [];
}
