import { useEffect, useState } from 'react';
import { STUDIO_LOGO_PATH } from '@/components/BrandLogo';
import { useSiteSetting } from '@/lib/data';
import { Dialog } from './Dialog';
import { glideTo } from './scroll';
import { SECTIONS } from './sections';

export function SiteNav({ onEnquire }: { onEnquire: () => void }) {
  const [open, setOpen] = useState(false);
  const logo = useSiteSetting('logo_url').trim() || STUDIO_LOGO_PATH;

  // Steps aside while reading down, comes back on the way up
  const [away, setAway] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) < 8) return;
      setAway(y > last && y > window.innerHeight * 0.5);
      last = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const go = (id: string) => {
    setOpen(false);
    // Let the dialog release the page before moving it
    requestAnimationFrame(() => glideTo(id));
  };

  return (
    <>
      <header className={away ? 'nav is-away' : 'nav'}>
        <a
          href="#top"
          className="nav__logo"
          onClick={(e) => {
            e.preventDefault();
            glideTo('top');
          }}
        >
          <img src={logo} alt="SALASAR Studio, back to top" width="52" height="52" />
        </a>
        <div className="nav__actions">
          <button type="button" className="btn btn--dark" onClick={() => setOpen(true)}>
            Menu
          </button>
          <button type="button" className="btn btn--gold" onClick={onEnquire}>
            Start a project
          </button>
        </div>
      </header>

      {open && (
        <Dialog label="Menu" onClose={() => setOpen(false)} className="menu">
          <nav aria-label="Main">
            {SECTIONS.map((s, i) => (
              <a
                key={s.id}
                href={`#${s.id}`}
                className="menu__item corrugated"
                style={{ backgroundColor: s.color, animationDelay: `${i * 45}ms` }}
                onClick={(e) => {
                  e.preventDefault();
                  go(s.id);
                }}
              >
                <span>{s.number}</span>
                {s.label}
              </a>
            ))}
          </nav>
        </Dialog>
      )}
    </>
  );
}
