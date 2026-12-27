import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Canvas } from '@react-three/fiber';
import { AnimatePresence, motion } from 'framer-motion';
import * as THREE from 'three';
import { Compass, Eye, RotateCcw, X } from 'lucide-react';
import { BrandLogo, STUDIO_LOGO_PATH } from '@/components/BrandLogo';
import { useClients, type ClientRow } from '@/lib/data';
import { useStudio } from '@/state/studioState';
import { useIsMobileViewport } from '@/utils/mobilePerf';
import { CargoShipScene, type ShipCameraCommand } from './work/CargoShipScene';
import { ClientShowcaseModal } from './work/ClientShowcaseModal';
import type { ContainerAnimPhase } from './work/ClientDeckContainer';
import type { ShipViewMode } from './work/workConfig';

/**
 * Container 03 — OUR WORK (THE CLIENT FLEET)
 *
 * Full-screen interactive 3D golden-hour cargo vessel showcase featuring:
 * - Realistic sculpted ocean-going container vessel with curved bow, white navigation bridge,
 *   lashing bridges, instanced cargo stacks, animated shader ocean, foam wake & sunset sky.
 * - Cinematic ship reveal (no artificial blue container crane lift).
 * - Exactly 10 primary interactive client containers connected to local `useClients()` records.
 * - Smooth selection sequence: container glides forward, rotates toward viewer, opens hinged
 *   double cargo doors revealing a lit interior, and opens the 25/75 Royal Crimson & Antique Gold
 *   client showcase over the blurred vessel; closing latches doors & returns the container to bay.
 */
