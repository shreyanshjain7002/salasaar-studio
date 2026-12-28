import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, X } from 'lucide-react';
import * as THREE from 'three';
import { STUDIO_LOGO_PATH } from '@/components/BrandLogo';
import { useClients } from '@/lib/data';
import { useStudio } from '@/state/studioState';
import { ClientCorridorScene } from './corridor/ClientCorridorScene';
import {
  CORRIDOR_TOUCH_SPAN_PX,
  CORRIDOR_WHEEL_SPAN_PX,
} from './corridor/corridorConfig';

/**
 * Container 05 — THE CLIENT CORRIDOR
 *
 * Full-screen (100vw × 100dvh) five-star luxury hotel corridor inheriting Container 1's
 * Royal Crimson, Burgundy, Midnight Maroon, Antique Gold & Warm Ivory master visual identity.
 * - 10 integrated client wall displays (5 left, 5 right) bound to shared `useClients()` records
 *   with permanent local logos in `public/assets/clients/`
 * - Complete 0% -> 100% scroll-controlled traversal (mouse wheel, trackpad, touch & keyboard)
 *   reaching all 10 clients smoothly with zero looping, zero premature stops, and full reverse scrolling
 * - Clicking any 3D client display opens the existing `ClientOverlay` (`z-50`) cleanly above the corridor
 */
