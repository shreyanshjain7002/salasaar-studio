import { useMemo, useRef, useState } from 'react';
import { getClientDisplayName } from '@/containers/work/workConfig';
import { useClients, usePublicClientProjects } from '@/lib/data';
import { ClientSheet, longDate } from './ClientSheet';
import { Doors, doorsAt } from './Doors';
import { SHIP_TALL, SHIP_WIDE } from './film';
import { prefersReducedMotion, useEasedProgress } from './scroll';
import { useFilm } from './useFilm';

/** Container 03. The client fleet sails past, then the work itself. */
export function Work() {
  const section = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [calm] = useState(prefersReducedMotion);
  const { seek, ready } = useFilm(canvas, SHIP_WIDE, SHIP_TALL);
  const { data: clients } = useClients();
  const { data: projects } = usePublicClientProjects();
  const [openId, setOpenId] = useState<string | null>(null);

  useEasedProgress(
    section,
    (p) => {
      stage.current?.style.setProperty('--open', doorsAt(p, 0.2));
      stage.current?.style.setProperty('--words', String(1 - Math.min(1, Math.max(0, (p - 0.3) / 0.08))));
      seek(Math.max(0, (p - 0.12) / 0.88));
    },
    { enabled: !calm },
  );

  const byId = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const work = projects.filter((p) => byId.has(p.client_id));
  const opened = openId ? byId.get(openId) : undefined;

  return (
    <section id="work" className="work" data-land="0.95">
      <div ref={section} className="voyage">
        <div ref={stage} className="gate__stage">
          <picture>
            <source media="(max-aspect-ratio: 4/5)" srcSet="/film/ship-tall-poster.webp" />
            <img className="hero__shot" src="/film/ship-wide-poster.webp" alt="A crimson SALASAR cargo ship at dusk carrying a named container for every client" loading="lazy" />
          </picture>
          {!calm && <canvas ref={canvas} className="hero__shot" style={{ opacity: ready ? 1 : 0 }} aria-hidden="true" />}
          <p className="voyage__words">The client fleet</p>
          <Doors id="work" />
        </div>
      </div>
      {work.length > 0 && (
        <div className="cargo">
          <h3 className="rise">Published projects</h3>
          <ul>
            {work.map((p) => {
              const client = byId.get(p.client_id)!;
              return (
                <li key={p.id}>
                  <button type="button" onClick={() => setOpenId(client.id)}>
                    {p.thumbnail_url && <img src={p.thumbnail_url} alt="" loading="lazy" />}
                    <span className="cargo__text">
                      <strong>{getClientDisplayName(client)}</strong>
                      <span>{p.project_name}</span>
                      {p.project_description && <span className="cargo__more">{p.project_description}</span>}
                      <small>{[p.platform, longDate(p.published_at)].filter(Boolean).join(', ')}</small>
                      <span className="btn btn--gold">Open project</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {opened && <ClientSheet client={opened} onClose={() => setOpenId(null)} />}
    </section>
  );
}
