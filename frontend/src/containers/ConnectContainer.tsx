import { memo } from 'react';
import { PhoneCall } from 'lucide-react';
import type { ConnectBlockConfig, ConnectBlockId } from './connect/connectConfig';

export interface ConnectSceneProps {
  blocks: ConnectBlockConfig[];
  reducedMotion: boolean;
  onActivateBlock: (block: ConnectBlockConfig) => void;
}

/**
 * Staggered natural rope lengths (in viewport-height %) so the 5 hanging social apps
 * sit in a graceful balanced arc well below the top header and cleanly above the contact strip.
 */
const ROPE_LAYOUT: readonly {
  dropVh: number;
  swayDurationSec: number;
  swayDelaySec: number;
}[] = [
  { dropVh: 32, swayDurationSec: 6.4, swayDelaySec: -0.6 },
  { dropVh: 36, swayDurationSec: 7.1, swayDelaySec: -2.1 },
  { dropVh: 39, swayDurationSec: 6.8, swayDelaySec: -3.4 },
  { dropVh: 36, swayDurationSec: 7.4, swayDelaySec: -1.3 },
  { dropVh: 32, swayDurationSec: 6.6, swayDelaySec: -4.2 },
];

const APP_REFLECTION_GLOW: Record<ConnectBlockId, string> = {
  instagram: 'radial-gradient(ellipse at center, rgba(236, 72, 153, 0.42) 0%, rgba(251, 146, 60, 0.24) 45%, transparent 75%)',
  whatsapp: 'radial-gradient(ellipse at center, rgba(37, 211, 102, 0.42) 0%, rgba(18, 140, 126, 0.22) 48%, transparent 75%)',
  facebook: 'radial-gradient(ellipse at center, rgba(24, 119, 242, 0.46) 0%, rgba(56, 189, 248, 0.24) 48%, transparent 75%)',
  youtube: 'radial-gradient(ellipse at center, rgba(239, 68, 68, 0.42) 0%, rgba(255, 255, 255, 0.26) 45%, transparent 75%)',
  contact: 'radial-gradient(ellipse at center, rgba(243, 205, 117, 0.46) 0%, rgba(113, 15, 27, 0.24) 48%, transparent 75%)',
};

/**
 * Realistic twisted 3-strand natural hemp/manila marine rope descending from the top edge,
 * complete with woven diagonal fibers, metallic brass eye-shackle & whipped knot collar.
 */
