import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { BrandLogo, STUDIO_LOGO_PATH } from '@/components/BrandLogo';
import { useStudio } from '@/state/studioState';
import { WorkflowEcosystemScene } from './process/WorkflowEcosystemScene';
import { ProcessStagePanel } from './process/ProcessStagePanel';

/**
 * Container 04 — OUR PROCESS (Floating Architectural Workflow Islands Above Earth)
 * Full-screen (100vw × 100dvh) Royal Crimson & Antique Gold 3D outer-space experience:
 * - Static photographic Earth below showing India on the night side with realistic warm city lights
 * - Static deep-black outer-space starfield (zero satellites, zero colorful nebulae)
 * - Stationary central SALASAR Studio hub connected via 5 radial golden bridges to 5 distinct
 *   architectural floating workflow islands rotating smoothly as one coordinated ecosystem
 * - No horizontal Island 01–05 blocks and no top-right prev/next arrows in the main scene:
 *   the 5 physical 3D floating islands ARE the navigation system
 * - Clicking any 3D island pauses rotation, preserves orbital angle, and opens its full-screen panel
 */
export function ProcessHarbourContainer() {
  const { revealed, setActive, reducedMotion } = useStudio();

  const [selectedStageIndex, setSelectedStageIndex] = useState<number | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  const open = revealed === 'workflow';

  const handleCloseContainer = useCallback(() => {
    setSelectedStageIndex(null);
    setActive(null);
  }, [setActive]);

  // Reset selected island panel cleanly whenever Container 04 opens or closes
  useEffect(() => {
    if (!open) {
      setSelectedStageIndex(null);
      return;
    }
    closeBtnRef.current?.focus();
  }, [open]);

  // Layered Escape key handling: close stage panel first (preserving orbital angle), then exit Container 04
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      if (selectedStageIndex !== null) {
        setSelectedStageIndex(null);
      } else {
        handleCloseContainer();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, selectedStageIndex, handleCloseContainer]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="container-04-workflow-islands"
          className="fixed inset-0 z-[70] w-screen h-[100dvh] overflow-hidden bg-[#020308] text-[#F5EBDD] select-none"
          initial={reducedMotion ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          role="dialog"
          aria-modal="true"
          aria-label="Container 04 — SALASAR STUDIO Our Process"
        >
          {/* ==================== FULL-SCREEN 3D EARTH, SPACE & WORKFLOW ISLANDS ==================== */}
          <WorkflowEcosystemScene
            paused={selectedStageIndex !== null}
            reducedMotion={reducedMotion}
            onSelectIsland={(idx) => setSelectedStageIndex(idx)}
          />

          {/* ==================== MINIMAL TOP-LEFT IDENTITY & TOP-RIGHT CLOSE ==================== */}
          <div className="pointer-events-none absolute top-4 left-3.5 sm:top-6 sm:left-7 z-20 flex items-center gap-2.5 sm:gap-3 max-w-[calc(100%-7.5rem)]">
            <div className="w-8 h-8 sm:w-11 sm:h-11 p-0.5 bg-gradient-to-b from-[#F3CD75] via-[#D4A63D] to-[#7D5A1C] rounded-sm shadow-[0_8px_22px_rgba(0,0,0,0.65)] flex-shrink-0">
              <BrandLogo logoUrl={STUDIO_LOGO_PATH} variant="hero" className="!w-full !h-full" />
            </div>
            <div className="min-w-0">
              <p className="text-[9px] sm:text-[10px] uppercase tracking-[0.24em] sm:tracking-[0.34em] text-[#F3CD75] font-semibold truncate">
                04 / OUR PROCESS
              </p>
              <h1 className="font-display text-base sm:text-2xl text-[#F5EBDD] leading-tight truncate">
                SALASAR Workflow Ecosystem
              </h1>
            </div>
          </div>

          <div className="absolute top-4 right-4 sm:top-6 sm:right-7 z-30">
            <button
              ref={closeBtnRef}
              type="button"
              onClick={handleCloseContainer}
              aria-label="Close Our Process and return to container yard"
              className="inline-flex items-center gap-2 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-[#F3CD75] border border-[#D4A63D]/70 bg-[#4A0D16]/85 hover:bg-[#710F1B] hover:border-[#F3CD75] hover:shadow-[0_0_20px_rgba(212,166,61,0.36)] backdrop-blur-md transition-all duration-200 rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F3CD75]"
            >
              <span>CLOSE</span>
              <X size={15} />
            </button>
          </div>

          {/* ==================== FULL-SCREEN ISLAND INFORMATION PANEL ==================== */}
          <AnimatePresence>
            {selectedStageIndex !== null && (
              <ProcessStagePanel
                stageIndex={selectedStageIndex}
                reducedMotion={reducedMotion}
                onChangeStage={(nextIdx) => setSelectedStageIndex(nextIdx)}
                onClose={() => setSelectedStageIndex(null)}
              />
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
