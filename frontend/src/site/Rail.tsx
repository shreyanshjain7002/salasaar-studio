import { useEffect, useState, type CSSProperties } from 'react';
import { glideTo } from './scroll';
import { SECTIONS } from './sections';

/** Seven small containers at the edge of wide screens: where you are, and a way to the rest. */
export function Rail() {
  const [at, setAt] = useState<string | null>(null);
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) setAt(e.target.id);
          else setAt((now) => (now === e.target.id ? null : now));
        }
      },
      { rootMargin: '-50% 0px' },
    );
    SECTIONS.forEach((s) => {
      const el = document.getElementById(s.id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, []);

  return (
    <nav className={`rail ${at ? '' : 'rail--away'}`} aria-label="Containers, quick links">
      {SECTIONS.map((s) => (
        <a
          key={s.id}
          href={`#${s.id}`}
          aria-current={s.id === at ? 'true' : undefined}
          aria-label={`${s.number} ${s.label}`}
          style={{ '--steel': s.color } as CSSProperties}
          onClick={(e) => {
            e.preventDefault();
            glideTo(s.id);
          }}
        >
          <span>{s.label}</span>
          <i>{s.number}</i>
        </a>
      ))}
    </nav>
  );
}
