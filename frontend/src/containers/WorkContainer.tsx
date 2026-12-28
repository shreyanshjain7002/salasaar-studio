import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Canvas } from '@react-three/fiber';
import { AnimatePresence, motion } from 'framer-motion';
import * as THREE from 'three';
import { X } from 'lucide-react';
import { BrandLogo, STUDIO_LOGO_PATH } from '@/components/BrandLogo';
import { useClients, type ClientRow } from '@/lib/data';
import { useStudio } from '@/state/studioState';
import { useIsMobileViewport } from '@/utils/mobilePerf';
import { CargoShipScene } from './work/CargoShipScene';
import { ClientShowcaseModal } from './work/ClientShowcaseModal';
import type { ContainerAnimPhase } from './work/ClientDeckContainer';

/**
 * Container 03 — OUR WORK (THE CLIENT FLEET)
 *
 * Full-screen cargo vessel client showcase with a fixed eye-distance 3/4 view:
 * - Zero 360° OrbitControls, zero zoom-in/zoom-out, zero camera pan overhead
 * - Exactly 10 primary interactive client containers connected to live `useClients()` records
 * - Clicking any container opens the Royal Crimson & Antique Gold client showcase
 */
export function WorkContainer() {
  const { revealed, setActive, reducedMotion } = useStudio();
  const { data: clients } = useClients();
  const isMobileViewport = useIsMobileViewport(768);

  const open = revealed === 'work';
  const tenClients = useMemo(() => clients.slice(0, 10), [clients]);
  const logoUrl = STUDIO_LOGO_PATH;

  // Single-container selection state machine (prevents overlapping animations or multi-select)
  const [activeClientId, setActiveClientId] = useState<string | null>(null);
  const [activePhase, setActivePhase] = useState<ContainerAnimPhase>('idle');
  const [showcaseOpen, setShowcaseOpen] = useState(false);

  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  const handleCloseContainer = useCallback(() => {
    setShowcaseOpen(false);
    setActiveClientId(null);
    setActivePhase('idle');
    setActive(null);
  }, [setActive]);

  const handleSelectClient = useCallback(
    (client: ClientRow) => {
      if (activeClientId !== null) return;
      setActiveClientId(client.id);
      setActivePhase('presenting');
      setShowcaseOpen(false);
    },
    [activeClientId],
  );

  const handleContainerDoorsOpened = useCallback((clientId: string) => {
    setActiveClientId((curr) => {
      if (curr !== clientId) return curr;
      setActivePhase('open');
      setShowcaseOpen(true);
      return curr;
    });
  }, []);

  const handleCloseShowcase = useCallback(() => {
    setShowcaseOpen(false);
    setActivePhase('returning');
  }, []);

  const handleContainerReturned = useCallback((clientId: string) => {
    setActiveClientId((curr) => {
      if (curr !== clientId) return curr;
      setActivePhase('idle');
      return null;
    });
  }, []);

  // Reset cleanly every time Container 03 opens or closes
  useEffect(() => {
    if (open) {
      setActiveClientId(null);
      setActivePhase('idle');
      setShowcaseOpen(false);
      closeBtnRef.current?.focus();
    } else {
      setShowcaseOpen(false);
      setActiveClientId(null);
      setActivePhase('idle');
    }
  }, [open]);

  // Block wheel and pinch zoom on the fixed-camera vessel stage
  useEffect(() => {
    const el = stageRef.current;
    if (!open || !el) return;

    const blockZoom = (e: Event) => e.preventDefault();
    const blockPinch = (e: TouchEvent) => {
      if (e.touches.length > 1) e.preventDefault();
    };

    el.addEventListener('wheel', blockZoom, { passive: false });
    el.addEventListener('gesturestart', blockZoom, { passive: false });
    el.addEventListener('gesturechange', blockZoom, { passive: false });
    el.addEventListener('touchmove', blockPinch, { passive: false });

    return () => {
      el.removeEventListener('wheel', blockZoom);
      el.removeEventListener('gesturestart', blockZoom);
      el.removeEventListener('gesturechange', blockZoom);
      el.removeEventListener('touchmove', blockPinch);
    };
  }, [open]);

  // Layered Escape key handling: close client showcase first, then exit Container 03
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      if (showcaseOpen) {
        handleCloseShowcase();
      } else if (activeClientId === null) {
        handleCloseContainer();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, showcaseOpen, activeClientId, handleCloseShowcase, handleCloseContainer]);

  const activeClientIndex = useMemo(
    () => tenClients.findIndex((c) => c.id === activeClientId),
    [tenClients, activeClientId],
  );
  const activeClient = activeClientIndex >= 0 ? tenClients[activeClientIndex] : null;

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="container-03-our-work"
          role="dialog"
          aria-modal="true"
          aria-label="Container 03 — Our Work — The Client Fleet"
          initial={reducedMotion ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reducedMotion ? 0.05 : 0.36, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-[70] w-screen h-[100dvh] overflow-hidden bg-[#180609] text-[#F5EBDD] select-none"
        >
          {/* ==================== FULL-BLEED FIXED EYE-DISTANCE CARGO VESSEL CANVAS ==================== */}
          <div ref={stageRef} className="absolute inset-0 touch-none">
            <Canvas
              camera={{ position: [23.0, 14.2, 25.2], fov: 40, near: 0.3, far: 420 }}
              frameloop={showcaseOpen ? 'demand' : 'always'}
              dpr={isMobileViewport ? 1 : [1, 1.5]}
              shadows={!isMobileViewport}
              gl={{
                antialias: !isMobileViewport,
                powerPreference: isMobileViewport ? 'default' : 'high-performance',
                toneMapping: THREE.ACESFilmicToneMapping,
                toneMappingExposure: 1.08,
              }}
              className="!absolute inset-0"
            >
              <CargoShipScene
                clients={tenClients}
                activeClientId={activeClientId}
                activePhase={activePhase}
                reducedMotion={reducedMotion}
                onSelectClient={handleSelectClient}
                onContainerDoorsOpened={handleContainerDoorsOpened}
                onContainerReturned={handleContainerReturned}
              />
            </Canvas>
          </div>

          {/* Subtle Top Vignette Framing Only the Navigation Header Bar */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-[#180609]/65 via-[#180609]/20 to-transparent z-10"
          />

          {/* ==================== TOP ROYAL CRIMSON & GOLD HEADER BAR ==================== */}
          <header className="relative z-20 flex items-center justify-between gap-2.5 sm:gap-3 px-3 sm:px-7 py-2.5 sm:py-3.5 border-b border-[#D4A63D]/35 bg-[#180609]/80 backdrop-blur-md">
            <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
              <div className="w-8 h-8 sm:w-11 sm:h-11 border border-[#D4A63D]/60 bg-[#5A080C] flex-shrink-0 overflow-hidden rounded-sm flex items-center justify-center">
                <BrandLogo logoUrl={logoUrl} variant="hero" className="w-full h-full object-contain" />
              </div>
              <div className="min-w-0">
                <p className="text-[9px] sm:text-[10px] uppercase tracking-[0.22em] sm:tracking-[0.3em] text-[#F3CD75] font-semibold truncate">
                  03 / OUR WORK · THE CLIENT FLEET
                </p>
                <h1 className="font-display text-base sm:text-2xl text-[#F5EBDD] leading-tight truncate">
                  SALASAR Client Cargo Vessel
                </h1>
              </div>
            </div>

            <button
              ref={closeBtnRef}
              type="button"
              onClick={handleCloseContainer}
              aria-label="Exit Container 03 and return to main portfolio"
              className="flex-shrink-0 inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 sm:py-2 text-[10px] uppercase tracking-[0.22em] font-semibold border border-[#F3CD75]/75 bg-gradient-to-b from-[#710F1B] to-[#4A0D16] text-[#F3CD75] hover:brightness-110 transition-all rounded-sm"
            >
              <span>Close</span>
              <X size={13} />
            </button>
          </header>

          {/* ==================== 25/75 ROYAL CRIMSON & GOLD CLIENT SHOWCASE ==================== */}
          <AnimatePresence>
            {showcaseOpen && activeClient && (
              <ClientShowcaseModal
                key={activeClient.id}
                client={activeClient}
                clientIndex={activeClientIndex}
                reducedMotion={reducedMotion}
                onClose={handleCloseShowcase}
              />
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
