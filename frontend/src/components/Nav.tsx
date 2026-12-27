import { useStudio } from '@/state/studioState';
import { BrandLogo, STUDIO_LOGO_PATH } from '@/components/BrandLogo';

export function Nav() {
  const { setActive } = useStudio();

  return (
    <header className="fixed top-0 left-0 right-0 z-40 pointer-events-none">
      <div className="flex items-start px-4 sm:px-7 pt-3.5 sm:pt-5">
        <button
          type="button"
          onClick={() => setActive(null)}
          aria-label="SALASAR STUDIO — Return to container yard"
          className="pointer-events-auto inline-flex items-center transition-transform duration-200 hover:scale-[1.02] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-sm"
        >
          <BrandLogo logoUrl={STUDIO_LOGO_PATH} variant="nav" />
        </button>
      </div>
    </header>
  );
}
