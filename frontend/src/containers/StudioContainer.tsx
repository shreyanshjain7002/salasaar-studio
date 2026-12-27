import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, BarChart3, Lightbulb, Sparkles, X } from 'lucide-react';
import { STUDIO_LOGO_PATH } from '@/components/BrandLogo';
import { useStudio } from '@/state/studioState';
import { RoyalStudioScene } from './studio/RoyalStudioScene';
import { ExploreOurStory } from './studio/ExploreOurStory';
import { STUDIO_MAIN_CONTENT } from './studio/studioContent';

const FEATURE_ITEMS = [
  { label: STUDIO_MAIN_CONTENT.features[0], icon: Sparkles },
  { label: STUDIO_MAIN_CONTENT.features[1], icon: Lightbulb },
  { label: STUDIO_MAIN_CONTENT.features[2], icon: BarChart3 },
] as const;

/**
 * Container 01 — THE STUDIO
 * Full-screen (100vw × 100dvh) 3D Royal Creative Studio experience featuring:
 * - Royal Crimson, Burgundy & Antique Gold palace interior with rotating ceiling mandala
 * - Original SALASAR STUDIO square logo plaque on a raised multi-tier platform
 * - Two glowing horizontal elliptical golden orbital rings & floating golden dust
 * - Floating filmstrip, cinema camera on tripod, hovering drone, editing laptop & studio light
 * - Main studio messaging, three feature labels, and full-screen "Explore Our Story" experience
 */
