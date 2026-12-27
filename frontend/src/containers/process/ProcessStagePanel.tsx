import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  X,
} from 'lucide-react';
import { PROCESS_ISLANDS, type ProcessIslandSpec } from './processContent';

interface ProcessStagePanelProps {
  stageIndex: number;
  reducedMotion: boolean;
  onChangeStage: (nextIndex: number) => void;
  onClose: () => void;
}

/**
 * Framed Royal Crimson & Antique Gold visual presentation displaying the user-provided
 * stage artwork with full uncropped object-fit: contain rendering and smooth transitions.
 */
function StageVisualFrame({
  stage,
  reducedMotion,
}: {
  stage: ProcessIslandSpec;
  reducedMotion: boolean;
}) {
  const [failedPath, setFailedPath] = useState<string | null>(null);
  const hasError = failedPath === stage.imagePath;

  return (
    <div
      style={{
        background:
          'linear-gradient(160deg, rgba(74, 13, 22, 0.94) 0%, rgba(44, 8, 14, 0.96) 58%, rgba(24, 6, 9, 0.98) 100%)',
      }}
      className="relative border border-[#D4A63D]/65 rounded-sm p-3.5 sm:p-4 overflow-hidden shadow-[0_20px_50px_rgba(0,0,0,0.6),0_0_24px_rgba(212,166,61,0.14)] flex flex-col gap-3"
    >
      <div className="flex items-center justify-between gap-2 px-0.5">
        <span className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.26em] text-[#F3CD75] bg-[#180609]/90 border border-[#D4A63D]/55 rounded-sm">
          ZONE {stage.numberLabel}
        </span>
        <span className="text-[11px] uppercase tracking-[0.22em] text-[#D4A63D] truncate">
          {stage.shapeLabel}
        </span>
      </div>

      {/* Consistent Square Frame Across All Five Stages — Full Original Image via object-contain */}
      <div className="relative w-full aspect-square rounded-[3px] border border-[#D4A63D]/70 bg-[#4A0D16] p-1.5 shadow-inner overflow-hidden flex items-center justify-center">
        <div className="relative w-full h-full rounded-[2px] bg-[#2C070E] overflow-hidden flex items-center justify-center">
          <AnimatePresence mode="wait">
            {hasError ? (
              <motion.div
                key={`fallback-${stage.id}`}
                initial={reducedMotion ? { opacity: 1 } : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="flex flex-col items-center justify-center text-center px-6 py-8 text-[#F5EBDD]/80"
              >
                <span className="text-[11px] uppercase tracking-[0.28em] text-[#F3CD75] font-semibold">
                  ZONE {stage.numberLabel}
                </span>
                <span className="font-display text-xl text-[#F5EBDD] mt-1">{stage.title}</span>
              </motion.div>
            ) : (
              <motion.img
                key={stage.imagePath}
                src={stage.imagePath}
                alt={`Zone ${stage.numberLabel} — ${stage.title}`}
                loading="eager"
                decoding="async"
                onError={() => {
                  console.error(`[SALASAR] Unable to load Container 04 stage image: ${stage.imagePath}`);
                  setFailedPath(stage.imagePath);
                }}
                initial={reducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.985 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.985 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                className="w-full h-full object-contain select-none"
              />
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

/**
 * Full-screen Royal Crimson & Antique Gold Information Panel opened by directly clicking
 * any of the five 3D floating workflow islands.
 * Pauses ecosystem rotation while open; closing returns to the exact preserved 3D view.
 */
export function ProcessStagePanel({
  stageIndex,
  reducedMotion,
  onChangeStage,
  onClose,
}: ProcessStagePanelProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const total = PROCESS_ISLANDS.length;
  const safeIdx = ((stageIndex % total) + total) % total;
  const stage = PROCESS_ISLANDS[safeIdx];
  const prevIdx = (safeIdx - 1 + total) % total;
  const nextIdx = (safeIdx + 1) % total;

  useEffect(() => {
    closeRef.current?.focus();
  }, [safeIdx]);

  return (
    <motion.div
      key="process-stage-detail-panel"
      className="fixed inset-0 z-[80] w-screen h-[100dvh] flex flex-col overflow-hidden backdrop-blur-md text-[#F5EBDD]"
      style={{
        background:
          'radial-gradient(circle at 50% 10%, rgba(113, 15, 27, 0.80) 0%, rgba(58, 10, 18, 0.84) 44%, rgba(18, 4, 8, 0.90) 100%)',
      }}
      initial={reducedMotion ? { opacity: 1 } : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
      role="dialog"
      aria-modal="true"
      aria-label={`Zone ${stage.numberLabel} — ${stage.title}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#F3CD75]/80 to-transparent"
      />

      {/* Sticky Top Panel Bar */}
      <header className="relative z-20 w-full flex items-center justify-between gap-4 px-5 sm:px-8 lg:px-12 py-4 border-b border-[#D4A63D]/35 bg-[#180609]/95 backdrop-blur-md flex-shrink-0">
        <div className="min-w-0">
          <p className="text-[11px] sm:text-[11px] uppercase tracking-[0.34em] text-[#F3CD75] font-semibold">
            04 / OUR PROCESS · ZONE {stage.numberLabel} OF 0{total}
          </p>
          <h2 className="font-display text-2xl sm:text-3xl text-[#F5EBDD] leading-tight truncate mt-0.5">
            {stage.title}
          </h2>
        </div>

        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="Close zone panel and return to floating workflow zones"
          className="inline-flex items-center gap-2 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-[#F3CD75] border border-[#D4A63D]/70 bg-[#4A0D16]/90 hover:bg-[#710F1B] hover:border-[#F3CD75] hover:shadow-[0_0_18px_rgba(212,166,61,0.35)] transition-all rounded-sm flex-shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F3CD75]"
        >
          <span>CLOSE</span>
          <X size={15} />
        </button>
      </header>

      {/* Scrollable Inner Panel Body */}
      <div className="relative z-10 flex-1 overflow-y-auto overflow-x-hidden no-scrollbar px-5 sm:px-8 lg:px-12 py-7 sm:py-10">
        <div className="w-full max-w-6xl mx-auto space-y-8">
          {/* Main Two-Column Luxury Editorial Layout: Left Stage Visual Image, Right Stage Content */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-10 items-start">
            {/* Left: Stage Artwork Frame (stays steady while image smoothly transitions) */}
            <div className="lg:col-span-5">
              <StageVisualFrame stage={stage} reducedMotion={reducedMotion} />
            </div>

            {/* Right: Number, Stage Title, Main Headline, Description & Activities */}
            <motion.div
              key={stage.id}
              initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-7 space-y-6"
            >
              <div>
                <div className="inline-flex items-center gap-2.5 text-[11px] uppercase tracking-[0.36em] text-[#D4A63D] font-semibold">
                  <span>ZONE {stage.numberLabel}</span>
                  <span className="w-6 h-px bg-[#D4A63D]/70" />
                  <span>{stage.title}</span>
                </div>
                <h3
                  className="font-display text-3xl sm:text-5xl font-semibold mt-3 leading-[1.1] text-transparent bg-clip-text"
                  style={{
                    backgroundImage:
                      'linear-gradient(180deg, #FFF5D6 0%, #F3CD75 50%, #D4A63D 100%)',
                  }}
                >
                  “{stage.headline}”
                </h3>
              </div>

              <p className="text-base sm:text-lg text-[#F5EBDD]/90 leading-relaxed">
                {stage.description}
              </p>

              {/* Activities Performed */}
              <div className="pt-2">
                <p className="text-[11px] uppercase tracking-[0.32em] text-[#F3CD75] font-semibold mb-3.5">
                  Activities Performed
                </p>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {stage.activities.map((activity, idx) => (
                    <li
                      key={activity}
                      style={{
                        background:
                          'linear-gradient(180deg, rgba(74, 13, 22, 0.92) 0%, rgba(36, 6, 11, 0.96) 100%)',
                      }}
                      className="border border-[#D4A63D]/45 px-4 py-3.5 rounded-sm flex items-center gap-3 shadow-[0_10px_26px_rgba(0,0,0,0.4)]"
                    >
                      <span className="w-8 h-8 rounded-sm border border-[#F3CD75]/65 bg-[#710F1B]/85 text-[#F3CD75] flex items-center justify-center flex-shrink-0">
                        <CheckCircle2 size={15} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <span className="block text-[11px] uppercase tracking-[0.22em] text-[#D4A63D]">
                          Step 0{idx + 1}
                        </span>
                        <span className="block text-sm font-medium text-[#F5EBDD]">
                          {activity}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </motion.div>
          </div>
        </div>
      </div>

      {/* Bottom Stage-to-Stage Navigation Bar Inside Panel (Permitted by Section 9) */}
      <footer className="relative z-20 w-full px-5 sm:px-8 lg:px-12 py-4 border-t border-[#D4A63D]/30 bg-[#180609]/95 backdrop-blur-md flex flex-wrap items-center justify-between gap-3 flex-shrink-0">
        <button
          type="button"
          onClick={() => onChangeStage(prevIdx)}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#F3CD75] border border-[#D4A63D]/60 bg-[#4A0D16]/85 hover:bg-[#710F1B] hover:border-[#F3CD75] transition-colors rounded-sm"
        >
          <ArrowLeft size={14} />
          <span className="hidden sm:inline">
            Previous: {PROCESS_ISLANDS[prevIdx].numberLabel} {PROCESS_ISLANDS[prevIdx].title}
          </span>
          <span className="sm:hidden">Previous</span>
        </button>

        <button
          type="button"
          onClick={onClose}
          className="text-[11px] uppercase tracking-[0.28em] text-[#F5EBDD]/75 hover:text-[#F3CD75] transition-colors"
        >
          Return to 3D Zones
        </button>

        <button
          type="button"
          onClick={() => onChangeStage(nextIdx)}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#F3CD75] border border-[#D4A63D]/60 bg-[#4A0D16]/85 hover:bg-[#710F1B] hover:border-[#F3CD75] transition-colors rounded-sm"
        >
          <span className="hidden sm:inline">
            Next: {PROCESS_ISLANDS[nextIdx].numberLabel} {PROCESS_ISLANDS[nextIdx].title}
          </span>
          <span className="sm:hidden">Next</span>
          <ArrowRight size={14} />
        </button>
      </footer>
    </motion.div>
  );
}
