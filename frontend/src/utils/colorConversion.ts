export const DEFAULT_HEADING_HEX = '#F5E6C3';

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface HslColor {
  h: number;
  s: number;
  l: number;
}

export interface ColorPreset {
  name: string;
  hex: string;
}

export const PORTFOLIO_HEADING_PRESETS: readonly ColorPreset[] = [
  { name: 'Original Champagne Gold', hex: '#F5E6C3' },
  { name: 'Royal Crimson', hex: '#710F1B' },
  { name: 'Antique Gold', hex: '#D4A63D' },
  { name: 'Obsidian Ink', hex: '#180609' },
  { name: 'Pure White', hex: '#FFFFFF' },
  { name: 'Deep Charcoal', hex: '#1F2937' },
  { name: 'Harbor Navy', hex: '#16324F' },
  { name: 'Emerald Studio', hex: '#0F5132' },
];

const HEX_6_RE = /^#[0-9A-Fa-f]{6}$/;

export function isValidHex6(raw: string): boolean {
  return HEX_6_RE.test(raw.trim());
}

export function normalizeHex6(raw: string): string | null {
  const cleaned = raw.trim().startsWith('#') ? raw.trim() : `#${raw.trim()}`;
  return HEX_6_RE.test(cleaned) ? cleaned.toUpperCase() : null;
}

export function hexToRgb(hex: string): RgbColor {
  const safe = normalizeHex6(hex) ?? DEFAULT_HEADING_HEX;
  return {
    r: Number.parseInt(safe.slice(1, 3), 16),
    g: Number.parseInt(safe.slice(3, 5), 16),
    b: Number.parseInt(safe.slice(5, 7), 16),
  };
}

export function rgbToHex({ r, g, b }: RgbColor): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  const toHex = (n: number) => clamp(n).toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function rgbToHsl({ r, g, b }: RgbColor): HslColor {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  const l = (max + min) / 2;

  let h = 0;
  let s = 0;
  if (d !== 0) {
    s = d / (1 - Math.abs(2 * l - 1));
    switch (max) {
      case rn:
        h = ((gn - bn) / d) % 6;
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h *= 60;
    if (h < 0) h += 360;
  }

  return {
    h: Math.round(h),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

export function hslToRgb({ h, s, l }: HslColor): RgbColor {
  const hn = ((h % 360) + 360) % 360;
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const ln = Math.max(0, Math.min(100, l)) / 100;

  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = ln - c / 2;

  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (hn < 60) [r1, g1, b1] = [c, x, 0];
  else if (hn < 120) [r1, g1, b1] = [x, c, 0];
  else if (hn < 180) [r1, g1, b1] = [0, c, x];
  else if (hn < 240) [r1, g1, b1] = [0, x, c];
  else if (hn < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];

  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
  };
}

const RECENT_COLORS_KEY = 'salasar_recent_heading_colors_v1';

export function readRecentHeadingColors(): string[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(RECENT_COLORS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((c): c is string => typeof c === 'string' && isValidHex6(c)).slice(0, 8);
  } catch {
    return [];
  }
}

export function recordRecentHeadingColor(hex: string): string[] {
  const normalized = normalizeHex6(hex);
  if (!normalized) return readRecentHeadingColors();
  const next = [normalized, ...readRecentHeadingColors().filter((c) => c !== normalized)].slice(0, 8);
  try {
    window.localStorage.setItem(RECENT_COLORS_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota errors for UI-only recent colour strip
  }
  return next;
}
