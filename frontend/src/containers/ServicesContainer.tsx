import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUpRight, X } from 'lucide-react';
import { BrandLogo, STUDIO_LOGO_PATH } from '@/components/BrandLogo';
import { useStudio } from '@/state/studioState';
import { getServiceDisplayAsset } from './services/serviceConfig';
import { ServiceDetailPage } from './services/ServiceDetailPage';
import {
  STATIC_SERVICE_CATEGORIES,
  STATIC_SERVICES,
  type Service,
} from './services/staticServices';

/**
 * Container 02 — OUR SERVICES (Fast Static Royal Burgundy & Antique Gold Five-Display Exhibition)
 * Zero Three.js / WebGL overhead — instant rendering on desktop and mobile:
 * - Preserves all 5 finalized service displays (UPGRADE 01–05) mapped via `getServiceDisplayAsset()`
 * - Clicking any display opens the centred Royal Burgundy & Antique Gold `ServiceDetailPage` modal
 * - Zero database or API dependencies (24 static services across 5 categories)
 */
export function ServicesContainer() {
  const { revealed, setActive, reducedMotion } = useStudio();
  const categories = STATIC_SERVICE_CATEGORIES;
  const services = STATIC_SERVICES;

  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const scrollStageRef = useRef<HTMLElement>(null);

  const open = revealed === 'services';
  const logoUrl = STUDIO_LOGO_PATH;

  const handleClose = useCallback(() => {
    setSelectedCategoryId(null);
    setActive(null);
  }, [setActive]);

  // Reset selected service modal and scroll back to top (UPGRADE 01) whenever Container 02 opens
  useEffect(() => {
    if (!open) {
      setSelectedCategoryId(null);
      return;
    }
    scrollStageRef.current?.scrollTo({ top: 0, behavior: 'auto' });
    closeBtnRef.current?.focus();
  }, [open]);

  // Escape returns from service modal to exhibition first, then closes Container 02
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      if (selectedCategoryId) {
        setSelectedCategoryId(null);
      } else {
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, selectedCategoryId, handleClose]);

  const servicesByCategory = useMemo(() => {
    const map = new Map<string, Service[]>();
    categories.forEach((c) => map.set(c.id, []));
    services.forEach((s) => {
      const list = map.get(s.category_id);
      if (list) list.push(s);
      else map.set(s.category_id, [s]);
    });
    return map;
  }, [categories, services]);

  const selectedIndex = useMemo(
    () => categories.findIndex((c) => c.id === selectedCategoryId),
    [categories, selectedCategoryId],
  );
  const selectedCategory = selectedIndex >= 0 ? categories[selectedIndex] : null;
  const selectedServices = selectedCategory ? servicesByCategory.get(selectedCategory.id) ?? [] : [];

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="container-02-services-exhibition"
          className="fixed inset-0 z-[70] w-screen h-[100dvh] overflow-hidden bg-[#340810] text-[#FAF3E6] flex flex-col"
          initial={reducedMotion ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
          role="dialog"
          aria-modal="true"
          aria-label="Container 02 — Our Services Exhibition"
        >
          {/* Top Royal Exhibition Bar */}
          <header className="relative z-20 flex items-center justify-between gap-3 sm:gap-4 px-4 sm:px-7 py-3 sm:py-3.5 border-b border-[#D4A63D]/35 bg-[#2B070E]/95 flex-shrink-0">
            <div className="flex items-center gap-3 sm:gap-3.5 min-w-0">
              <div className="w-9 h-9 sm:w-11 sm:h-11 p-0.5 bg-gradient-to-b from-[#F3CD75] to-[#8C621E] flex-shrink-0 rounded-sm">
                <BrandLogo logoUrl={logoUrl} variant="hero" className="!w-full !h-full" />
              </div>
              <div className="min-w-0">
                <p className="text-[9px] sm:text-[10px] uppercase tracking-[0.28em] sm:tracking-[0.3em] text-[#F3CD75] truncate">
                  02 / OUR SERVICES
                </p>
                <h1 className="font-display text-lg sm:text-2xl text-[#FAF3E6] leading-tight truncate">
                  SALASAR Service Exhibition
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-3 flex-shrink-0">
              <button
                ref={closeBtnRef}
                type="button"
                onClick={handleClose}
                aria-label="Close Our Services and return to container yard"
                className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.22em] text-[#F3CD75] border border-[#D4A63D]/65 bg-[#4A0D16]/90 hover:bg-[#710F1B] hover:border-[#F3CD75] transition-colors rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F3CD75]"
              >
                <span>CLOSE</span>
                <X size={15} />
              </button>
            </div>
          </header>

          {/* Static Royal Burgundy Exhibition Stage (Zero WebGL / Smooth Top-Down Mobile Scroll) */}
          <main
            ref={scrollStageRef}
            className="relative flex-1 min-h-0 w-full overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y no-scrollbar"
            style={{
              background:
                'radial-gradient(ellipse 80% 55% at 50% 28%, rgba(113, 15, 27, 0.72) 0%, rgba(52, 8, 16, 0.98) 62%, #200409 100%)',
            }}
          >
            {/* Subtle Static Architectural Floor Ring Accents (CSS Only — 0 GPU Cost) */}
            <div
              aria-hidden="true"
              className="pointer-events-none fixed inset-x-0 bottom-4 sm:bottom-8 flex justify-center overflow-hidden"
            >
              <div className="w-[92vw] max-w-[1320px] h-28 sm:h-40 rounded-[100%] border border-[#D4A63D]/30 shadow-[0_0_40px_rgba(212,166,61,0.14)]" />
            </div>

            <div className="relative z-10 min-h-full w-full flex flex-col justify-start lg:justify-center">
              <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-7 lg:px-10 py-5 sm:py-8 pb-[max(2rem,env(safe-area-inset-bottom))]">
                {/* Exhibition Title */}
                <div className="text-center mb-5 sm:mb-9">
                  <h2
                    className="font-display text-2xl sm:text-4xl lg:text-[2.6rem] font-semibold tracking-[0.18em] sm:tracking-[0.26em] uppercase text-transparent bg-clip-text"
                    style={{
                      backgroundImage:
                        'linear-gradient(180deg, #FFF5D6 0%, #F3CD75 55%, #C99638 100%)',
                    }}
                  >
                    SALASAR SERVICE EXHIBITION
                  </h2>
                  <div className="mx-auto mt-2.5 h-[1.5px] w-28 sm:w-40 bg-gradient-to-r from-transparent via-[#D4A63D] to-transparent" />
                </div>

                {/* Five Static Royal Burgundy & Antique Gold Exhibition Display Blocks */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 sm:gap-5 items-stretch">
                {categories.map((cat, idx) => {
                  const asset = getServiceDisplayAsset(idx);
                  const count = (servicesByCategory.get(cat.id) ?? []).length;
                  const isFocused = selectedCategoryId === cat.id;

                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategoryId(cat.id)}
                      className={`group relative flex flex-col text-left rounded-md overflow-hidden border transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F3CD75] ${
                        isFocused
                          ? 'border-[#F3CD75] ring-1 ring-[#F3CD75]/60'
                          : 'border-[#D4A63D]/70 hover:border-[#F3CD75] hover:-translate-y-1'
                      }`}
                      style={{
                        background:
                          'linear-gradient(180deg, rgba(94, 15, 27, 0.96) 0%, rgba(56, 9, 17, 0.98) 58%, rgba(28, 5, 9, 1) 100%)',
                        boxShadow:
                          '0 18px 40px rgba(10, 2, 4, 0.62), inset 0 1px 0 rgba(243, 205, 117, 0.25)',
                      }}
                    >
                      {/* Top Gold Hairline */}
                      <div
                        aria-hidden="true"
                        className="h-[2px] w-full bg-gradient-to-r from-[#8C621E] via-[#F3CD75] to-[#8C621E]"
                      />

                      {/* UPGRADE Badge Row */}
                      <div className="flex items-center justify-between gap-2 px-3.5 pt-3 pb-2">
                        <span className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#F3CD75]">
                          {`UPGRADE ${asset.displayNumber}`}
                        </span>
                        <span className="text-[9px] uppercase tracking-[0.18em] text-[#F5EBDD]/70">
                          {count} Services
                        </span>
                      </div>

                      {/* Framed Service Display Artwork (Static, Crisp, Zero WebGL) */}
                      <div className="px-3">
                        <div className="relative aspect-square w-full overflow-hidden rounded-sm border border-[#D4A63D]/65 bg-[#1E0509] shadow-[inset_0_0_24px_rgba(0,0,0,0.55)]">
                          <img
                            src={encodeURI(asset.imagePath)}
                            alt={cat.name}
                            loading="eager"
                            decoding="async"
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#180609]/45 via-transparent to-transparent"
                          />
                        </div>
                      </div>

                      {/* Display Title & Action Footer */}
                      <div className="flex-1 flex flex-col justify-between p-3.5 pt-3 gap-3">
                        <div>
                          <h3 className="font-display text-lg sm:text-xl font-semibold text-[#FAF3E6] group-hover:text-[#F3CD75] transition-colors leading-snug">
                            {cat.name}
                          </h3>
                          <p className="mt-1.5 text-[11px] sm:text-xs text-[#F5EBDD]/75 leading-relaxed line-clamp-2">
                            {asset.categoryDescription}
                          </p>
                        </div>

                        <div className="pt-2.5 border-t border-[#D4A63D]/25 flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.2em] text-[#F3CD75]">
                          <span>Explore Details</span>
                          <ArrowUpRight
                            size={14}
                            className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                          />
                        </div>
                      </div>
                    </button>
                  );
                })}
                </div>
              </div>
            </div>
          </main>

          {/* Dedicated Centred Service Detail Modal (Pure HTML/CSS, Zero 3D) */}
          <AnimatePresence>
            {selectedCategory && (
              <ServiceDetailPage
                category={selectedCategory}
                categoryIndex={selectedIndex}
                totalCategories={categories.length}
                services={selectedServices}
                reducedMotion={reducedMotion}
                onReturnToExhibition={() => setSelectedCategoryId(null)}
              />
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
