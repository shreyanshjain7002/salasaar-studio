import { useState } from 'react';
import { EmbeddedMediaPlayer } from '@/components/EmbeddedMediaPlayer';
import { getClientDisplayName, getClientMonogram, resolveVerifiedClientLogo } from '@/containers/work/workConfig';
import { useClientProfile, type ClientRow } from '@/lib/data';
import { Dialog } from './Dialog';

const MILESTONES: Record<string, string> = {
  milestone: 'Milestone',
  launch: 'Product & launch update',
  campaign: 'Campaign update',
  reel: 'Completed deliverable',
  case_study: 'Case study',
  award: 'Recognition',
  other: 'Project progress',
};

export function longDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
}

const isPicture = (url: string) => /\.(jpe?g|png|webp|gif)(\?.*)?$/i.test(url);

export function ClientMark({ client }: { client: ClientRow }) {
  const logo = resolveVerifiedClientLogo(client);
  const [failed, setFailed] = useState(false);
  const name = getClientDisplayName(client);
  return logo && !failed ? (
    <img src={logo} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />
  ) : (
    <span className="mark__letters">{/^\d/.test(name) ? name : getClientMonogram(name)}</span>
  );
}

/** Everything the studio has published about one client. */
export function ClientSheet({ client, onClose }: { client: ClientRow; onClose: () => void }) {
  const { projects, featuredProject, timeline, socialStats } = useClientProfile(client.id);
  const name = getClientDisplayName(client);
  const joined = longDate(client.start_date);
  const ordered = featuredProject ? [featuredProject, ...projects.filter((p) => p.id !== featuredProject.id)] : projects;
  const social = Object.entries(socialStats?.stats ?? {});

  return (
    <Dialog label={name} onClose={onClose}>
      <header className="profile">
        <span className="profile__mark">
          <ClientMark client={client} />
        </span>
        <div>
          <h2>{name}</h2>
          {client.industry && <p>{client.industry}</p>}
          {joined && <p>Joined {joined}</p>}
        </div>
      </header>
      {client.description && <p className="sheet__intro">{client.description}</p>}

      {ordered.length > 0 ? (
        <div className="projects">
          {ordered.map((p) => {
            const meta = [p.platform, longDate(p.published_at)].filter(Boolean).join(', ');
            return (
              <article key={p.id}>
                {p.first_video_url ? (
                  <EmbeddedMediaPlayer url={p.first_video_url} title={p.project_name} poster={p.thumbnail_url} />
                ) : (
                  p.thumbnail_url && <img src={p.thumbnail_url} alt="" loading="lazy" />
                )}
                <h3>{p.project_name}</h3>
                {p.project_description && <p>{p.project_description}</p>}
                {meta && <p className="projects__meta">{meta}</p>}
              </article>
            );
          })}
        </div>
      ) : (
        <p className="sheet__intro">Published project records for {name} will be showcased here.</p>
      )}

      {timeline.length > 0 && (
        <section className="milestones">
          <h3>Project timeline</h3>
          <ol>
            {timeline.map((t) => (
              <li key={t.id}>
                <p className="milestones__when">
                  {[longDate(t.milestone_date), t.highlight_type ? (MILESTONES[t.highlight_type] ?? MILESTONES.milestone) : null]
                    .filter(Boolean)
                    .join(', ')}
                </p>
                <strong>{t.title}</strong>
                {t.project_name && <span>{t.project_name}</span>}
                {t.description && <span>{t.description}</span>}
                {t.media_url &&
                  (isPicture(t.media_url) || (t.media_source_type === 'r2_upload' && !t.thumbnail_url && !/\.mp4$/i.test(t.media_url)) ? (
                    <img src={t.media_url} alt={t.title} loading="lazy" />
                  ) : (
                    <EmbeddedMediaPlayer url={t.media_url} title={t.title} poster={t.thumbnail_url} />
                  ))}
              </li>
            ))}
          </ol>
        </section>
      )}

      {social.length > 0 && (
        <section className="social-stats">
          <h3>Social media dashboard</h3>
          <dl>
            {social.map(([key, value]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {socialStats?.updatedAt && <p>Last updated {longDate(socialStats.updatedAt)}</p>}
        </section>
      )}
    </Dialog>
  );
}
