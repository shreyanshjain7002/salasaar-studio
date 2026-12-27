import { useState } from 'react';

/**
 * Official SALASAR STUDIO square logo asset (used verbatim without cropping or distortion).
 */
export const STUDIO_LOGO_PATH = '/assets/salasar-studio-logo.webp';

interface BrandLogoProps {
  logoUrl?: string | null;
  variant?: 'nav' | 'hero';
  className?: string;
}

export function BrandLogo({ logoUrl, variant = 'nav', className = '' }: BrandLogoProps) {
  const src = logoUrl?.trim() || STUDIO_LOGO_PATH;
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const broken = failedSrc === src;

  if (!broken) {
    if (variant === 'nav') {
      return (
        <div
          className={`p-0.5 rounded-sm bg-gradient-to-b from-[#F3CC7A] via-[#C8963E] to-[#8C621E] shadow-[0_8px_24px_rgba(15,23,42,0.38)] ${className}`}
        >
          <img
            src={src}
            alt="SALASAR STUDIO"
            onError={() => setFailedSrc(src)}
            className="block h-16 w-16 sm:h-20 sm:w-20 md:h-24 md:w-24 object-contain select-none bg-[#5A080C]"
          />
        </div>
      );
    }

    return (
      <img
        src={src}
        alt="SALASAR STUDIO"
        onError={() => setFailedSrc(src)}
        className={`w-auto h-full max-h-44 sm:max-h-52 object-contain select-none shadow-md ${className}`}
      />
    );
  }

  // Fallback empty frame if asset URL fails (never renders replacement logo text)
  return (
    <div
      data-logo-placeholder={variant}
      aria-hidden="true"
      className={
        variant === 'nav'
          ? `h-16 w-16 sm:h-20 sm:w-20 md:h-24 md:w-24 rounded-sm border border-amber-300/45 bg-white/25 backdrop-blur-sm ${className}`
          : `w-44 h-44 rounded-sm border border-champagne/35 bg-pearl/60 ${className}`
      }
    />
  );
}
