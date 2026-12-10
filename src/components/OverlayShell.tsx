import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';

interface OverlayShellProps {
  open: boolean;
  onClose: () => void;
  title: string;
  eyebrow?: string;
  children: ReactNode;
  wide?: boolean;
  fullStage?: boolean;
}

/**
 * Full-screen Luxury Pastel modal/container reveal shell with blur,
 * keyboard focus trap, backdrop click close, and Escape key handling.
 */
export function OverlayShell({
  open,
  onClose,
  title,
  eyebrow,
  children,
  wide,
  fullStage,
}: OverlayShellProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      const dialogs = document.querySelectorAll('[role="dialog"]');
      if (dialogs.length > 0 && dialogs[dialogs.length - 1] !== dialogRef.current) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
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
  }, [open, onClose]);

  if (typeof document === 'undefined') return null;

  const maxW = fullStage ? 'max-w-7xl' : wide ? 'max-w-6xl' : 'max-w-3xl';

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          ref={dialogRef}
          className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-6 pt-16 sm:pt-20 overlay-blur"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.32 }}
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            ref={containerRef}
            className={`panel relative w-full ${maxW} max-h-[88vh] overflow-y-auto no-scrollbar rounded-sm`}
            initial={{ opacity: 0, y: 28, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.98 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="sticky top-0 z-20 flex items-start justify-between gap-4 px-5 sm:px-8 pt-5 pb-4 bg-pearl/95 backdrop-blur-md border-b border-champagne/25">
              <div>
                {eyebrow && (
                  <p className="text-[10px] sm:text-[11px] uppercase tracking-[0.3em] text-champagneDeep mb-1">
                    {eyebrow}
                  </p>
                )}
                <h2 className="font-display text-2xl sm:text-3xl text-charcoal">{title}</h2>
              </div>
              <button
                ref={closeRef}
                onClick={onClose}
                aria-label="Close and return container to depot"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-[10px] uppercase tracking-[0.2em] text-charcoal/80 hover:text-charcoal border border-champagne/40 hover:border-champagne bg-ivory/80 transition-colors"
              >
                <X size={15} />
                <span className="hidden sm:inline">Close</span>
              </button>
            </div>
            <div className="px-5 sm:px-8 py-6">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
