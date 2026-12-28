import { memo } from 'react';
import { PhoneCall } from 'lucide-react';
import type { ConnectBlockConfig, ConnectBlockId } from './connect/connectConfig';

export interface ConnectSceneProps {
  blocks: ConnectBlockConfig[];
  reducedMotion: boolean;
  onActivateBlock: (block: ConnectBlockConfig) => void;
}

const APP_TILE_STYLE: Record<
  ConnectBlockId,
  {
    bg: string;
    ring: string;
    shadow: string;
    sublabel: string;
  }
> = {
  instagram: {
    bg: 'linear-gradient(135deg, #F5C84B 0%, #E6344B 36%, #CF1D92 68%, #3952E8 100%)',
    ring: 'rgba(255, 224, 150, 0.55)',
    shadow: '0 16px 34px rgba(170, 26, 110, 0.38)',
    sublabel: 'Follow Studio',
  },
  whatsapp: {
    bg: 'linear-gradient(145deg, #5EF295 0%, #25D366 48%, #0E8A5C 100%)',
    ring: 'rgba(148, 252, 185, 0.55)',
    shadow: '0 16px 34px rgba(14, 138, 92, 0.38)',
    sublabel: 'Chat Direct',
  },
  facebook: {
    bg: 'linear-gradient(145deg, #4EA8FF 0%, #1877F2 48%, #0C4DB8 100%)',
    ring: 'rgba(155, 208, 255, 0.55)',
    shadow: '0 16px 34px rgba(12, 77, 184, 0.38)',
    sublabel: 'Studio Page',
  },
  youtube: {
    bg: 'linear-gradient(145deg, #FF4B4B 0%, #EE0808 50%, #A80008 100%)',
    ring: 'rgba(255, 168, 168, 0.55)',
    shadow: '0 16px 34px rgba(168, 0, 8, 0.42)',
    sublabel: 'Watch Films',
  },
  contact: {
    bg: 'linear-gradient(145deg, #F3CD75 0%, #D4A63D 45%, #710F1B 100%)',
    ring: 'rgba(243, 205, 117, 0.72)',
    shadow: '0 16px 34px rgba(74, 13, 22, 0.48)',
    sublabel: 'Project Q&A',
  },
};