function BraidedMarineRope({
  patternId,
  dropVh,
}: {
  patternId: string;
  dropVh: number;
}) {
  return (
    <div
      className="relative flex flex-col items-center w-4 sm:w-5 pointer-events-none flex-shrink-0"
      style={{ height: `${dropVh}dvh` }}
    >
      {/* Main braided rope shaft */}
      <svg
        className="w-[7px] sm:w-[10px] flex-1 drop-shadow-[2px_3px_4px_rgba(12,24,40,0.42)]"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <pattern
            id={patternId}
            width="10"
            height="14"
            patternUnits="userSpaceOnUse"
          >
            {/* Base hemp cord */}
            <rect width="10" height="14" fill="#9E7442" />
            {/* Twisted diagonal rope strands */}
            <path
              d="M-2,2 L12,9 M-2,9 L12,16 M-2,-5 L12,2"
              stroke="#E6C690"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <path
              d="M-2,4.5 L12,11.5 M-2,11.5 L12,18.5 M-2,-2.5 L12,4.5"
              stroke="#684520"
              strokeWidth="1.5"
            />
            {/* Cylindrical 3D shading across rope width */}
            <rect width="10" height="14" fill={`url(#${patternId}-shade)`} />
          </pattern>
          <linearGradient id={`${patternId}-shade`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="rgba(42,24,8,0.42)" />
            <stop offset="32%" stopColor="rgba(255,244,218,0.34)" />
            <stop offset="68%" stopColor="rgba(120,78,34,0.12)" />
            <stop offset="100%" stopColor="rgba(32,18,6,0.52)" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="100%" height="100%" fill={`url(#${patternId})`} />
      </svg>

      {/* Wrapped rope whipping knot + Antique Gold brass eyelet ring gripping top of app icon */}
      <div className="relative -mt-1 -mb-1.5 z-10 flex flex-col items-center">
        {/* Rope knot whipping bands */}
        <div
          className="w-[12px] sm:w-[15px] h-[9px] sm:h-[11px] rounded-[3px] border border-[#5A3A18]/80 shadow-sm"
          style={{
            background:
              'repeating-linear-gradient(180deg, #E2C08A 0px, #E2C08A 2px, #855A2B 2px, #855A2B 3.5px)',
          }}
        />
        {/* Metallic brass / Antique Gold shackle loop */}
        <div
          className="w-[14px] sm:w-[18px] h-[11px] sm:h-[14px] -mt-0.5 rounded-full border-[2.5px] sm:border-[3px] border-[#E7C067] shadow-[0_2px_5px_rgba(0,0,0,0.5),inset_0_1px_1px_rgba(255,248,220,0.85)]"
          style={{
            background: 'radial-gradient(circle at 35% 30%, rgba(255,248,220,0.35), transparent 70%)',
          }}
        />
      </div>
    </div>
  );
}

/**
 * Authentic, realistic official app icon surfaces matching real iOS/Android icons:
 * - Instagram: official radial rainbow gradient + sharp camera glyph
 * - WhatsApp: official emerald gradient + authentic speech bubble & handset
 * - Facebook: official cobalt gradient + flush bottom-anchored bold `f`
 * - YouTube: authentic glossy white squircle + vivid official red YouTube play emblem
 * - Contact: luxury SALASAAR Royal Burgundy & Antique Gold badge
 */
function RealisticAppIcon({ id }: { id: ConnectBlockId }) {
  const baseClass =
    'relative w-[3.35rem] h-[3.35rem] min-[400px]:w-[4.05rem] min-[400px]:h-[4.05rem] sm:w-[5.25rem] sm:h-[5.25rem] md:w-[6.25rem] md:h-[6.25rem] rounded-[23%] flex items-center justify-center overflow-hidden transition-all duration-200 group-hover:scale-[1.06] group-active:scale-95';

  if (id === 'instagram') {
    return (
      <span
        className={baseClass}
        style={{
          background:
            'radial-gradient(circle at 30% 107%, #FDF497 0%, #FDF497 6%, #FD5949 44%, #D6249F 62%, #285AEB 92%)',
          boxShadow:
            '0 18px 34px rgba(132, 22, 92, 0.44), 0 4px 10px rgba(0, 0, 0, 0.34), inset 0 1.5px 2px rgba(255, 255, 255, 0.65), inset 0 -4px 10px rgba(40, 22, 110, 0.32)',
          border: '1px solid rgba(255, 232, 200, 0.48)',
        }}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[44%] bg-gradient-to-b from-white/30 via-white/10 to-transparent"
        />
        <svg viewBox="0 0 64 64" className="w-[66%] h-[66%] text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.22)]" fill="none">
          <rect x="11" y="11" width="42" height="42" rx="12" stroke="currentColor" strokeWidth="4.6" />
          <circle cx="32" cy="32" r="10.2" stroke="currentColor" strokeWidth="4.6" />
          <circle cx="44.2" cy="19.8" r="3" fill="currentColor" />
        </svg>
      </span>
    );
  }

  if (id === 'whatsapp') {
    return (
      <span
        className={baseClass}
        style={{
          background: 'linear-gradient(160deg, #62FA80 0%, #25D366 48%, #128C7E 100%)',
          boxShadow:
            '0 18px 34px rgba(14, 122, 74, 0.46), 0 4px 10px rgba(0, 0, 0, 0.32), inset 0 1.5px 2px rgba(255, 255, 255, 0.68), inset 0 -4px 10px rgba(6, 78, 59, 0.34)',
          border: '1px solid rgba(187, 247, 208, 0.52)',
        }}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[44%] bg-gradient-to-b from-white/32 via-white/10 to-transparent"
        />
        <svg viewBox="0 0 64 64" className="w-[68%] h-[68%] text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.22)]" fill="none">
          <path
            d="M32.1 10.5C20.2 10.5 10.6 20 10.6 31.8c0 3.9 1.1 7.6 3 10.8L10.8 53.5l11.2-2.9c3 1.6 6.5 2.6 10.1 2.6 11.9 0 21.5-9.5 21.5-21.4 0-11.8-9.6-21.3-21.5-21.3Z"
            stroke="currentColor"
            strokeWidth="4.3"
            strokeLinejoin="round"
          />
          <path
            d="M25.2 22.8c-.5-1.1-1.1-1.2-1.7-1.2h-1.4c-.5 0-1.3.2-2 1-.7.7-2.6 2.5-2.6 6.2s2.7 7.2 3 7.7c.4.5 5.2 8.2 12.8 11.2 6.3 2.5 7.6 2 9 1.8 1.4-.1 4.4-1.8 5-3.5.6-1.7.6-3.2.4-3.5-.2-.3-.8-.5-1.7-1-.9-.4-5.3-2.6-6.1-2.9-.8-.3-1.4-.4-2 .5-.6.9-2.3 2.9-2.8 3.5-.5.6-1 .7-1.9.2-.9-.4-3.8-1.4-7.3-4.5-2.7-2.4-4.5-5.3-5-6.2-.5-.9 0-1.4.4-1.8.4-.4.9-1.1 1.3-1.6.4-.5.6-.9.9-1.5.3-.6.1-1.1-.1-1.6-.2-.4-1.8-4.5-2.1-5.8Z"
            fill="currentColor"
          />
        </svg>
      </span>
    );
  }

  if (id === 'facebook') {
    return (
      <span
        className={baseClass}
        style={{
          background: 'linear-gradient(170deg, #22B2FF 0%, #1877F2 48%, #0159C9 100%)',
          boxShadow:
            '0 18px 34px rgba(10, 72, 178, 0.48), 0 4px 10px rgba(0, 0, 0, 0.34), inset 0 1.5px 2px rgba(255, 255, 255, 0.65), inset 0 -4px 10px rgba(6, 40, 118, 0.38)',
          border: '1px solid rgba(191, 219, 254, 0.5)',
        }}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[44%] bg-gradient-to-b from-white/30 via-white/8 to-transparent"
        />
        <svg viewBox="0 0 64 64" className="w-full h-full text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.2)]" fill="currentColor">
          <path d="M36.8 64V38.4h8.4l1.3-9.8h-9.7v-6.3c0-2.8.8-4.8 4.9-4.8h5.2V8.8c-.9-.1-4-.4-7.7-.4-7.6 0-12.8 4.6-12.8 13.1v7.1h-8.5v9.8h8.5V64h10.4Z" />
        </svg>
      </span>
    );
  }

  if (id === 'youtube') {
    return (
      <span
        className={baseClass}
        style={{
          background: 'linear-gradient(180deg, #FFFFFF 0%, #F8FAFC 68%, #E2E8F0 100%)',
          boxShadow:
            '0 18px 34px rgba(15, 23, 42, 0.38), 0 4px 10px rgba(0, 0, 0, 0.28), inset 0 2px 3px rgba(255, 255, 255, 0.95), inset 0 -4px 8px rgba(148, 163, 184, 0.35)',
          border: '1px solid rgba(255, 255, 255, 0.9)',
        }}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[42%] bg-gradient-to-b from-white/80 to-transparent"
        />
        <svg viewBox="0 0 64 64" className="w-[78%] h-[78%] drop-shadow-[0_3px_6px_rgba(185,28,28,0.34)]">
          <defs>
            <linearGradient id="yt-red-btn" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#FF1A1A" />
              <stop offset="100%" stopColor="#CC0000" />
            </linearGradient>
          </defs>
          <path
            d="M57.8 20.5a6.6 6.6 0 0 0-4.6-4.7C49 14.7 32 14.7 32 14.7s-17 0-21.2 1.1a6.6 6.6 0 0 0-4.6 4.7C5 24.7 5 32 5 32s0 7.3 1.2 11.5a6.6 6.6 0 0 0 4.6 4.7C15 49.3 32 49.3 32 49.3s17 0 21.2-1.1a6.6 6.6 0 0 0 4.6-4.7C59 39.3 59 32 59 32s0-7.3-1.2-11.5Z"
            fill="url(#yt-red-btn)"
          />
          <polygon points="26.5,24.4 40.8,32 26.5,39.6" fill="#FFFFFF" />
        </svg>
      </span>
    );
  }

  return (
    <span
      className={baseClass}
      style={{
        background: 'linear-gradient(155deg, #8B1525 0%, #5B0F1A 52%, #2B060C 100%)',
        boxShadow:
          '0 18px 34px rgba(42, 6, 12, 0.56), 0 4px 10px rgba(0, 0, 0, 0.36), inset 0 1.5px 2px rgba(243, 205, 117, 0.72), inset 0 -4px 10px rgba(24, 6, 9, 0.65)',
        border: '1.5px solid rgba(243, 205, 117, 0.85)',
      }}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[44%] bg-gradient-to-b from-[#F3CD75]/28 via-white/8 to-transparent"
      />
      <PhoneCall
        className="w-[52%] h-[52%] text-[#F3CD75] drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]"
        strokeWidth={2.2}
      />
    </span>
  );
}

/**
 * Zero-WebGL, realistic natural coastal ocean + braided marine ropes holding the 5 official
 * social media & contact app icons for Container 07 — CONNECT WITH US.
 * - Instant load with 0 Three.js / WebGL overhead and zero falling drop delay.
 * - Natural sunlit coastal sky, realistic gradient-shaded rippling ocean swells,
 *   sun-dappled shimmer streaks, soft seafoam crests, and water reflections under each app.
 */
export const ConnectScene = memo(function ConnectScene({
  blocks,
  reducedMotion,
  onActivateBlock,
}: ConnectSceneProps) {
  return (
    <div
      className="relative w-full h-full overflow-hidden"
      style={{
        background:
          'linear-gradient(180deg, #276EB4 0%, #4E9AD9 20%, #8CC8F0 41%, #CBE8FA 51%, #E5F5FD 53.5%, #2D8FB9 54.5%, #166B98 68%, #0C4872 84%, #062A47 100%)',
      }}
    >
      {/* ==================== NATURAL DAYTIME COASTAL SKY & CUMULUS CLOUDS ==================== */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[55%] overflow-hidden"
      >
        {/* Warm natural zenith sunlight diffusion */}
        <div
          className="absolute -top-12 left-1/2 -translate-x-1/2 w-[90vw] max-w-[1100px] h-64 rounded-full opacity-55 blur-3xl"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(255, 253, 245, 0.72) 0%, rgba(210, 238, 255, 0.25) 55%, transparent 78%)',
          }}
        />

        {/* Soft layered cumulus clouds */}
        <div
          className="absolute top-[11%] left-[4%] w-56 sm:w-96 h-16 sm:h-24 rounded-full opacity-75 blur-xl"
          style={{
            background:
              'radial-gradient(closest-side, rgba(255,255,255,0.92), rgba(226,242,253,0.45) 55%, transparent 100%)',
          }}
        />
        <div
          className="absolute top-[20%] right-[5%] w-64 sm:w-[28rem] h-18 sm:h-28 rounded-full opacity-70 blur-2xl"
          style={{
            background:
              'radial-gradient(closest-side, rgba(255,255,255,0.9), rgba(216,238,252,0.42) 55%, transparent 100%)',
          }}
        />
        <div
          className="absolute top-[34%] left-[26%] w-60 sm:w-80 h-12 sm:h-16 rounded-full opacity-55 blur-xl"
          style={{
            background:
              'radial-gradient(closest-side, rgba(255,255,255,0.82), rgba(224,244,255,0.3) 60%, transparent 100%)',
          }}
        />

        {/* Misty luminous sea-sky horizon veil */}
        <div
          className="absolute inset-x-0 bottom-0 h-14 sm:h-20"
          style={{
            background:
              'linear-gradient(180deg, rgba(225, 245, 254, 0) 0%, rgba(232, 247, 255, 0.78) 85%, rgba(206, 238, 252, 0.92) 100%)',
          }}
        />
      </div>

      {/* ==================== NATURAL REALISTIC OCEAN WATER SURFACE ==================== */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[46.5%] overflow-hidden"
        style={{
          background:
            'linear-gradient(180deg, #52B1D4 0%, #2484AF 18%, #12618E 46%, #0A4168 74%, #062845 100%)',
        }}
      >
        {/* Distant sunlit horizon sheen */}
        <div
          className="absolute inset-x-0 top-0 h-12 sm:h-16"
          style={{
            background:
              'linear-gradient(180deg, rgba(224, 247, 255, 0.72) 0%, rgba(132, 214, 238, 0.36) 45%, rgba(36, 132, 175, 0) 100%)',
          }}
        />

        {/* Broad central sunlight column dancing on the ocean */}
        <div
          className={`absolute top-1 left-1/2 -translate-x-1/2 w-[78vw] max-w-[920px] h-28 sm:h-40 rounded-full blur-2xl ${
            reducedMotion ? 'opacity-45' : 'animate-ocean-shimmer'
          }`}
          style={{
            background:
              'radial-gradient(ellipse at 50% 25%, rgba(224, 249, 255, 0.62) 0%, rgba(114, 210, 235, 0.24) 55%, transparent 78%)',
          }}
        />

        {/* Fine horizontal natural water ripple highlights across distance */}
        <div
          className={`absolute inset-x-[-6%] top-2 h-24 sm:h-32 opacity-40 ${
            reducedMotion ? '' : 'animate-wave-slow'
          }`}
          style={{
            backgroundImage:
              'repeating-linear-gradient(180deg, rgba(235,250,255,0.45) 0px, rgba(235,250,255,0.45) 1.5px, transparent 1.5px, transparent 7px, rgba(168,228,246,0.28) 7px, rgba(168,228,246,0.28) 8.5px, transparent 8.5px, transparent 16px)',
            maskImage: 'linear-gradient(180deg, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.1) 100%)',
            WebkitMaskImage: 'linear-gradient(180deg, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.1) 100%)',
          }}
        />

        {/* Layer 1: Distant gentle turquoise swell with sunlit crest */}
        <svg
          viewBox="0 0 1440 160"
          preserveAspectRatio="none"
          className={`absolute -top-3 -left-[5%] w-[110%] h-20 sm:h-28 ${
            reducedMotion ? '' : 'animate-wave-slow'
          }`}
          style={{ animationDuration: '14s' }}
        >
          <defs>
            <linearGradient id="ocean-swell-1" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#65C3DF" stopOpacity="0.82" />
              <stop offset="32%" stopColor="#268AB5" stopOpacity="0.92" />
              <stop offset="100%" stopColor="#14638E" stopOpacity="0.96" />
            </linearGradient>
          </defs>
          <path
            d="M0,46 C180,26 320,66 520,44 C720,22 920,64 1140,42 C1280,28 1370,48 1440,40 L1440,160 L0,160 Z"
            fill="url(#ocean-swell-1)"
          />
          <path
            d="M0,46 C180,26 320,66 520,44 C720,22 920,64 1140,42 C1280,28 1370,48 1440,40"
            fill="none"
            stroke="rgba(232, 249, 255, 0.52)"
            strokeWidth="2"
          />
        </svg>

        {/* Layer 2: Mid-distance rolling coastal sea swell + soft seafoam line */}
        <svg
          viewBox="0 0 1440 180"
          preserveAspectRatio="none"
          className={`absolute top-5 sm:top-8 -left-[6%] w-[112%] h-28 sm:h-40 ${
            reducedMotion ? '' : 'animate-wave-reverse'
          }`}
          style={{ animationDuration: '17s' }}
        >
          <defs>
            <linearGradient id="ocean-swell-2" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#2E96BE" stopOpacity="0.86" />
              <stop offset="38%" stopColor="#136491" stopOpacity="0.94" />
              <stop offset="100%" stopColor="#0B436B" stopOpacity="0.98" />
            </linearGradient>
          </defs>
          <path
            d="M0,62 C210,94 420,28 660,60 C890,90 1120,24 1440,58 L1440,180 L0,180 Z"
            fill="url(#ocean-swell-2)"
          />
          <path
            d="M0,62 C210,94 420,28 660,60 C890,90 1120,24 1440,58"
            fill="none"
            stroke="rgba(218, 246, 255, 0.42)"
            strokeWidth="2.5"
          />
        </svg>

        {/* Layer 3: Foreground rich marine wave with luminous sea-glass crest */}
        <svg
          viewBox="0 0 1440 200"
          preserveAspectRatio="none"
          className={`absolute top-14 sm:top-20 -left-[5%] w-[110%] h-36 sm:h-52 ${
            reducedMotion ? '' : 'animate-wave-slow'
          }`}
          style={{ animationDuration: '11.5s' }}
        >
          <defs>
            <linearGradient id="ocean-swell-3" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#1B79A8" stopOpacity="0.88" />
              <stop offset="36%" stopColor="#0D4F7A" stopOpacity="0.96" />
              <stop offset="100%" stopColor="#072D4B" stopOpacity="1" />
            </linearGradient>
          </defs>
          <path
            d="M0,76 C240,36 460,114 740,68 C990,26 1210,104 1440,60 L1440,200 L0,200 Z"
            fill="url(#ocean-swell-3)"
          />
          <path
            d="M0,76 C240,36 460,114 740,68 C990,26 1210,104 1440,60"
            fill="none"
            stroke="rgba(210, 242, 255, 0.34)"
            strokeWidth="2.5"
          />
        </svg>

        {/* Layer 4: Near deep coastal swell */}
        <svg
          viewBox="0 0 1440 200"
          preserveAspectRatio="none"
          className={`absolute top-24 sm:top-32 -left-[6%] w-[112%] h-40 sm:h-56 ${
            reducedMotion ? '' : 'animate-wave-reverse'
          }`}
          style={{ animationDuration: '13s' }}
        >
          <defs>
            <linearGradient id="ocean-swell-4" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#0F5885" stopOpacity="0.84" />
              <stop offset="45%" stopColor="#08385C" stopOpacity="0.96" />
              <stop offset="100%" stopColor="#051F36" stopOpacity="1" />
            </linearGradient>
          </defs>
          <path
            d="M0,82 C260,122 540,42 840,86 C1080,120 1270,54 1440,78 L1440,200 L0,200 Z"
            fill="url(#ocean-swell-4)"
          />
        </svg>

        {/* Subtle sparkling caustic sunlight flecks across mid-water */}
        <div
          className={`absolute inset-x-6 top-8 sm:top-12 h-24 sm:h-32 opacity-45 ${
            reducedMotion ? '' : 'animate-ocean-shimmer'
          }`}
          style={{
            animationDuration: '8.5s',
            backgroundImage:
              'radial-gradient(24px 2px at 18% 28%, rgba(255,255,255,0.75), transparent), radial-gradient(32px 2px at 36% 58%, rgba(220,247,255,0.65), transparent), radial-gradient(28px 2px at 51% 22%, rgba(255,255,255,0.82), transparent), radial-gradient(36px 2px at 66% 64%, rgba(220,247,255,0.6), transparent), radial-gradient(26px 2px at 82% 34%, rgba(255,255,255,0.72), transparent)',
          }}
        />
      </div>

      {/* ==================== FIVE HANGING OFFICIAL SOCIAL APPS ON BRAIDED MARINE ROPES ==================== */}
      <div className="relative z-10 w-full h-full max-w-5xl mx-auto px-2 sm:px-6">
        <div className="grid grid-cols-5 h-full w-full items-start gap-1 sm:gap-4 md:gap-6">
          {blocks.map((block, idx) => {
            const rope = ROPE_LAYOUT[idx % ROPE_LAYOUT.length];
            const patternId = `marine-rope-${block.id}`;

            return (
              <div
                key={block.id}
                className={`relative flex flex-col items-center ${
                  reducedMotion ? '' : 'animate-rope-sway'
                }`}
                style={{
                  animationDuration: `${rope.swayDurationSec}s`,
                  animationDelay: `${rope.swayDelaySec}s`,
                }}
              >
                {/* Twisted Braided Rope Anchored to Top Edge */}
                <BraidedMarineRope patternId={patternId} dropVh={rope.dropVh} />

                {/* Interactive Realistic Official Social Media App Icon + Label */}
                <button
                  type="button"
                  onClick={() => onActivateBlock(block)}
                  aria-label={
                    block.isContact ? 'Open Project Q&A Contact Form' : `Open ${block.label}`
                  }
                  className="group relative flex flex-col items-center gap-1.5 sm:gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F3CD75] rounded-2xl p-0.5 cursor-pointer"
                >
                  <RealisticAppIcon id={block.id} />

                  {/* Crisp Royal Burgundy & Antique Gold Platform Label */}
                  <span className="px-1.5 sm:px-3 py-0.5 sm:py-1 rounded-sm border border-[#D4A63D]/75 bg-[#4A0D16]/94 text-[8px] min-[400px]:text-[9px] sm:text-[11px] font-semibold uppercase tracking-[0.12em] sm:tracking-[0.2em] text-[#F3CD75] shadow-[0_8px_18px_rgba(12,24,40,0.48)] group-hover:border-[#F3CD75] group-hover:bg-[#710F1B] transition-colors whitespace-nowrap">
                    {block.label}
                  </span>

                  {/* Soft Shimmering Reflection Cast onto the Ocean Water Directly Below */}
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none mt-1 sm:mt-2 w-10 sm:w-20 h-3 sm:h-5 rounded-full blur-md ${
                      reducedMotion ? 'opacity-45' : 'animate-ocean-shimmer'
                    }`}
                    style={{
                      background: APP_REFLECTION_GLOW[block.id],
                      animationDuration: `${6.2 + idx * 0.7}s`,
                    }}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
});
