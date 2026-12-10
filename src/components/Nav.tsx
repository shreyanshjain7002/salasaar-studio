import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Menu, X, RotateCcw, Phone } from 'lucide-react';
import { CONTAINERS, useStudio } from '@/state/studioState';
import { useStudioProfile, useSiteSetting } from '@/lib/data';
import { BrandLogo } from '@/components/BrandLogo';

export function Nav() {
  const { active, setActive } = useStudio();
  const { data: profileRows } = useStudioProfile();
  const settingLogo = useSiteSetting('logo_url');
  const [mobileOpen, setMobileOpen] = useState(false);

  const logoUrl = profileRows[0]?.logo_url || settingLogo || null;

  const go = (id: typeof active) => {
    setActive(id);
    setMobileOpen(false);
  };

  return (
    <header className="fixed top-0 left-0 right-0 z-40">
      <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-2.5 bg-ivory/85 backdrop-blur-md border-b border-champagne/25">
        {/* Left: Official SALASAR STUDIO logo */}
        <button
          onClick={() => go(null)}
          aria-label="SALASAR STUDIO — Return to main 7-container depot"
          className="flex items-center flex-shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-champagne rounded-sm"
        >
          <BrandLogo logoUrl={logoUrl} variant="nav" />
        </button>

        {/* Centre: Seven section links corresponding to the seven containers */}
        <nav className="hidden xl:flex items-center gap-1" aria-label="Seven portfolio containers">
          {CONTAINERS.map((c) => (
            <button
              key={c.id}
              onClick={() => go(c.id)}
              aria-current={active === c.id ? 'true' : undefined}
              className={`relative px-3 py-2 text-[11px] uppercase tracking-[0.16em] transition-colors duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-champagne ${
                active === c.id ? 'text-champagneDeep font-semibold' : 'text-charcoal/75 hover:text-champagneDeep'
              }`}
            >
              <span className="text-[9px] text-champagne mr-1.5">{c.index}</span>
              {c.label}
              <span
                className={`absolute left-3 right-3 -bottom-0.5 h-[1.5px] bg-champagne transition-transform duration-300 origin-left ${
                  active === c.id ? 'scale-x-100' : 'scale-x-0'
                }`}
              />
            </button>
          ))}
        </nav>

        {/* Right: Contact shortcut & Main Deck control */}
        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            onClick={() => go('connect')}
            className={`hidden sm:inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.18em] px-3 py-2 border transition-colors ${
              active === 'connect'
                ? 'border-champagne bg-champagne text-pearl'
                : 'border-champagne/40 text-charcoal hover:border-champagne hover:bg-champagnecream/60'
            }`}
            aria-label="Open Connect With Us container"
          >
            <Phone size={12} /> Contact
          </button>
          <button
            onClick={() => go(null)}
            className="hidden md:inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.18em] text-charcoal/80 hover:text-champagneDeep transition-colors px-3 py-2 border border-champagne/35 hover:border-champagne bg-pearl/70"
            aria-label="Return to Main Deck"
          >
            <RotateCcw size={12} /> Main Deck
          </button>
          <button
            className="xl:hidden p-2 text-charcoal hover:text-champagneDeep border border-champagne/35 bg-pearl/80"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {mobileOpen && (
          <motion.nav
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.22 }}
            className="xl:hidden mx-3 mt-2 panel p-3 shadow-xl"
            aria-label="Mobile container navigation"
          >
            <div className="space-y-1">
              {CONTAINERS.map((c) => (
                <button
                  key={c.id}
                  onClick={() => go(c.id)}
                  className={`w-full flex items-center justify-between px-4 py-2.5 text-xs uppercase tracking-[0.18em] transition-colors ${
                    active === c.id
                      ? 'text-champagneDeep bg-champagnecream/80 font-semibold'
                      : 'text-charcoal/85 hover:bg-champagnecream/40'
                  }`}
                >
                  <span>{c.label}</span>
                  <span className="text-[11px] text-champagneDeep">{c.index}</span>
                </button>
              ))}
            </div>
            <div className="mt-2 pt-2 border-t border-champagne/25 flex gap-2">
              <button
                onClick={() => go(null)}
                className="flex-1 btn-ghost justify-center !py-2 !text-[11px]"
              >
                <RotateCcw size={12} /> Main Deck
              </button>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