export function WorkContainer() {
  const { revealed, setActive, reducedMotion } = useStudio();
  const { data: clients } = useClients();
  const isMobileViewport = useIsMobileViewport(768);

  const open = revealed === 'work';
  const tenClients = useMemo(() => clients.slice(0, 10), [clients]);
  const logoUrl = STUDIO_LOGO_PATH;

  const [viewMode, setViewMode] = useState<ShipViewMode>('quarter');
  const [cameraCommand, setCameraCommand] = useState<ShipCameraCommand>({
    mode: 'quarter',
    nonce: 0,
  });
  const [replayNonce, setReplayNonce] = useState(0);

  // Single-container selection state machine (prevents overlapping animations or multi-select)
  const [activeClientId, setActiveClientId] = useState<string | null>(null);
  const [activePhase, setActivePhase] = useState<ContainerAnimPhase>('idle');
  const [showcaseOpen, setShowcaseOpen] = useState(false);

  const closeBtnRef = useRef<HTMLButtonElement>(null);

  const handleCloseContainer = useCallback(() => {
    setShowcaseOpen(false);
    setActiveClientId(null);
    setActivePhase('idle');
    setActive(null);
  }, [setActive]);

  const handleIntroFinished = useCallback(() => {
    // Intro completion hands control cleanly to 360° OrbitControls inside CargoShipScene
  }, []);

  const handleSelectClient = useCallback(
    (client: ClientRow) => {
      // Lock selection while another container is presenting, open, or returning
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

  const handleSelectCameraPreset = useCallback(
    (mode: ShipViewMode) => {
      if (activeClientId !== null) return;
      setViewMode(mode);
      setCameraCommand((prev) => ({ mode, nonce: prev.nonce + 1 }));
    },
    [activeClientId],
  );

  const handleResetCamera = useCallback(() => {
    if (activeClientId !== null) return;
    setViewMode('quarter');
    setCameraCommand((prev) => ({ mode: 'reset', nonce: prev.nonce + 1 }));
  }, [activeClientId]);

  // Reset cleanly every time Container 03 opens or closes
  useEffect(() => {
    if (open) {
      setActiveClientId(null);
      setActivePhase('idle');
      setShowcaseOpen(false);
      setViewMode('quarter');
      setReplayNonce((n) => n + 1);
      closeBtnRef.current?.focus();
    } else {
      setShowcaseOpen(false);
      setActiveClientId(null);
      setActivePhase('idle');
    }
  }, [open, reducedMotion]);

  // Escape hierarchy: showcase handles its own Escape first; mid-animation cancels cleanly; idle exits Container 03
  useEffect(() => {
    if (!open || showcaseOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      if (activeClientId && activePhase === 'presenting') {
        setActivePhase('returning');
      } else if (!activeClientId) {
        handleCloseContainer();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, showcaseOpen, activeClientId, activePhase, handleCloseContainer]);

  const activeClientIndex = useMemo(
    () => tenClients.findIndex((c) => c.id === activeClientId),
    [tenClients, activeClientId],
  );
  const activeClient = activeClientIndex >= 0 ? tenClients[activeClientIndex] : null;
  const selectionLocked = activeClientId !== null;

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
          {/* ==================== FULL-BLEED 3D CARGO VESSEL CANVAS ==================== */}
          <div className="absolute inset-0">
            <Canvas
              camera={{ position: [38, 7.5, 29], fov: 40, near: 0.3, far: 420 }}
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
                cameraCommand={cameraCommand}
                replayNonce={replayNonce}
                reducedMotion={reducedMotion}
                onIntroFinished={handleIntroFinished}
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
          <header className="relative z-20 flex flex-wrap items-center justify-between gap-2 sm:gap-3 px-3 sm:px-7 py-2.5 sm:py-3.5 border-b border-[#D4A63D]/35 bg-[#180609]/80 backdrop-blur-md">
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

            <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar max-w-full">
              <button
                type="button"
                disabled={selectionLocked}
                onClick={() => handleSelectCameraPreset('quarter')}
                aria-pressed={viewMode === 'quarter'}
                className={`flex-shrink-0 inline-flex items-center gap-1.5 px-2 sm:px-3 py-1.5 sm:py-2 text-[9px] sm:text-[10px] uppercase tracking-[0.14em] sm:tracking-[0.18em] border transition-colors rounded-sm disabled:opacity-45 ${
                  viewMode === 'quarter'
                    ? 'border-[#F3CD75] bg-[#710F1B]/95 text-[#F3CD75] font-semibold'
                    : 'border-[#D4A63D]/45 bg-[#180609]/85 text-[#F5EBDD] hover:bg-[#4A0D16] hover:border-[#F3CD75]'
                }`}
              >
                <Compass size={12} className="text-[#F3CD75]" />
                <span className="hidden sm:inline">3/4 Vessel View</span>
                <span className="sm:hidden">3/4 View</span>
              </button>

              <button
                type="button"
                disabled={selectionLocked}
                onClick={() => handleSelectCameraPreset('birdseye')}
                aria-pressed={viewMode === 'birdseye'}
                className={`flex-shrink-0 inline-flex items-center gap-1.5 px-2 sm:px-3 py-1.5 sm:py-2 text-[9px] sm:text-[10px] uppercase tracking-[0.14em] sm:tracking-[0.18em] border transition-colors rounded-sm disabled:opacity-45 ${
                  viewMode === 'birdseye'
                    ? 'border-[#F3CD75] bg-[#710F1B]/95 text-[#F3CD75] font-semibold'
                    : 'border-[#D4A63D]/45 bg-[#180609]/85 text-[#F5EBDD] hover:bg-[#4A0D16] hover:border-[#F3CD75]'
                }`}
              >
                <Eye size={12} className="text-[#F3CD75]" />
                <span className="hidden sm:inline">Deck Overview</span>
                <span className="sm:hidden">Deck</span>
              </button>

              <button
                type="button"
                disabled={selectionLocked}
                onClick={handleResetCamera}
                className="flex-shrink-0 inline-flex items-center gap-1.5 px-2 sm:px-3 py-1.5 sm:py-2 text-[9px] sm:text-[10px] uppercase tracking-[0.14em] sm:tracking-[0.18em] border border-[#D4A63D]/45 bg-[#180609]/85 text-[#F3CD75] hover:bg-[#4A0D16] hover:border-[#F3CD75] disabled:opacity-45 transition-colors rounded-sm"
              >
                <RotateCcw size={12} />
                <span className="hidden sm:inline">Reset Camera</span>
                <span className="sm:hidden">Reset</span>
              </button>

              <button
                ref={closeBtnRef}
                type="button"
                onClick={handleCloseContainer}
                aria-label="Exit Container 03 and return to main portfolio"
                className="flex-shrink-0 inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-[9px] sm:text-[10px] uppercase tracking-[0.18em] sm:tracking-[0.22em] font-semibold border border-[#F3CD75]/75 bg-gradient-to-b from-[#710F1B] to-[#4A0D16] text-[#F3CD75] hover:brightness-110 transition-all rounded-sm"
              >
                <span>Close</span>
                <X size={13} />
              </button>
            </div>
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
