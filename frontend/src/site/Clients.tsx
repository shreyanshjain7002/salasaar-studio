import { useMemo, useRef, useState, type CSSProperties } from 'react';
import { getClientDisplayName } from '@/containers/work/workConfig';
import { useClients, usePublicClientProjects } from '@/lib/data';
import { ClientMark, ClientSheet } from './ClientSheet';
import { Doors, doorsAt } from './Doors';
import { prefersReducedMotion, useEasedProgress } from './scroll';

/** How much of the screen height one picture's worth of walking takes. */
const STEP = 62;
/** How far down the hall you can see, in the same unit. */
const SIGHT = 430;

/** Container 05. A gallery of arches with every brand on the wall, then the full list. */
export function Clients() {
  const { data } = useClients();
  const { data: projects } = usePublicClientProjects();
  const [openId, setOpenId] = useState<string | null>(null);
  const [shown, setShown] = useState(0);
  const [calm] = useState(prefersReducedMotion);
  const walk = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const hall = useRef<HTMLDivElement>(null);

  const clients = useMemo(() => data.filter((c) => c.is_active !== false), [data]);
  const counts = useMemo(() => {
    const map = new Map<string, number>();
    projects.forEach((p) => map.set(p.client_id, (map.get(p.client_id) ?? 0) + 1));
    return map;
  }, [projects]);
  const depth = clients.length * STEP + 60;

  useEasedProgress(
    walk,
    (p) => {
      stage.current?.style.setProperty('--open', doorsAt(p, 0.14));
      const along = Math.max(0, (p - 0.08) / 0.92);
      if (!hall.current) return;
      hall.current.style.transform = `translate3d(0,0,${(along * depth).toFixed(2)}vh)`;
      // Only what is near is drawn: a whole hall of large layers is more than a phone can hold
      for (const el of hall.current.children as HTMLCollectionOf<HTMLElement>) {
        if (!el.dataset.z) continue;
        const z = Number(el.dataset.z) + along * depth;
        el.style.display = z < -SIGHT || z - Number(el.dataset.len ?? 0) > 82 ? 'none' : '';
      }
    },
    { enabled: !calm },
  );

  const current = clients[Math.min(shown, clients.length - 1)];
  const opened = clients.find((c) => c.id === openId);

  return (
    <section id="clients" className="clients" data-land="0.95">
      <div ref={walk} className="walk" style={{ '--steps': clients.length } as CSSProperties}>
        <div ref={stage} className="gate__stage walk__stage">
          {!calm && (
            <div ref={hall} className="hall" style={{ '--long': `${depth + 200}vh` } as CSSProperties}>
              <img className="hall__floor" src="/film/gallery-floor.webp" alt="" />
              {Array.from({ length: Math.ceil(clients.length / 2) + 2 }, (_, i) => (
                <div key={i} className="hall__bay" data-z={-((i - 1) * STEP * 2 + 40)} data-len={STEP * 2} style={{ '--z': `${-((i - 1) * STEP * 2 + 40)}vh`, '--len': `${STEP * 2}vh` } as CSSProperties}>
                  <img className="hall__wall" src="/film/gallery-wall.webp" alt="" />
                  <img className="hall__wall hall__wall--right" src="/film/gallery-wall.webp" alt="" />
                  <img className="hall__arch" src="/film/gallery-arch.webp" alt="" loading="lazy" decoding="async" />
                </div>
              ))}
              {clients.map((client, i) => (
                <button
                  key={client.id}
                  type="button"
                  tabIndex={-1}
                  data-z={-(i * STEP + 78)}
                  className={`hall__picture ${i % 2 ? 'hall__picture--right' : 'hall__picture--left'}`}
                  style={{ '--z': `${-(i * STEP + 78)}vh` } as CSSProperties}
                  onClick={() => setOpenId(client.id)}
                  aria-hidden="true"
                >
                  <span className="hall__canvas">
                    <ClientMark client={client} />
                  </span>
                  <span className="hall__plate">{getClientDisplayName(client)}</span>
                </button>
              ))}
            </div>
          )}
          <Doors id="clients" />
        </div>
      </div>

      <div className="clients__list">
        <h3 className="clients__title">Brands we work with</h3>
        <div className="clients__grid">
          <ul className="clients__names">
            {clients.map((client, i) => {
              const count = counts.get(client.id) ?? 0;
              return (
                <li key={client.id} className={i === shown ? 'is-shown' : ''} onPointerEnter={() => setShown(i)}>
                  <span className="clients__small" aria-hidden="true">
                    <ClientMark client={client} />
                  </span>
                  <button type="button" onClick={() => setOpenId(client.id)} onFocus={() => setShown(i)}>
                    {getClientDisplayName(client)}
                    {(client.industry || count > 0) && (
                      <small>
                        {[client.industry, count > 0 && `${count} ${count === 1 ? 'project' : 'projects'}`].filter(Boolean).join(', ')}
                      </small>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
          {current && (
            <div className="clients__arch arch" aria-hidden="true">
              <div key={current.id} className="clients__mark">
                <ClientMark client={current} />
              </div>
            </div>
          )}
        </div>
      </div>
      {opened && <ClientSheet client={opened} onClose={() => setOpenId(null)} />}
    </section>
  );
}
