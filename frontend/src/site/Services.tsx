import { useRef, useState, type CSSProperties } from 'react';
import {
  SERVICE_DISPLAY_ASSETS,
  getServiceRowDescription,
} from '@/containers/services/serviceConfig';
import { STATIC_SERVICES, STATIC_SERVICE_CATEGORIES } from '@/containers/services/staticServices';
import { Doors, doorsAt } from './Doors';
import { SERVICE_OPEN, still } from './film';
import { prefersReducedMotion, useEasedProgress } from './scroll';
import { useFilm } from './useFilm';

const LOOK = [
  { color: '#A3121D', alt: 'Open crimson container with a film camera, softbox and clapperboard inside' },
  { color: '#1D3F86', alt: 'Open blue container with a large website window and cursor inside' },
  { color: '#0F5F4C', alt: 'Open green container with a robot arm packing boxes on a conveyor' },
  { color: '#4A2A7A', alt: 'Open violet container with a golden chess king facing pawns' },
  { color: '#B0410F', alt: 'Open orange container with rising steps and a flag at the top' },
];

/** Container 02. Behind the doors stand five more, and each swings open as you reach it. */
export function Services() {
  const gate = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [calm] = useState(prefersReducedMotion);
  useEasedProgress(gate, (p) => stage.current?.style.setProperty('--open', doorsAt(p, 0.8)), { enabled: !calm });

  return (
    <section id="services" className="services" data-land="1">
      <div ref={gate} className="gate">
        <div ref={stage} className="gate__stage lineup">
          <ul>
            {STATIC_SERVICE_CATEGORIES.map((category, i) => (
              <li key={category.id} style={{ '--i': i } as CSSProperties}>
                <a href={`#${category.id}`}>
                  <img src={still(SERVICE_OPEN[i], 0)} alt="" loading="lazy" decoding="async" />
                  <span>{category.name}</span>
                </a>
              </li>
            ))}
          </ul>
          <Doors id="services" />
        </div>
      </div>
      {STATIC_SERVICE_CATEGORIES.map((category, i) => (
        <article key={category.id} id={category.id} className="service" style={{ backgroundColor: LOOK[i].color }}>
          <div className="service__text">
            <h3>{category.name}</h3>
            <p>{SERVICE_DISPLAY_ASSETS[i].categoryDescription}</p>
            <div className="service__list">
              {STATIC_SERVICES.filter((s) => s.category_id === category.id).map((s) => (
                <details key={s.id} name={category.id}>
                  <summary>{s.name}</summary>
                  <p>{getServiceRowDescription(s.name, s.description)}</p>
                </details>
              ))}
            </div>
          </div>
          <OpeningContainer index={i} alt={LOOK[i].alt} />
        </article>
      ))}
    </section>
  );
}

/** The doors swing while the panel slides up, and stand open by the time it fills the screen. */
function OpeningContainer({ index, alt }: { index: number; alt: string }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const source = SERVICE_OPEN[index];
  const { seek, ready } = useFilm(canvas, source);
  const [calm] = useState(prefersReducedMotion);

  useEasedProgress(box, (p) => seek(p), { enabled: !calm, entering: true });
  return (
    <div ref={box} className="service__shot">
      <img src={`/film/service-${index + 1}.webp`} alt={alt} width="1200" height="800" loading="lazy" decoding="async" style={{ opacity: ready ? 0 : 1 }} />
      {!calm && <canvas ref={canvas} aria-hidden="true" />}
    </div>
  );
}
