import { useMemo, useState } from 'react';
import { useClients, usePublicClientProjects, useClientProfile, type ClientRow } from '@/lib/data';
import {
  getClientDisplayName,
  getClientMonogram,
  resolveVerifiedClientLogo,
} from '@/containers/work/workConfig';
import { EmbeddedMediaPlayer } from '@/components/EmbeddedMediaPlayer';
import { Dialog } from './Dialog';

function ClientMark({ client }: { client: ClientRow }) {
  const logo = resolveVerifiedClientLogo(client);
  const [failed, setFailed] = useState(false);
  const name = getClientDisplayName(client);
  return logo && !failed ? (
    <img src={logo} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />
  ) : (
    <span className="mark__letters">{/^\d/.test(name) ? name : getClientMonogram(name)}</span>
  );
}

export function Clients() {
  const { data: clients } = useClients();
  const { data: projects } = usePublicClientProjects();
  const [shown, setShown] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    projects.forEach((p) => map.set(p.client_id, (map.get(p.client_id) ?? 0) + 1));
    return map;
  }, [projects]);

  const visible = clients.filter((c) => c.is_active !== false);
  const current = visible[Math.min(shown, visible.length - 1)];
  const opened = visible.find((c) => c.id === openId);

  return (
    <section id="work" className="clients">
      <h2 className="clients__title">Brands we work with</h2>
      <div className="clients__grid">
        <ul className="clients__names">
          {visible.map((client, i) => {
            const count = counts.get(client.id) ?? 0;
            const name = getClientDisplayName(client);
            return (
              <li key={client.id} className={i === shown ? 'is-shown' : ''} onPointerEnter={() => setShown(i)}>
                <span className="clients__small" aria-hidden="true">
                  <ClientMark client={client} />
                </span>
                {count > 0 ? (
                  <button type="button" onClick={() => setOpenId(client.id)} onFocus={() => setShown(i)}>
                    {name}
                    <small>
                      {count} {count === 1 ? 'project' : 'projects'}
                    </small>
                  </button>
                ) : (
                  <span className="clients__name">{name}</span>
                )}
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
      {opened && <ClientSheet client={opened} onClose={() => setOpenId(null)} />}
    </section>
  );
}

function ClientSheet({ client, onClose }: { client: ClientRow; onClose: () => void }) {
  const { projects, timeline } = useClientProfile(client.id);
  const name = getClientDisplayName(client);
  return (
    <Dialog label={name} onClose={onClose}>
      <h2>{name}</h2>
      {client.description && <p className="sheet__intro">{client.description}</p>}
      <div className="projects">
        {projects.map((p) => (
          <article key={p.id}>
            {p.first_video_url ? (
              <EmbeddedMediaPlayer url={p.first_video_url} title={p.project_name} poster={p.thumbnail_url} compact />
            ) : (
              p.thumbnail_url && <img src={p.thumbnail_url} alt="" loading="lazy" />
            )}
            <h3>{p.project_name}</h3>
            {p.project_description && <p>{p.project_description}</p>}
          </article>
        ))}
      </div>
      {timeline.length > 0 && (
        <ul className="milestones">
          {timeline.map((t) => (
            <li key={t.id}>
              <strong>{t.title}</strong>
              {t.description && <span>{t.description}</span>}
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
