import { useRef, useState } from 'react';
import { PROCESS_ISLANDS } from '@/containers/process/processContent';
import { prefersReducedMotion, useEasedProgress } from './scroll';

const STAGES = PROCESS_ISLANDS;

/** A crane carries one container through the five stages. It swings with the speed of the scroll. */
export function Process() {
  const section = useRef<HTMLElement>(null);
  const load = useRef<HTMLImageElement>(null);
  const swing = useRef(0);
  const [stage, setStage] = useState(0);
  const [still] = useState(prefersReducedMotion);

  useEasedProgress(
    section,
    (p, velocity) => {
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
        <h2>How we work</h2>
        <ol>
          {STAGES.map((s) => (
            <li key={s.id}>
              <h3>{s.headline}</h3>
              <p>{s.description}</p>
            </li>
          ))}
        </ol>
      </section>
    );
  }

  return (
    <section ref={section} id="process" className="process" aria-label="How we work">
      <div className="process__stage">
        <img ref={load} className="process__load" src="/film/crane.webp" alt="" width="1500" height="1000" loading="lazy" />
        <ol className="process__copy">
          {STAGES.map((s, i) => (
            <li key={s.id} className={i === stage ? 'is-on' : i < stage ? 'is-past' : ''}>
              <h2>{s.headline}</h2>
              <p>{s.description}</p>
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
      </div>
    </section>
  );
}
