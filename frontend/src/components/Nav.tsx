import { useEffect, useRef, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { CONTAINERS, type ContainerId, useStudio } from '@/state/studioState';
import { BrandLogo, STUDIO_LOGO_PATH } from '@/components/BrandLogo';

const LINKS = CONTAINERS.filter((c) => c.id !== 'connect');

export function Nav() {
  const { active, setActive } = useStudio();
  const [menuOpen, setMenuOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setMenuOpen(false);
      toggleRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const go = (id: ContainerId) => {
    setMenuOpen(false);
    setActive(id);
  };

  return (
    <header className="fixed inset-x-0 top-0 z-40">
      <div className="flex items-center justify-between gap-6 border-b border-[#D4A63D]/30 bg-[#180609]/80 px-4 py-2.5 backdrop-blur-md sm:px-7">
        <button
          type="button"
          onClick={() => {
            setMenuOpen(false);
            setActive(null);
          }}
          aria-label="SALASAR STUDIO — Return to container yard"
          className="focus-ring rounded-sm"
        >
          <BrandLogo logoUrl={STUDIO_LOGO_PATH} variant="nav" />
        </button>

        <nav aria-label="Portfolio containers" className="hidden items-center gap-1 lg:flex">
          {LINKS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => go(c.id)}
              aria-current={active === c.id ? 'page' : undefined}
              className={`focus-ring rounded-sm px-3 py-2 text-sm transition-colors hover:text-[#F3CD75] ${
                active === c.id ? 'text-[#F3CD75]' : 'text-[#F5EBDD]/85'
              }`}
            >
              {c.label}
            </button>
          ))}
          <button type="button" onClick={() => go('connect')} className="btn-brand focus-ring ml-3">
            Start a project
          </button>
        </nav>

        <button
          ref={toggleRef}
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          aria-expanded={menuOpen}
          aria-controls="mobile-menu"
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          className="focus-ring flex h-11 w-11 items-center justify-center rounded-sm border border-[#D4A63D]/50 text-[#F3CD75] lg:hidden"
        >
          {menuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      {menuOpen && (
        <nav
          id="mobile-menu"
          aria-label="Menu"
          className="h-[calc(100dvh-65px)] overflow-y-auto border-b border-[#D4A63D]/40 bg-[#180609] px-5 pb-6 pt-2 lg:hidden"
        >
          {LINKS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => go(c.id)}
              className="focus-ring flex w-full items-center gap-4 border-b border-[#D4A63D]/15 py-3.5 text-left font-display text-2xl text-[#F5EBDD]"
            >
              <span className="h-6 w-1.5 rounded-sm" style={{ backgroundColor: c.color }} aria-hidden="true" />
              {c.label}
            </button>
          ))}
          <button type="button" onClick={() => go('connect')} className="btn-brand focus-ring mt-5 w-full">
            Start a project
          </button>
        </nav>
      )}
    </header>
  );
}
