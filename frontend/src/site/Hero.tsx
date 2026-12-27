import { useEffect, useRef, useState } from 'react';
import { useMainPageAppearance } from '@/lib/data';
import { Film, FILM_TALL, FILM_WIDE } from './film';
import { glideTo, prefersReducedMotion, useEasedProgress } from './scroll';

/** The doors ease ajar by themselves on load; scrolling takes over from there. */
const AJAR = 0.09;

export function Hero() {
  const section = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const copy = useRef<HTMLDivElement>(null);
  const light = useRef<HTMLDivElement>(null);
  const film = useRef<Film | null>(null);
  const scrolled = useRef(0);
  const ajar = useRef(0);
  const [ready, setReady] = useState(false);
  const appearance = useMainPageAppearance();
  const customImage = appearance.background?.url ?? null;
  const [still] = useState(prefersReducedMotion);
  const playing = !still && !customImage;

  useEffect(() => {
    if (!playing || !canvas.current) return;
    const tall = window.matchMedia('(max-aspect-ratio: 4/5)');
    let raf = 0;
    const load = () => {
      film.current?.dispose();
      film.current = new Film(canvas.current!, tall.matches ? FILM_TALL : FILM_WIDE, () => setReady(true));
      film.current.seek(ajar.current + scrolled.current * (1 - ajar.current));
    };
    load();
    tall.addEventListener('change', load);

    const start = performance.now() + 500;
    const open = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / 1500));
      ajar.current = AJAR * (1 - Math.pow(1 - t, 3));
      film.current?.seek(ajar.current + scrolled.current * (1 - ajar.current));
      if (t < 1) raf = requestAnimationFrame(open);
    };
    raf = requestAnimationFrame(open);
    return () => {
      cancelAnimationFrame(raf);
      tall.removeEventListener('change', load);
      film.current?.dispose();
      film.current = null;
    };
  }, [playing]);

  useEasedProgress(
    section,
    (p) => {
      // The last stretch is held for the light to fill the screen
      scrolled.current = Math.min(1, p / 0.94);
      film.current?.seek(ajar.current + scrolled.current * (1 - ajar.current));
      if (copy.current) {
        const out = Math.min(1, p / 0.22);
        copy.current.style.opacity = String(1 - out);
        copy.current.style.transform = `translate3d(0,${-out * 40}px,0)`;
        copy.current.style.visibility = out >= 1 ? 'hidden' : 'visible';
      }
      if (light.current) light.current.style.opacity = String(Math.min(1, Math.max(0, (p - 0.84) / 0.13)));
    },
    { enabled: playing },
  );

  return (
    <section ref={section} id="top" className={`hero ${playing ? 'hero--film' : ''}`}>
      <div className="hero__stage">
        {customImage ? (
          <img className="hero__shot" src={customImage} alt="" style={{ objectFit: appearance.backgroundFit }} />
        ) : (
          <picture>
            <source media="(max-aspect-ratio: 4/5)" srcSet="/film/tall/000.webp" />
            <img
              className="hero__shot"
              src="/film/wide/000.webp"
              alt="A crimson SALASAR Studio shipping container on a harbour dock at dusk, light showing between its doors"
              // @ts-expect-error React 18 only knows the lowercase attribute at runtime
              fetchpriority="high"
            />
          </picture>
        )}
        {playing && <canvas ref={canvas} className="hero__shot" style={{ opacity: ready ? 1 : 0 }} aria-hidden="true" />}
        <div className="hero__shade" />
        <div ref={copy} className="hero__copy">
          <h1 style={{ color: appearance.portfolioHeadingColor }}>Creative &amp; digital growth studio</h1>
          <p>Film, design, websites and automation for growing brands.</p>
          <button type="button" className="btn btn--gold" onClick={() => glideTo('studio', playing ? 5200 : 900)}>
            Step inside
          </button>
        </div>
        {playing && <div ref={light} className="hero__light" />}
      </div>
    </section>
  );
}
