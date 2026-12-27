import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, Layers, X } from 'lucide-react';
import type { Service, ServiceCategory } from './staticServices';
import {
  getServiceDisplayAsset,
  getServiceRowDescription,
  SERVICE_ICONS,
} from './serviceConfig';

interface ServiceDetailPageProps {
  category: ServiceCategory;
  categoryIndex: number;
  totalCategories: number;
  services: Service[];
  reducedMotion: boolean;
  onReturnToExhibition: () => void;
}

/**
 * Centred Royal Burgundy & Antique Gold Service Detail Modal for Container 02 — Our Services.
 * Opens centred over the live 3D five-display exhibition (keeping the displays, stands, and
 * golden floor rings subtly visible through a soft dark burgundy blur overlay):
 * - Top header: ← BACK TO EXHIBITION button (left) + gold/ivory close icon (right)
 * - Left column (~38%): vertically centred gold-bordered square service artwork
 * - Right column (~62%): service number label, category title, description,
 *   OUR SERVICES + gold horizontal divider, and scrollable horizontal service rows
 */
export function ServiceDetailPage({
  category,
  categoryIndex,
  services,
  reducedMotion,
  onReturnToExhibition,
}: ServiceDetailPageProps) {
  const backBtnRef = useRef<HTMLButtonElement>(null);
  const asset = getServiceDisplayAsset(categoryIndex);

  useEffect(() => {
    backBtnRef.current?.focus();
  }, [category.id]);

  return (
    <motion.div
      key={`service-modal-backdrop-${category.id}`}
      className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-6 md:p-8 bg-[#120306]/[0.58] backdrop-blur-[6px]"
      initial={reducedMotion ? { opacity: 1 } : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      onClick={onReturnToExhibition}
      role="dialog"
      aria-modal="true"
      aria-label={`Service ${Number(asset.displayNumber)} — ${category.name}`}
    >
      {/* Centred Royal Burgundy & Antique Gold Modal Shell (~70-78% desktop width, max 1150px, ~75-82vh height) */}
      <motion.div
        key={`service-modal-card-${category.id}`}
        onClick={(e) => e.stopPropagation()}
        initial={reducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 8 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        style={{
          background:
            'linear-gradient(155deg, rgba(78, 13, 23, 0.97) 0%, rgba(54, 8, 16, 0.98) 52%, rgba(28, 5, 10, 0.99) 100%)',
        }}
        className="relative w-[94vw] md:w-[82vw] lg:w-[76vw] max-w-[1150px] h-[88dvh] sm:h-[80vh] max-h-[82vh] flex flex-col overflow-hidden rounded-xl border-[1.5px] border-[#D4A63D]/85 ring-1 ring-inset ring-[#F3CD75]/25 shadow-[0_0_40px_rgba(212,166,61,0.22),0_32px_90px_rgba(0,0,0,0.78)] text-[#F5EBDD]"
      >
        {/* Subtle Illuminated Top & Bottom Antique Gold Edge Highlights */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#F3CD75]/80 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-[#D4A63D]/60 to-transparent"
        />

        {/* Modal Top Header: ← BACK TO EXHIBITION (Left) + Close Icon (Right) */}
        <header className="relative z-10 flex items-center justify-between gap-4 px-5 sm:px-7 py-4 border-b border-[#D4A63D]/35 bg-[#360810]/75 flex-shrink-0">
          <button
            ref={backBtnRef}
            type="button"
            onClick={onReturnToExhibition}
            className="inline-flex items-center gap-2.5 px-4 py-2 text-[13px] font-semibold uppercase tracking-[0.06em] text-[#F5EBDD] border border-[#D4A63D]/85 bg-[#4A0D16]/90 hover:bg-[#710F1B] hover:border-[#F3CD75] hover:text-[#F3CD75] hover:shadow-[0_0_18px_rgba(212,166,61,0.3)] transition-all duration-200 rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F3CD75]"
          >
            <ArrowLeft size={14} className="text-[#F3CD75]" />
            <span>BACK TO EXHIBITION</span>
          </button>

          <button
            type="button"
            onClick={onReturnToExhibition}
            aria-label="Close service details and return to exhibition"
            className="w-9 h-9 inline-flex items-center justify-center rounded-md border border-[#D4A63D]/55 bg-[#4A0D16]/75 text-[#F3CD75] hover:bg-[#710F1B] hover:border-[#F3CD75] hover:text-[#F5EBDD] transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F3CD75]"
          >
            <X size={17} />
          </button>
        </header>

        {/* Two-Column Modal Body: Left Visual (~38%) + Right Service Information (~62%) */}
        <div className="relative z-10 flex-1 min-h-0 flex flex-col lg:flex-row gap-6 lg:gap-8 p-5 sm:p-7 lg:p-8 overflow-y-auto lg:overflow-hidden">
          {/* LEFT COLUMN — Large Vertically Centred Square Service Visual */}
          <div className="w-full lg:w-[38%] flex-shrink-0 flex items-center justify-center">
            <div className="w-full max-w-[260px] sm:max-w-[310px] lg:max-w-none aspect-square p-[2px] rounded-lg bg-gradient-to-b from-[#F3CD75] via-[#D4A63D] to-[#8A611E] shadow-[0_20px_52px_rgba(0,0,0,0.62),0_0_24px_rgba(212,166,61,0.2)]">
              <div className="w-full h-full rounded-[6px] overflow-hidden bg-[#2A060C] flex items-center justify-center">
                <img
                  src={encodeURI(asset.imagePath)}
                  alt={category.name}
                  onError={(event) => {
                    console.error(`[SALASAR] Unable to load service image: ${asset.imagePath}`);
                    event.currentTarget.style.visibility = 'hidden';
                  }}
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN — Chapter Label, Category Heading, Description, OUR SERVICES & Scrollable List */}
          <div className="w-full lg:w-[62%] min-w-0 flex flex-col lg:min-h-0">
            {/* Category Header Block */}
            <div className="flex-shrink-0">
              <p className="text-[13px] font-semibold uppercase tracking-[0.06em] text-[#F3CD75]">
                Service {Number(asset.displayNumber)}
              </p>

              <h2 className="font-display text-2xl sm:text-3xl lg:text-[2.25rem] font-semibold text-[#F5EBDD] leading-[1.12] mt-1.5">
                {category.name}
              </h2>

              <p className="text-xs sm:text-sm text-[#F5EBDD]/80 leading-relaxed mt-2.5">
                {asset.categoryDescription}
              </p>

              {/* Section Heading + Thin Horizontal Antique Gold Divider */}
              <div className="flex items-center gap-3.5 mt-5 mb-3.5">
                <span className="text-[13px] font-semibold uppercase tracking-[0.06em] text-[#F3CD75] whitespace-nowrap">
                  OUR SERVICES
                </span>
                <span
                  aria-hidden="true"
                  className="flex-1 h-px bg-gradient-to-r from-[#D4A63D]/80 via-[#D4A63D]/40 to-transparent"
                />
              </div>
            </div>

            {/* Dedicated Scrollable Service List */}
            <div className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto no-scrollbar pr-0.5">
              <ol className="space-y-2.5 sm:space-y-3 pb-1">
                {services.map((srv, idx) => {
                  const Icon = SERVICE_ICONS[(srv.icon ?? '').toLowerCase()] ?? Layers;
                  const serial = String(idx + 1).padStart(2, '0');
                  const rowDescription = getServiceRowDescription(srv.name, srv.description);

                  return (
                    <motion.li
                      key={srv.id}
                      initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.28,
                        delay: reducedMotion ? 0 : idx * 0.04,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      className="group rounded-md border border-[#D4A63D]/[0.42] bg-[#4A0D16]/[0.72] hover:bg-[#64101D]/[0.88] hover:border-[#F3CD75]/85 hover:shadow-[0_8px_24px_rgba(0,0,0,0.35),0_0_14px_rgba(212,166,61,0.14)] transition-all duration-200 px-4 py-3 sm:px-4.5 sm:py-3.5 flex items-center gap-3.5"
                    >
                      {/* Gold Serial Number on Left */}
                      <span className="font-display text-lg sm:text-xl font-semibold text-[#F3CD75] tracking-[0.06em] w-7 text-center flex-shrink-0">
                        {serial}
                      </span>

                      {/* Gold Service Icon */}
                      <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-sm border border-[#D4A63D]/55 bg-[#2B060C]/90 group-hover:border-[#F3CD75] text-[#F3CD75] flex items-center justify-center flex-shrink-0 transition-colors">
                        <Icon size={17} />
                      </span>

                      {/* Warm Ivory Service Title + Short Description Beneath */}
                      <div className="min-w-0 flex-1 text-left">
                        <h3 className="text-sm sm:text-[15px] font-medium text-[#F5EBDD] tracking-[0.01em] leading-snug">
                          {srv.name}
                        </h3>
                        {rowDescription && (
                          <p className="text-xs text-[#F5EBDD]/[0.72] leading-relaxed mt-0.5">
                            {rowDescription}
                          </p>
                        )}
                      </div>
                    </motion.li>
                  );
                })}
              </ol>
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