export function StudioContainer() {
  const { revealed, setActive, reducedMotion } = useStudio();

  const open = revealed === 'studio';

  const [storyOpen, setStoryOpen] = useState(false);
  const [sceneReady, setSceneReady] = useState(false);
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1440,
  );
  const pointerRef = useRef({ x: 0, y: 0 });
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  const isCompact = viewportWidth < 768;
  const isLowPerf =
    reducedMotion ||
    viewportWidth < 640 ||
    (typeof navigator !== 'undefined' &&
      typeof navigator.hardwareConcurrency === 'number' &&
      navigator.hardwareConcurrency <= 4);

  const handleClose = useCallback(() => {
    setStoryOpen(false);
    setActive(null);
  }, [setActive]);

  const handleSceneReady = useCallback(() => {
    setSceneReady(true);
  }, []);

  // Track viewport width for responsive 3D stage scaling
  useEffect(() => {
    if (!open) return;
    const onResize = () => setViewportWidth(window.innerWidth);
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [open]);

  // Reset sub-state whenever Container 01 opens or closes
  useEffect(() => {
    if (!open) {
      setStoryOpen(false);
      setSceneReady(false);
      pointerRef.current = { x: 0, y: 0 };
      return;
    }
    closeBtnRef.current?.focus();
  }, [open]);

  // Keyboard navigation: Escape closes Our Story first, then returns to 7-container yard
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      if (storyOpen) {
        setStoryOpen(false);
      } else {
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, storyOpen, handleClose]);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (reducedMotion || storyOpen) return;
    const nx = (e.clientX / window.innerWidth) * 2 - 1;
    const ny = -((e.clientY / window.innerHeight) * 2 - 1);
    pointerRef.current.x = Math.max(-1, Math.min(1, nx));
    pointerRef.current.y = Math.max(-1, Math.min(1, ny));
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (reducedMotion || storyOpen || e.touches.length === 0) return;
    const touch = e.touches[0];
    const nx = (touch.clientX / window.innerWidth) * 2 - 1;
    const ny = -((touch.clientY / window.innerHeight) * 2 - 1);
    pointerRef.current.x = Math.max(-1, Math.min(1, nx * 0.75));
    pointerRef.current.y = Math.max(-1, Math.min(1, ny * 0.65));
  };

  const resetPointer = () => {
    pointerRef.current = { x: 0, y: 0 };
  };

  if (typeof document === 'undefined') return null;

  const fadeUp = (delay: number) =>
    reducedMotion
      ? {}
      : {
          initial: { opacity: 0, y: 16 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] as const },
        };

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="container-01-royal-studio"
          className="fixed inset-0 z-[70] w-screen h-[100dvh] overflow-hidden bg-[#180609] text-[#F5EBDD] select-none"
          initial={reducedMotion ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          role="dialog"
          aria-modal="true"
          aria-label="Container 01 — SALASAR STUDIO"
          onMouseMove={handleMouseMove}
          onMouseLeave={resetPointer}
          onTouchMove={handleTouchMove}
          onTouchEnd={resetPointer}
        >
          {/* ==================== FULL-VIEWPORT 3D ROYAL PALACE SCENE ==================== */}
          <div className="absolute inset-0 w-full h-full">
            <RoyalStudioScene
              pointerRef={pointerRef}
              isCompact={isCompact}
              isLowPerf={isLowPerf}
              paused={storyOpen}
              reducedMotion={reducedMotion}
              onReady={handleSceneReady}
            />
          </div>

          {/* Subtle Bottom Vignette Gradient so Foreground Typography Reads Effortlessly */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[56%] bg-gradient-to-t from-[#180609]/95 via-[#180609]/70 to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-[#180609]/65 to-transparent"
          />

          {/* ==================== UPPER-RIGHT CLOSE CONTROL ==================== */}
          <div className="absolute top-4 right-4 sm:top-6 sm:right-7 z-30 flex items-center gap-3">
            <button
              ref={closeBtnRef}
              type="button"
              onClick={handleClose}
              aria-label="Close The Studio and return to container yard"
              className="inline-flex items-center gap-2 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-[#F3CD75] border border-[#D4A63D]/65 bg-[#4A0D16]/80 hover:bg-[#710F1B] hover:border-[#F3CD75] hover:shadow-[0_0_20px_rgba(212,166,61,0.38)] backdrop-blur-md transition-all duration-200 rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F3CD75]"
            >
              <span>CLOSE</span>
              <X size={15} />
            </button>
          </div>

          {/* Subtle Top-Left Section Marker */}
          <div className="pointer-events-none absolute top-5 left-5 sm:top-7 sm:left-7 z-20 hidden sm:flex items-center gap-2.5">
            <span className="h-px w-6 bg-[#D4A63D]" />
            <span className="text-[10px] uppercase tracking-[0.34em] text-[#F3CD75]/85">
              01 / THE STUDIO
            </span>
          </div>

          {/* ==================== MAIN SCREEN CONTENT BELOW CENTRAL LOGO STAGE ==================== */}
          <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-end items-center px-3.5 sm:px-8 pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-7 md:pb-8">
            <div className="pointer-events-auto w-full max-w-4xl text-center flex flex-col items-center">
              {/* Small Identity Label */}
              <motion.p
                {...fadeUp(0.12)}
                className="text-[9px] sm:text-xs font-semibold uppercase tracking-[0.34em] sm:tracking-[0.42em] text-[#F3CD75]"
              >
                {STUDIO_MAIN_CONTENT.identityLabel}
              </motion.p>

              {/* Main Gold Headline */}
              <motion.h1
                {...fadeUp(0.2)}
                className="font-display font-semibold mt-1 sm:mt-2 text-[1.45rem] sm:text-4xl md:text-[2.65rem] leading-[1.08] tracking-[0.03em] sm:tracking-[0.04em] text-transparent bg-clip-text drop-shadow-[0_4px_18px_rgba(24,6,9,0.9)]"
                style={{
                  backgroundImage:
                    'linear-gradient(180deg, #FFF5D6 0%, #F3CD75 45%, #D4A63D 88%)',
                }}
              >
                {STUDIO_MAIN_CONTENT.headline}
              </motion.h1>

              {/* Supporting Description */}
              <motion.p
                {...fadeUp(0.28)}
                className="mt-1.5 sm:mt-2.5 max-w-2xl text-[11px] sm:text-sm md:text-[15px] text-[#F5EBDD]/92 leading-relaxed"
              >
                {STUDIO_MAIN_CONTENT.description}
              </motion.p>

              {/* Additional Statement */}
              <motion.p
                {...fadeUp(0.34)}
                className="mt-1 sm:mt-1.5 max-w-xl text-[10px] sm:text-xs md:text-sm text-[#F3CD75]/88 leading-relaxed"
              >
                {STUDIO_MAIN_CONTENT.statement}
              </motion.p>

              {/* Three Gold-Outlined Feature Labels */}
              <motion.div
                {...fadeUp(0.4)}
                className="mt-2.5 sm:mt-4 flex flex-wrap items-center justify-center gap-1.5 sm:gap-3.5"
              >
                {FEATURE_ITEMS.map(({ label, icon: Icon }) => (
                  <div
                    key={label}
                    className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-1 sm:py-1.5 border border-[#D4A63D]/65 bg-[#4A0D16]/72 backdrop-blur-sm rounded-sm shadow-[0_6px_18px_rgba(0,0,0,0.4)]"
                  >
                    <Icon size={12} className="text-[#F3CD75] flex-shrink-0" />
                    <span className="text-[9px] sm:text-[11px] font-medium uppercase tracking-[0.16em] sm:tracking-[0.22em] text-[#F5EBDD]">
                      {label}
                    </span>
                  </div>
                ))}
              </motion.div>

              {/* Main CTA Button: EXPLORE OUR STORY -> */}
              <motion.div {...fadeUp(0.46)} className="mt-3 sm:mt-5 flex flex-col items-center">
                <button
                  type="button"
                  onClick={() => setStoryOpen(true)}
                  className="group inline-flex items-center gap-2.5 sm:gap-3 px-5 sm:px-9 py-2.5 sm:py-3.5 text-[11px] sm:text-[13px] font-semibold uppercase tracking-[0.22em] sm:tracking-[0.26em] text-[#F3CD75] border border-[#F3CD75]/85 bg-gradient-to-b from-[#710F1B] to-[#4A0D16] hover:from-[#8A1424] hover:to-[#5B0F1A] shadow-[0_0_26px_rgba(212,166,61,0.34),inset_0_1px_0_rgba(243,205,117,0.35)] hover:shadow-[0_0_38px_rgba(243,205,117,0.58),inset_0_1px_0_rgba(255,245,214,0.5)] active:scale-[0.98] transition-all duration-300 rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F3CD75]"
                >
                  <span>{STUDIO_MAIN_CONTENT.ctaLabel}</span>
                  <ArrowRight
                    size={15}
                    className="transition-transform duration-300 group-hover:translate-x-1"
                  />
                </button>
                <p className="mt-1.5 sm:mt-2 text-[10px] sm:text-xs text-[#F5EBDD]/78 tracking-[0.04em]">
                  {STUDIO_MAIN_CONTENT.ctaSubtext}
                </p>
              </motion.div>
            </div>
          </div>

          {/* ==================== ROYAL LOADING CURTAIN ==================== */}
          <AnimatePresence>
            {!sceneReady && (
              <motion.div
                key="studio-loader"
                className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-gradient-to-b from-[#4A0D16] via-[#2B070D] to-[#180609]"
                initial={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              >
                <div className="p-1 bg-gradient-to-b from-[#F3CD75] via-[#D4A63D] to-[#6B4A14] rounded-sm shadow-[0_0_40px_rgba(212,166,61,0.32)]">
                  <div className="w-24 h-24 sm:w-28 sm:h-28 bg-[#4A0D16] flex items-center justify-center">
                    <img
                      src={STUDIO_LOGO_PATH}
                      alt="SALASAR STUDIO"
                      className="w-full h-full object-contain"
                    />
                  </div>
                </div>
                <p className="mt-5 text-[11px] uppercase tracking-[0.38em] text-[#F3CD75]">
                  Entering SALASAR Studio
                </p>
                <div className="mt-3 w-40 h-[2px] bg-[#D4A63D]/25 overflow-hidden">
                  <div className="w-1/2 h-full bg-gradient-to-r from-transparent via-[#F3CD75] to-transparent animate-pulse" />
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* ==================== FULL-SCREEN EXPLORE OUR STORY EXPERIENCE ==================== */}
          <AnimatePresence>
            {storyOpen && (
              <ExploreOurStory
                reducedMotion={reducedMotion}
                onBack={() => setStoryOpen(false)}
                onCloseAll={handleClose}
              />
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