export function ClientsCorridorContainer() {
  const { revealed, setActive, openClient, overlay, reducedMotion } = useStudio();
  const { data: clients } = useClients();

  const open = revealed === 'journey';
  const clientModalOpen = overlay.clientId !== null;
  const logoUrl = STUDIO_LOGO_PATH;

  const [sceneReady, setSceneReady] = useState(false);
  const [hasScrolled, setHasScrolled] = useState(false);
  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1440,
    height: typeof window !== 'undefined' ? window.innerHeight : 900,
  }));

  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  /** Normalized scroll progress in [0, 1] mapping 0% (entrance) -> 100% (final client & sanctuary endpoint). */
  const scrollProgressRef = useRef<number>(0);
  const touchYRef = useRef<number | null>(null);
  const invalidateRef = useRef<(() => void) | null>(null);

  const isLowPerf =
    reducedMotion ||
    viewport.width < 640 ||
    (typeof navigator !== 'undefined' &&
      typeof navigator.hardwareConcurrency === 'number' &&
      navigator.hardwareConcurrency <= 4);

  const handleClose = useCallback(() => {
    setActive(null);
  }, [setActive]);

  const handleSceneReady = useCallback(() => {
    setSceneReady(true);
  }, []);

  const handleSelectClient = useCallback(
    (clientId: string) => {
      openClient(clientId, 'journey');
    },
    [openClient],
  );

  const advanceProgress = useCallback((deltaProgress: number) => {
    const prev = scrollProgressRef.current;
    const next = THREE.MathUtils.clamp(prev + deltaProgress, 0, 1);
    if (next !== prev) {
      scrollProgressRef.current = next;
      invalidateRef.current?.();
      if (next > 0.005) setHasScrolled(true);
    }
  }, []);

  // Track both viewport width and height so frustum-derived start/end camera bounds stay exact on resize/orientation change
  useEffect(() => {
    if (!open) return;
    const onResize = () =>
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [open]);

  // Reset corridor cleanly to 0% entrance each time Container 05 opens or closes
  useEffect(() => {
    if (!open) {
      scrollProgressRef.current = 0;
      touchYRef.current = null;
      setSceneReady(false);
      setHasScrolled(false);
      return;
    }
    scrollProgressRef.current = 0;
    closeBtnRef.current?.focus();
  }, [open]);

  // Capture-phase window listeners guarantee wheel, trackpad & touch events are never swallowed
  // before reaching 100%, while yielding completely whenever ClientOverlay is open.
  useEffect(() => {
    if (!open) return;

    const onWheel = (e: WheelEvent) => {
      if (clientModalOpen) return;
      e.preventDefault();
      // Normalize pixel / line / page scroll deltas cleanly across mice and precision trackpads
      const multiplier = e.deltaMode === 1 ? 20 : e.deltaMode === 2 ? 160 : 1;
      const primaryDelta =
        Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      const deltaPx = primaryDelta * multiplier;
      if (deltaPx === 0) return;
      advanceProgress(deltaPx / CORRIDOR_WHEEL_SPAN_PX);
    };

    const onTouchStart = (e: TouchEvent) => {
      if (clientModalOpen || e.touches.length !== 1) return;
      touchYRef.current = e.touches[0].clientY;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (clientModalOpen || touchYRef.current === null || e.touches.length !== 1) return;
      const currentY = e.touches[0].clientY;
      const diffPx = touchYRef.current - currentY;
      if (Math.abs(diffPx) > 2) {
        e.preventDefault();
        touchYRef.current = currentY;
        // Swiping upward advances smoothly from 0% -> 100%; swiping downward reverses smoothly to 0%
        advanceProgress(diffPx / CORRIDOR_TOUCH_SPAN_PX);
      }
    };

    const onTouchEnd = () => {
      touchYRef.current = null;
    };

    window.addEventListener('wheel', onWheel, { passive: false, capture: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true, capture: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false, capture: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true, capture: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true, capture: true });

    return () => {
      window.removeEventListener('wheel', onWheel, { capture: true });
      window.removeEventListener('touchstart', onTouchStart, { capture: true });
      window.removeEventListener('touchmove', onTouchMove, { capture: true });
      window.removeEventListener('touchend', onTouchEnd, { capture: true });
      window.removeEventListener('touchcancel', onTouchEnd, { capture: true });
    };
  }, [open, clientModalOpen, advanceProgress]);

  // Keyboard traversal & Escape support (yields cleanly to ClientOverlay when open)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (clientModalOpen) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        handleClose();
      } else if (e.key === 'ArrowDown' || e.key === 'PageDown') {
        e.preventDefault();
        advanceProgress(e.key === 'PageDown' ? 0.2 : 0.06);
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault();
        advanceProgress(e.key === 'PageUp' ? -0.2 : -0.06);
      } else if (e.key === 'Home') {
        e.preventDefault();
        scrollProgressRef.current = 0;
        invalidateRef.current?.();
      } else if (e.key === 'End') {
        e.preventDefault();
        scrollProgressRef.current = 1;
        invalidateRef.current?.();
        setHasScrolled(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, clientModalOpen, handleClose, advanceProgress]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="container-05-client-corridor"
          // z-[45] covers Nav & Studio Admin (z-40) full-screen while keeping ClientOverlay (z-50) above it
          className="fixed inset-0 z-[45] w-screen h-[100dvh] overflow-hidden bg-[#180609] text-[#F5EBDD] select-none touch-none"
          initial={reducedMotion ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.44, ease: [0.22, 1, 0.36, 1] }}
          role="dialog"
          aria-modal="true"
          aria-label="Container 05 — The Client Corridor"
        >
          {/* ==================== FULL-VIEWPORT 3D FIVE-STAR HOTEL CORRIDOR ==================== */}
          <div className="absolute inset-0 w-full h-full">
            <ClientCorridorScene
              clients={clients}
              scrollProgressRef={scrollProgressRef}
              invalidateRef={invalidateRef}
              viewportWidth={viewport.width}
              isLowPerf={isLowPerf}
              paused={clientModalOpen}
              reducedMotion={reducedMotion}
              logoUrl={logoUrl}
              progressBarRef={progressBarRef}
              onSelectClient={handleSelectClient}
              onReady={handleSceneReady}
            />
          </div>

          {/* Subtle Top & Bottom Atmospheric Vignettes (Non-Interactive) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-[#180609]/65 to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#180609]/55 to-transparent"
          />

          {/* Subtle Top-Left Section Marker (Matches Container 01 Chrome) */}
          <div className="pointer-events-none absolute top-5 left-5 sm:top-7 sm:left-7 z-20 flex items-center gap-2.5">
            <span className="h-px w-6 bg-[#D4A63D]" />
            <span className="text-[10px] uppercase tracking-[0.34em] text-[#F3CD75]/85">
              05 / THE CLIENT CORRIDOR
            </span>
          </div>

          {/* Upper-Right Close Control (Matches Container 01 Master Styling) */}
          <div className="absolute top-4 right-4 sm:top-6 sm:right-7 z-30">
            <button
              ref={closeBtnRef}
              type="button"
              onClick={handleClose}
              aria-label="Close The Client Corridor and return to container yard"
              className="inline-flex items-center gap-2 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-[#F3CD75] border border-[#D4A63D]/65 bg-[#4A0D16]/80 hover:bg-[#710F1B] hover:border-[#F3CD75] hover:shadow-[0_0_20px_rgba(212,166,61,0.38)] backdrop-blur-md transition-all duration-200 rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F3CD75]"
            >
              <span>CLOSE</span>
              <X size={15} />
            </button>
          </div>

          {/* Subtle, Non-Interactive Scroll Cue That Fades Once Visitor Begins Exploring */}
          <AnimatePresence>
            {!hasScrolled && sceneReady && !clientModalOpen && (
              <motion.div
                key="corridor-scroll-cue"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                transition={{ duration: 0.45 }}
                className="pointer-events-none absolute inset-x-0 bottom-6 sm:bottom-8 z-20 flex flex-col items-center gap-1.5"
              >
                <span className="text-[10px] uppercase tracking-[0.34em] text-[#F3CD75]/85 drop-shadow-[0_2px_10px_rgba(24,6,9,0.9)]">
                  Scroll to Walk the Corridor · Select Any Brand
                </span>
                <ChevronDown
                  size={15}
                  className={
                    reducedMotion
                      ? 'text-[#D4A63D]/80'
                      : 'text-[#D4A63D]/80 animate-bounce'
                  }
                />
              </motion.div>
            )}
          </AnimatePresence>

          {/* Non-Interactive 2px Antique-Gold Hairline Reflecting Exact 0% -> 100% Corridor Traversal */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-[2px] bg-[#D4A63D]/20"
          >
            <div
              ref={progressBarRef}
              className="h-full w-full origin-left bg-[#F3CD75]"
              style={{ transform: 'scaleX(0)' }}
            />
          </div>

          {/* Smooth Royal Crimson Entrance Veil Until WebGL Scene Is Ready */}
          <AnimatePresence>
            {!sceneReady && (
              <motion.div
                key="corridor-loading-veil"
                initial={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.45 }}
                className="pointer-events-none absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#180609]"
              >
                <span className="h-px w-12 bg-[#D4A63D]/70 mb-3" />
                <p className="font-display text-xl sm:text-2xl tracking-[0.22em] text-[#F3CD75]">
                  THE CLIENT CORRIDOR
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