function BrandAppGlyph({ id }: { id: ConnectBlockId }) {
  if (id === 'instagram') {
    return (
      <svg viewBox="0 0 48 48" className="w-10 h-10 sm:w-12 sm:h-12 text-white drop-shadow-sm" fill="none">
        <rect x="8" y="8" width="32" height="32" rx="9" stroke="currentColor" strokeWidth="3.6" />
        <circle cx="24" cy="24" r="7.5" stroke="currentColor" strokeWidth="3.6" />
        <circle cx="33.5" cy="14.5" r="2.2" fill="currentColor" />
      </svg>
    );
  }
  if (id === 'whatsapp') {
    return (
      <svg viewBox="0 0 48 48" className="w-10 h-10 sm:w-12 sm:h-12 text-white drop-shadow-sm" fill="none">
        <path
          d="M24 8C15.2 8 8 15 8 23.6c0 2.9.8 5.7 2.3 8.1L8.5 39.5l8.1-1.9c2.2 1.2 4.8 1.9 7.4 1.9 8.8 0 16-7 16-15.9C40 15 32.8 8 24 8Z"
          stroke="currentColor"
          strokeWidth="3.2"
          strokeLinejoin="round"
        />
        <path
          d="M18.6 17.6c-.4-.9-.9-.9-1.3-.9h-1.1c-.4 0-1 .1-1.5.7-.5.6-2 2-2 4.8s2 5.6 2.3 6c.3.4 3.9 6.2 9.6 8.4 4.7 1.8 5.7 1.5 6.7 1.4 1-.1 3.3-1.4 3.8-2.7.5-1.3.5-2.4.3-2.7-.2-.3-.6-.4-1.3-.8-.7-.3-4-2-4.6-2.2-.6-.2-1.1-.3-1.5.3-.4.6-1.7 2.2-2.1 2.6-.4.4-.8.5-1.5.2-.7-.3-2.9-1.1-5.5-3.4-2-1.8-3.4-4-3.8-4.7-.4-.7 0-1 .3-1.4.3-.3.7-.8 1-1.2.3-.4.5-.7.7-1.1.2-.5.1-.9-.1-1.2-.2-.3-1.4-3.5-2-4.7Z"
          fill="currentColor"
        />
      </svg>
    );
  }
  if (id === 'facebook') {
    return (
      <svg viewBox="0 0 48 48" className="w-10 h-10 sm:w-12 sm:h-12 text-white drop-shadow-sm" fill="currentColor">
        <path d="M27.6 40V25.8h4.8l.7-5.6h-5.5v-3.5c0-1.6.5-2.7 2.8-2.7h3V9c-.5-.1-2.3-.2-4.4-.2-4.3 0-7.3 2.6-7.3 7.5v3.9h-4.9v5.6h4.9V40h5.9Z" />
      </svg>
    );
  }
  if (id === 'youtube') {
    return (
      <svg viewBox="0 0 48 48" className="w-10 h-10 sm:w-12 sm:h-12 text-white drop-shadow-sm" fill="currentColor">
        <path d="M40.8 15.8a4.6 4.6 0 0 0-3.2-3.3C34.8 11.7 24 11.7 24 11.7s-10.8 0-13.6.8a4.6 4.6 0 0 0-3.2 3.3C6.5 18.6 6.5 24 6.5 24s0 5.4.7 8.2a4.6 4.6 0 0 0 3.2 3.3c2.8.8 13.6.8 13.6.8s10.8 0 13.6-.8a4.6 4.6 0 0 0 3.2-3.3c.7-2.8.7-8.2.7-8.2s0-5.4-.7-8.2ZM20.5 29.4V18.6l9.3 5.4-9.3 5.4Z" />
      </svg>
    );
  }
  return <PhoneCall className="w-9 h-9 sm:w-11 sm:h-11 text-[#FFF6DC] drop-shadow-sm" strokeWidth={2.1} />;
}

/**
 * Zero-WebGL, instant-rendering daytime waving blue ocean backdrop + 5 static social app blocks
 * for Container 07 — CONNECT WITH US.
 * - Eliminates Three.js Canvas, extruded 3D cubes, falling animations, shaders, and lights.
 * - Opens immediately with gently waving coastal water and 5 crisp interactive app tiles.
 */
