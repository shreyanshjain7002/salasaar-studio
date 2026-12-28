import { useEffect, useRef, useState } from 'react';
import { useMainPageAppearance } from '@/lib/data';
import { hexToRgb, rgbToHsl } from '@/utils/colorConversion';
import { FILM_TALL, FILM_WIDE } from './film';
import { STEP, YARD_TALL, YARD_WIDE } from './hotspots';
import { glideTo, prefersReducedMotion, useEasedProgress } from './scroll';
import { SECTIONS } from './sections';
import { useFilm, useTall } from './useFilm';

/** The admin's heading colour, unless it is too dark to read against the night yard. */
const readable = (hex: string) => (rgbToHsl(hexToRgb(hex)).l >= 65 ? hex : undefined);

/** A container's outline at any point of the film, between the two nearest measured ones. */
function outline(frames: number[][], film: number): number[] {
  const at = Math.min(frames.length - 1, film / STEP);
  const from = frames[Math.floor(at)];
  const to = frames[Math.ceil(at)];
  return from.map((v, i) => v + (to[i] - v) * (at % 1));
}

/** The last four corners are always the front: top left, top right, bottom right, bottom left. */
function labelAt(points: number[]): [number, number] {
  const [left, , right, , , bottom] = points.slice(-8);
  return [(left + right) / 2, bottom - 16];
}

export function Hero() {
  const section = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const copy = useRef<HTMLDivElement>(null);
  const yard = useRef<SVGSVGElement>(null);
  const light = useRef<HTMLDivElement>(null);
  const clip = useRef<HTMLVideoElement>(null);
  const appearance = useMainPageAppearance();
  const customImage = appearance.background?.url ?? null;
  const [still] = useState(prefersReducedMotion);
  const playing = !still && !customImage;
  const tall = useTall();
  const { width, height, spots } = tall ? YARD_TALL : YARD_WIDE;
  // The landing clip goes first; the scroll film loads once the clip has all it needs
  const [clipLoaded, setClipLoaded] = useState(false);
  const [landed, setLanded] = useState(false);
  const { seek, ready } = useFilm(canvas, FILM_WIDE, FILM_TALL, playing && clipLoaded);

  useEffect(() => {
    if (!playing) return;
    // Phones in low-power mode refuse to play: go straight to the landed yard
    const skip = () => {
      setClipLoaded(true);
      setLanded(true);
    };
    clip.current?.play().catch((e: DOMException) => e.name !== 'AbortError' && skip());
    if (window.scrollY > 0) skip();
    const slow = window.setTimeout(() => setClipLoaded(true), 4000);
    return () => window.clearTimeout(slow);
  }, [playing, tall]);

  // Every container's doors are ready before you pick one
  useEffect(() => {
    if (!landed) return;
    SECTIONS.slice(1).forEach((s) => {
      new Image().src = `/film/doors-${s.number}.webp`;
    });
  }, [landed]);

  useEasedProgress(
    section,
    (p) => {
      if (p > 0.004 && !landed) {
        setClipLoaded(true);
        setLanded(true);
      }
      // The last stretch is held for the light to fill the screen
      const film = Math.min(1, p / 0.95);
      seek(film);
      if (copy.current) {
        const out = Math.min(1, p / 0.12);
        copy.current.style.opacity = String(1 - out);
        copy.current.style.visibility = out >= 1 ? 'hidden' : 'visible';
      }
      if (yard.current) {
        const inView = film <= STEP * (spots[0].length - 1);
        yard.current.style.display = inView ? '' : 'none';
        if (inView) {
          yard.current.querySelectorAll('a').forEach((link, i) => {
            const points = outline(spots[i], film);
            const [x, y] = labelAt(points);
            link.querySelector('polygon')!.setAttribute('points', points.join(' '));
            link.querySelector('text')!.setAttribute('x', String(x));
            link.querySelector('text')!.setAttribute('y', String(y));
          });
        }
      }
      if (light.current) light.current.style.opacity = String(Math.min(1, Math.max(0, (p - 0.88) / 0.1)));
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
            <source media="(max-aspect-ratio: 4/5)" srcSet={still ? '/film/closing-tall.webp' : '/film/land-tall.webp'} />
            <img
              className="hero__shot"
              src={still ? '/film/closing-wide.webp' : '/film/land-wide.webp'}
              alt="Seven numbered SALASAR Studio containers stacked on a harbour dock at dusk under a gold gantry crane"
              // @ts-expect-error React 18 only knows the lowercase attribute at runtime
              fetchpriority="high"
            />
          </picture>
        )}
        {playing && (
          <video
            key={tall ? 'tall' : 'wide'}
            ref={clip}
            className="hero__shot"
            src={tall ? '/film/land-tall.mp4' : '/film/land-wide.mp4'}
            muted
            playsInline
            autoPlay
            preload="auto"
            disablePictureInPicture
            onCanPlayThrough={() => setClipLoaded(true)}
            onEnded={() => setLanded(true)}
            onError={() => {
              setClipLoaded(true);
              setLanded(true);
            }}
            aria-hidden="true"
            tabIndex={-1}
          />
        )}
        {playing && (
          <canvas ref={canvas} className="hero__shot hero__canvas" style={{ opacity: ready && landed ? 1 : 0 }} aria-hidden="true" />
        )}
        <div className="hero__shade" />
        <div ref={copy} className="hero__copy">
          <h1 style={{ color: readable(appearance.portfolioHeadingColor) }}>Creative &amp; digital growth studio</h1>
          <div>
            <p>Film, design, websites and automation for growing brands.</p>
            <button type="button" className="btn btn--gold" onClick={() => glideTo('studio', playing ? 5200 : 900, true)}>
              Step inside
            </button>
          </div>
        </div>
        {!customImage && (
          <nav aria-label="Containers">
            <svg ref={yard} className="yard" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid slice">
              {SECTIONS.map((s, i) => {
                const points = spots[i][0];
                const [x, y] = labelAt(points);
                return (
                  <a
                    key={s.id}
                    href={`#${s.id}`}
                    aria-label={`${s.number} ${s.label}`}
                    onClick={(e) => {
                      e.preventDefault();
                      if (s.id === 'studio') glideTo('studio', 5200, true);
                      else glideTo(s.id);
                    }}
                  >
                    <polygon points={points.join(' ')} />
                    <text x={x} y={y}>
                      {s.label}
                    </text>
                  </a>
                );
              })}
            </svg>
          </nav>
        )}
        {playing && <div ref={light} className="hero__light" />}
      </div>
    </section>
  );
}
