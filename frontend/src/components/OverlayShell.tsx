import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';

export type OverlayVariant = 'light' | 'crimson' | 'maritime';

interface OverlayShellProps {
  open: boolean;
  onClose: () => void;
  title: string;
  eyebrow?: string;
  children: ReactNode;
  wide?: boolean;
  fullStage?: boolean;
  variant?: OverlayVariant;
  noPadding?: boolean;
}

/**
 * Full-screen container reveal shell with keyboard focus trap, backdrop click close,
 * and Escape key handling. Default `variant="light"` preserves Containers 04–07 untouched.
 */
export function OverlayShell({
  open,
  onClose,
  title,
  eyebrow,
  children,
  wide,
  fullStage,
  variant = 'light',
  noPadding = false,
}: OverlayShellProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      const dialogs = document.querySelectorAll('[role="dialog"]');
      if (dialogs.length > 0 && dialogs[dialogs.length - 1] !== dialogRef.current) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
      }
      if (e.key === 'Tab' && containerRef.current) {
        const focusables = containerRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, video, [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, [open]);

  if (typeof document === 'undefined') return null;

  const maxW = fullStage ? 'max-w-7xl' : wide ? 'max-w-6xl' : 'max-w-3xl';

  const backdropClass =
    variant === 'crimson'
      ? 'backdrop-blur-md bg-[#180609]/82'
      : variant === 'maritime'
        ? 'backdrop-blur-md bg-[#07111E]/80'
        : 'overlay-blur';

  const panelClass =
    variant === 'crimson'
      ? 'bg-gradient-to-b from-[#710F1B] via-[#4A0D16] to-[#180609] border border-[#D4A63D]/50 shadow-[0_28px_80px_rgba(0,0,0,0.72)] text-[#F5EBDD]'
      : variant === 'maritime'
        ? 'bg-gradient-to-b from-[#0C192C] via-[#091322] to-[#060D18] border border-[#D4AF6A]/45 shadow-[0_28px_80px_rgba(0,0,0,0.75)] text-[#F8FAFC]'
        : 'panel';

  const headerClass =
    variant === 'crimson'
      ? 'bg-[#4A0D16]/95 border-b border-[#D4A63D]/40'
      : variant === 'maritime'
        ? 'bg-[#0A1628]/95 border-b border-[#D4AF6A]/30'
        : 'bg-pearl/95 border-b border-champagne/25';

  const eyebrowClass =
    variant === 'light' ? 'text-champagneDeep' : 'text-[#F3CD75]';

  const titleClass =
    variant === 'light' ? 'text-charcoal' : 'text-[#F5EBDD]';

  const closeBtnClass =
    variant === 'light'
      ? 'text-charcoal/80 hover:text-charcoal border-champagne/40 hover:border-champagne bg-ivory/80'
      : 'text-[#F5EBDD]/85 hover:text-white border-[#D4A63D]/45 hover:border-[#F3CD75] bg-white/[0.05] hover:bg-white/[0.1]';

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          ref={dialogRef}
          className={`fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-5 pt-14 sm:pt-16 ${backdropClass}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.32 }}
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onClick={(e) => {
            if (e.target === e.currentTarget) onCloseRef.current();
          }}
        >
          <motion.div
            ref={containerRef}
            className={`${panelClass} relative w-full ${maxW} max-h-[90vh] overflow-y-auto no-scrollbar rounded-sm`}
            initial={{ opacity: 0, y: 28, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.98 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          >
            <div
              className={`sticky top-0 z-20 flex items-start justify-between gap-4 px-5 sm:px-8 pt-4 pb-3.5 backdrop-blur-md ${headerClass}`}
            >
              <div>
                {eyebrow && (
                  <p className={`text-[10px] sm:text-[11px] uppercase tracking-[0.3em] mb-1 ${eyebrowClass}`}>
                    {eyebrow}
                  </p>
                )}
                <h2 className={`font-display text-2xl sm:text-3xl ${titleClass}`}>{title}</h2>
              </div>
              <button
                ref={closeRef}
                onClick={() => onCloseRef.current()}
                aria-label="Close and return container to depot"
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-[10px] uppercase tracking-[0.2em] border transition-colors ${closeBtnClass}`}
              >
                <X size={15} />
                <span className="hidden sm:inline">Close</span>
              </button>
            </div>
            <div className={noPadding ? '' : 'px-5 sm:px-8 py-6'}>{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