export const ConnectScene = memo(function ConnectScene({
  blocks,
  reducedMotion,
  onActivateBlock,
}: ConnectSceneProps) {
  return (
    <div
      className="relative w-full h-full overflow-hidden flex items-center justify-center"
      style={{
        background:
          'linear-gradient(180deg, #2B7BC4 0%, #58A8E4 24%, #9BD3F6 48%, #CBE8FA 57%, #1A7CB0 58%, #0E5D90 78%, #093E67 100%)',
      }}
    >
      {/* Soft Daytime Clouds (Pure CSS — Zero Canvas/WebGL Overhead) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[56%] overflow-hidden"
      >
        <div
          className="absolute top-[10%] left-[6%] w-56 sm:w-80 h-16 sm:h-24 rounded-full opacity-55 blur-xl"
          style={{ background: 'radial-gradient(closest-side, #FFFFFF, rgba(255,255,255,0))' }}
        />
        <div
          className="absolute top-[18%] right-[8%] w-64 sm:w-96 h-16 sm:h-24 rounded-full opacity-50 blur-xl"
          style={{ background: 'radial-gradient(closest-side, #FFFFFF, rgba(255,255,255,0))' }}
        />
        <div
          className="absolute top-[30%] left-[38%] w-52 sm:w-72 h-14 sm:h-20 rounded-full opacity-40 blur-xl"
          style={{ background: 'radial-gradient(closest-side, #F4FAFF, rgba(244,250,255,0))' }}
        />
      </div>

      {/* Gently Waving Coastal Blue Ocean Water Layers (Lightweight GPU-Composited SVG/CSS Waves) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[46%] overflow-hidden"
      >
        {/* Horizon shimmer line */}
        <div className="absolute inset-x-0 top-0 h-px bg-white/55" />

        {/* Back gentle wave */}
        <svg
          viewBox="0 0 1440 180"
          preserveAspectRatio="none"
          className={`absolute -top-6 -left-[4%] w-[108%] h-24 sm:h-32 opacity-75 ${
            reducedMotion ? '' : 'animate-wave-slow'
          }`}
        >
          <path
            d="M0,74 C220,24 440,124 720,76 C1000,28 1220,118 1440,68 L1440,180 L0,180 Z"
            fill="#1D84B8"
          />
        </svg>

        {/* Mid ocean swell */}
        <svg
          viewBox="0 0 1440 180"
          preserveAspectRatio="none"
          className={`absolute top-6 -left-[6%] w-[112%] h-28 sm:h-40 opacity-85 ${
            reducedMotion ? '' : 'animate-wave-slow'
          }`}
          style={{ animationDuration: '13s', animationDirection: 'reverse' }}
        >
          <path
            d="M0,62 C260,116 520,18 800,72 C1060,122 1260,34 1440,76 L1440,180 L0,180 Z"
            fill="#11679C"
          />
        </svg>

        {/* Foreground deep coastal wave */}
        <svg
          viewBox="0 0 1440 180"
          preserveAspectRatio="none"
          className={`absolute top-16 sm:top-24 -left-[4%] w-[108%] h-32 sm:h-48 opacity-90 ${
            reducedMotion ? '' : 'animate-wave-slow'
          }`}
          style={{ animationDuration: '9s' }}
        >
          <path
            d="M0,84 C240,36 480,128 740,76 C990,26 1230,114 1440,64 L1440,180 L0,180 Z"
            fill="#0A4B78"
          />
        </svg>

        {/* Subtle sunlit water sheen */}
        <div
          className="absolute inset-0 opacity-35"
          style={{
            background:
              'radial-gradient(ellipse 65% 45% at 50% 18%, rgba(190, 236, 255, 0.55) 0%, transparent 72%)',
          }}
        />
      </div>

      {/* ==================== FIVE STATIC DIRECT SOCIAL APP BLOCKS (ZERO FALLING ANIMATION) ==================== */}
      <div className="relative z-10 w-full max-w-4xl mx-auto px-4 sm:px-6 -mt-4 sm:-mt-2">
        <div className="flex flex-wrap items-center justify-center gap-3.5 sm:gap-6 md:gap-7">
          {blocks.map((block) => {
            const theme = APP_TILE_STYLE[block.id];
            return (
              <button
                key={block.id}
                type="button"
                onClick={() => onActivateBlock(block)}
                aria-label={block.isContact ? 'Open Project Q&A Contact Form' : `Open ${block.label}`}
                className="group flex flex-col items-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F3CD75] rounded-xl p-1 transition-transform duration-200 hover:-translate-y-1.5 active:scale-95"
              >
                {/* Glossy Tactile App Icon Block (Static on Load) */}
                <span
                  className="relative w-[4.4rem] h-[4.4rem] sm:w-24 sm:h-24 md:w-[6.5rem] md:h-[6.5rem] rounded-[22px] sm:rounded-[26px] flex items-center justify-center border transition-shadow duration-200"
                  style={{
                    background: theme.bg,
                    borderColor: theme.ring,
                    boxShadow: `${theme.shadow}, inset 0 2px 3px rgba(255, 255, 255, 0.45), inset 0 -4px 10px rgba(0, 0, 0, 0.25)`,
                  }}
                >
                  {/* Soft top glass highlight */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-2 top-1.5 h-[36%] rounded-t-[18px] bg-gradient-to-b from-white/35 to-transparent"
                  />
                  <BrandAppGlyph id={block.id} />
                </span>

                {/* Crisp Royal Burgundy & Gold Label Pill */}
                <span className="px-3 py-1 rounded-sm border border-[#D4A63D]/70 bg-[#4A0D16]/92 text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.2em] text-[#F3CD75] shadow-[0_8px_18px_rgba(24,6,9,0.45)] group-hover:border-[#F3CD75] group-hover:bg-[#710F1B] transition-colors">
                  {block.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
});
