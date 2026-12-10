import { useState } from 'react';

interface BrandLogoProps {
  logoUrl?: string | null;
  variant?: 'nav' | 'hero';
  className?: string;
}

/**
 * Renders the authentic SALASAAR STUDIO logo image without recreating an artificial icon.
 * Checks DB logo_url first, then /salasaar-logo.png in public/.
 * If neither file exists yet, shows a clean upload-ready brand slot.
 */
export function BrandLogo({ logoUrl, variant = 'nav', className = '' }: BrandLogoProps) {
  const src = logoUrl?.trim() || '/salasaar-logo.png';
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const broken = failedSrc === src;

  if (!broken) {
    return (
      <img
        src={src}
        alt="SALASAAR STUDIO official logo"
        onError={() => setFailedSrc(src)}
        className={`object-contain select-none ${
          variant === 'nav' ? 'h-9 sm:h-10 w-auto max-w-[160px]' : 'w-full h-full max-h-56'
        } ${className}`}
      />
    );
  }

  if (variant === 'nav') {
    return (
      <div className={`flex items-center gap-2.5 ${className}`}>
        <div className="px-3 py-1.5 border border-champagne/50 bg-pearl/90 text-left">
          <span className="block font-display text-sm sm:text-base font-semibold tracking-[0.14em] text-charcoal leading-none">
            SALASAAR STUDIO
          </span>
          <span className="block text-[9px] uppercase tracking-[0.24em] text-champagneDeep mt-0.5">
            Logo slot · public/salasaar-logo.png
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`w-full h-full flex flex-col items-center justify-center text-center border border-champagne/40 bg-pearl/80 p-6 ${className}`}
      data-logo-placeholder
    >
      <p className="text-[10px] uppercase tracking-[0.35em] text-champagneDeep mb-2">Official Brand Asset</p>
      <p className="font-display text-2xl sm:text-3xl text-charcoal tracking-wider">SALASAAR STUDIO</p>
      <p className="text-xs text-charcoalMuted mt-2 max-w-xs">
        Place the supplied logo image at <code className="text-champagneDeep">public/salasaar-logo.png</code> or upload it in Studio Admin.
      </p>
    </div>
  );
}
