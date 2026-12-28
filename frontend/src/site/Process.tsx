import { useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { PROCESS_ISLANDS } from '@/containers/process/processContent';
import { Doors, doorsAt } from './Doors';
import { CRANE } from './film';
import { prefersReducedMotion, useEasedProgress } from './scroll';
import { useFilm } from './useFilm';

const STAGES = PROCESS_ISLANDS;

/** Container 04. A crane turns one container through the five stages, swinging with the speed of the scroll. */
export function Process() {
  const section = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const load = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const swing = useRef(0);
  const [stage, setStage] = useState(0);
  const [still] = useState(prefersReducedMotion);

  const { seek, ready } = useFilm(canvas, CRANE);

  useEasedProgress(
    section,
    (whole, velocity) => {
      stageRef.current?.style.setProperty('--open', doorsAt(whole, 0.12));
      const p = Math.max(0, (whole - 0.09) / 0.91);
      seek(p);
      setStage(Math.min(STAGES.length - 1, Math.floor(p * STAGES.length)));
      const pull = Math.max(-7, Math.min(7, velocity * 5200));
      swing.current += (pull - swing.current) * 0.12;
      if (load.current) {
        load.current.style.transform = `translate3d(${(p - 0.5) * 46}vw,0,0) rotate(${swing.current.toFixed(3)}deg)`;
      }
    },
    { ease: 0.09, enabled: !still },
  );

  if (still) {
    return (
      <section id="process" className="process process--still">
        <h2>Our Process</h2>
        <ol>
          {STAGES.map((s) => (
            <li key={s.id}>
              <h3>{s.headline}</h3>
              <p>{s.description}</p>
              <Activities items={s.activities} />
            </li>
          ))}
        </ol>
      </section>
    );
  }

  return (
    <section ref={section} id="process" className="process" data-land="0.8">
      <div ref={stageRef} className="process__stage gate__stage">
        <div ref={load} className="process__load">
          <img src="/film/crane.webp" alt="" width="1100" height="1100" loading="lazy" style={{ opacity: ready ? 0 : 1 }} />
          <canvas ref={canvas} aria-hidden="true" />
        </div>
        <ol className="process__copy">
          {STAGES.map((s, i) => (
            <li key={s.id} className={i === stage ? 'is-on' : i < stage ? 'is-past' : ''}>
              <h3>{s.headline}</h3>
              <div>
                <p>{s.description}</p>
                <Activities items={s.activities} />
              </div>
            </li>
          ))}
        </ol>
        <ul className="process__rail" aria-hidden="true">
          {STAGES.map((s, i) => (
            <li key={s.id} className={i <= stage ? 'is-on' : ''}>
              {s.title.charAt(0) + s.title.slice(1).toLowerCase()}
            </li>
          ))}
        </ul>
        <Doors id="process" />
      </div>
    </section>
  );
}

function Activities({ items }: { items: readonly string[] }) {
  return (
    <ul className="activities">
      {items.map((item) => (
        <li key={item}>
          <Check size={20} aria-hidden="true" />
          {item}
        </li>
      ))}
    </ul>
  );
}
