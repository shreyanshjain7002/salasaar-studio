import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Mail, MessageSquare, Phone, X } from 'lucide-react';
import { useContactDetails, useSocialLinks } from '@/lib/data';
import { ConnectList } from '@/containers/connect/ConnectList';
import { useIsPhone } from '@/hooks/useIsPhone';
import { useStudio } from '@/state/studioState';
import { ConnectScene } from '@/containers/ConnectContainer';
import {
  CONNECT_TYPOGRAPHY,
  resolveConnectBlocks,
  resolveConnectContact,
  type ConnectBlockConfig,
} from '@/containers/connect/connectConfig';
import { ClientInquiryModal } from '@/containers/connect/ClientInquiryModal';

/**
 * Container 07 — CONNECT WITH US
 * Fullscreen (100vw × 100dvh) Clear Daytime Blue Ocean 3D background paired with the official
 * SALASAR Studio Royal Burgundy (#4A0D16 / #710F1B / #180609) & Antique Gold (#D4A63D / #F3CD75)
 * UI theme, the restored original five 3D social app blocks, and the email-only Q&A modal.
 */
export function ConnectModal() {
  const { revealed, setActive, reducedMotion } = useStudio();
  const { data: socialLinks } = useSocialLinks();
  const rawContact = useContactDetails();

  const [dropped, setDropped] = useState(false);
  const [inquiryModalOpen, setInquiryModalOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const toastTimerRef = useRef<number | null>(null);

  const open = revealed === 'connect';
  const isPhone = useIsPhone();

  const contact = useMemo(() => resolveConnectContact(rawContact), [rawContact]);
  const blocks = useMemo(
    () => resolveConnectBlocks(socialLinks, contact),
    [socialLinks, contact],
  );

  const handleClose = useCallback(() => {
    setInquiryModalOpen(false);
    setStatusMessage(null);
    setActive(null);
  }, [setActive]);

  const showPendingNotice = useCallback((message: string) => {
    setStatusMessage(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setStatusMessage(null);
    }, 3600);
  }, []);

  const handleActivateBlock = useCallback(
    (block: ConnectBlockConfig) => {
      if (block.isContact) {
        setInquiryModalOpen(true);
        return;
      }
      if (block.url) {
        window.open(block.url, '_blank', 'noopener,noreferrer');
      } else {
        showPendingNotice(`${block.label} link isn't available right now.`);
      }
    },
    [showPendingNotice],
  );

  // Trigger block drop shortly after Container 07 opens; reset cleanly on close
  useEffect(() => {
    if (!open) {
      setDropped(false);
      setInquiryModalOpen(false);
      setStatusMessage(null);
      return;
    }
    closeBtnRef.current?.focus();
    setDropped(false);
    const t = window.setTimeout(() => setDropped(true), 220);
    return () => window.clearTimeout(t);
  }, [open]);

  // Clear pending toast timer on unmount
  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Escape closes the Client Inquiry Modal first, then closes Container 07 back to the portfolio yard
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      if (inquiryModalOpen) {
        setInquiryModalOpen(false);
      } else {
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, inquiryModalOpen, handleClose]);

  if (typeof document === 'undefined') return null;

  const phoneClean = contact.phone.replace(/\s+/g, '');

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="container-07-daytime-ocean"
          className="fixed inset-0 z-[70] w-screen h-[100dvh] overflow-hidden bg-[#180609] text-[#F5EBDD] select-none"
          initial={reducedMotion ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          role="dialog"
          aria-modal="true"
          aria-label="Container 07 — SALASAR STUDIO Connect With Us"
        >
          {/* ==================== FULLSCREEN 3D CLEAR DAYTIME BLUE OCEAN CANVAS ==================== */}
          <div className="absolute inset-0 w-full h-full">
            {isPhone ? (
              <ConnectList blocks={blocks} onActivate={handleActivateBlock} />
            ) : (
            <ConnectScene
              blocks={blocks}
              dropped={dropped}
              paused={inquiryModalOpen}
              reducedMotion={reducedMotion}
              onActivateBlock={handleActivateBlock}
            />
            )}
          </div>

          {/* Subtle Neutral Atmospheric Readability Edge (Preserves Daytime Sky & Ocean Without Cyan/Navy UI Overlays) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-[#180609]/26 via-[#180609]/8 to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[30%] bg-gradient-to-t from-[#180609]/48 via-[#180609]/18 to-transparent"
          />

          {/* ==================== UPPER-RIGHT CLOSE CONTROL (ROYAL BURGUNDY & ANTIQUE GOLD) ==================== */}
          <div className="absolute top-4 right-4 sm:top-6 sm:right-7 z-30">
            <button
              ref={closeBtnRef}
              type="button"
              onClick={handleClose}
              aria-label="Close Connect With Us and return to container yard"
              className="inline-flex items-center gap-2 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-[#F3CD75] border border-[#D4A63D]/75 bg-[#4A0D16]/90 hover:bg-[#710F1B] hover:border-[#F3CD75] hover:shadow-[0_0_20px_rgba(212,166,61,0.36)] backdrop-blur-md transition-all rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F3CD75]"
            >
              <span>CLOSE</span>
              <X size={15} />
            </button>
          </div>

          {/* ==================== STATIC TOP TYPOGRAPHY (ANTIQUE GOLD + ROYAL BURGUNDY) ==================== */}
          <header className="pointer-events-none absolute inset-x-0 top-20 sm:top-9 z-20 px-4 text-center">
            <p className="text-sm sm:text-base md:text-lg font-bold uppercase tracking-[0.46em] text-[#F3CD75] drop-shadow-[0_2px_8px_rgba(24,6,9,0.78)]">
              {CONNECT_TYPOGRAPHY.brand}
            </p>
            <h1 className={`font-display font-bold text-3xl sm:text-6xl md:text-[4.25rem] tracking-[0.08em] sm:tracking-[0.16em] mt-2 leading-none ${isPhone ? 'text-[#F5EBDD]' : 'text-[#4A0D16] drop-shadow-[0_2px_12px_rgba(245,235,221,0.85)]'}`}>
              {CONNECT_TYPOGRAPHY.heading}
            </h1>
            <div className="mx-auto mt-3 h-[2px] w-24 sm:w-32 rounded-full bg-gradient-to-r from-transparent via-[#D4A63D] to-transparent shadow-[0_0_12px_rgba(212,166,61,0.55)]" />
          </header>

          {/* Optional Pending Notice Toast (Royal Burgundy & Antique Gold) */}
          <AnimatePresence>
            {statusMessage && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="fixed top-24 sm:top-28 left-1/2 -translate-x-1/2 z-40 px-4 py-2 text-xs tracking-[0.06em] text-[#F5EBDD] bg-[#4A0D16]/95 border border-[#D4A63D]/75 backdrop-blur-md shadow-xl rounded-sm whitespace-nowrap"
                role="status"
              >
                {statusMessage}
              </motion.div>
            )}
          </AnimatePresence>

          {/* ==================== STATIC LOWER-OCEAN CONTACT & FOOTER SECTION (BURGUNDY & GOLD) ==================== */}
          <footer className="pointer-events-none absolute inset-x-0 bottom-0 z-20 px-4 sm:px-8 pb-4 sm:pb-6 pt-3">
            <div className="pointer-events-auto max-w-5xl mx-auto flex flex-col items-center text-center gap-3 sm:gap-3.5">
              {/* Solid Royal Burgundy Contact Strip with Antique Gold Border & Warm Ivory Text */}
              <div
                className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2.5 px-6 py-3.5 border border-[#D4A63D] rounded-md shadow-[0_18px_42px_rgba(24,6,9,0.62),inset_0_1px_0_rgba(243,205,117,0.22)] text-sm sm:text-base text-[#F5EBDD]"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(74, 13, 22, 0.96) 0%, rgba(42, 7, 13, 0.98) 100%)',
                }}
              >
                <span className="hidden sm:inline font-display text-lg font-semibold tracking-[0.06em] text-[#F3CD75]">
                  {contact.contact_name}
                </span>
                <span className="hidden sm:inline text-[#D4A63D]/55" aria-hidden="true">
                  |
                </span>
                <a
                  href={phoneClean ? `tel:${phoneClean}` : undefined}
                  onClick={(e) => {
                    if (!phoneClean) e.preventDefault();
                  }}
                  className="inline-flex items-center gap-2 font-medium text-[#F5EBDD] hover:text-[#F3CD75] transition-colors"
                >
                  <Phone size={14} className="text-[#D4A63D]" />
                  <span>{contact.phone}</span>
                </a>
                <span className="hidden sm:inline text-[#D4A63D]/55" aria-hidden="true">
                  |
                </span>
                <a
                  href={`mailto:${contact.email}`}
                  className="inline-flex items-center gap-2 font-medium text-[#F5EBDD] hover:text-[#F3CD75] transition-colors"
                >
                  <Mail size={14} className="text-[#D4A63D]" />
                  <span>{contact.email}</span>
                </a>
                <span className="hidden md:inline text-[#D4A63D]/55" aria-hidden="true">
                  |
                </span>
                <button
                  type="button"
                  onClick={() => setInquiryModalOpen(true)}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-sm text-[11px] font-semibold uppercase tracking-[0.2em] text-[#F3CD75] border border-[#D4A63D] bg-[#710F1B] hover:bg-[#4A0D16] hover:border-[#F3CD75] hover:text-[#F5EBDD] hover:shadow-[0_0_18px_rgba(212,166,61,0.42)] transition-all"
                >
                  <MessageSquare size={13} className="text-[#F3CD75]" />
                  <span>Start a project</span>
                </button>
              </div>

              {/* Static Bottom Tagline (Antique Gold Headline + Royal Burgundy Subtitle) */}
              <div>
                <p
                  className="hidden sm:block font-display sm:text-3xl md:text-[2rem] tracking-[0.14em] font-bold text-transparent bg-clip-text drop-shadow-[0_2px_10px_rgba(24,6,9,0.78)]"
                  style={{
                    backgroundImage:
                      'linear-gradient(180deg, #FFF3CC 0%, #F3CD75 52%, #D4A63D 100%)',
                  }}
                >
                  {CONNECT_TYPOGRAPHY.bottomHeadline}
                </p>
                <p className="hidden sm:block text-sm text-[#4A0D16] mt-0.5 tracking-[0.03em] font-semibold drop-shadow-[0_1px_7px_rgba(245,235,221,0.92)]">
                  {CONNECT_TYPOGRAPHY.bottomSubtext}
                </p>
              </div>
            </div>
          </footer>

          {/* ==================== ROYAL BURGUNDY & ANTIQUE GOLD CLIENT Q&A MODAL ==================== */}
          <AnimatePresence>
            {inquiryModalOpen && (
              <ClientInquiryModal
                phone={contact.phone}
                email={contact.email}
                reducedMotion={reducedMotion}
                onClose={() => setInquiryModalOpen(false)}
              />
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
