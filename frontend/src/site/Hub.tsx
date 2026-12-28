import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  useAchievementVideos,
  useStudioMetricHistory,
  useStudioMetrics,
  useStudioPlatformMetrics,
  useStudioReels,
} from '@/lib/data';
import {
  CANONICAL_DASHBOARD_METRICS,
  HUB_BLOCKS,
  formatCompactCount,
  matchMetricToSlot,
} from '@/containers/hub/hubConfig';
import { classifyMediaUrl } from '@/utils/mediaEmbed';
import { Doors, doorsAt } from './Doors';
import { MostWatched } from './MostWatched';
import { prefersReducedMotion, useEasedProgress } from './scroll';
import { VideoDialog, type Playing } from './VideoDialog';

const isVideoFile = (url: string) => classifyMediaUrl(url).kind === 'direct_video';

/** Plays silently while on screen and rests otherwise. */
function QuietReel({ src, poster }: { src: string; poster: string | null }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video || prefersReducedMotion()) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) video.play().catch(() => {});
        else video.pause();
      },
      { threshold: 0.35 },
    );
    observer.observe(video);
    return () => observer.disconnect();
  }, [src]);
  return <video ref={ref} src={src} poster={poster ?? undefined} muted loop playsInline preload="none" />;
}

function Clip({ url, poster }: { url: string; poster: string | null }) {
  if (isVideoFile(url)) return <QuietReel src={url} poster={poster} />;
  return poster ? <img src={poster} alt="" loading="lazy" /> : null;
}

const ROOMS = { growth: 'Behind the scenes', dashboard: 'Studio performance', achievements: 'Client success' } as const;

/** Container 06. Three rooms: how the work is made, the numbers, and the best performers. */
export function Hub() {
  const { data: reels } = useStudioReels();
  const { data: achievements } = useAchievementVideos();
  const [playing, setPlaying] = useState<Playing | null>(null);
  const gate = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [calm] = useState(prefersReducedMotion);
  useEasedProgress(gate, (p) => stage.current?.style.setProperty('--open', doorsAt(p, 0.8)), { enabled: !calm });

  return (
    <section id="hub" className="hub" data-land="1">
      <div ref={gate} className="gate">
        <div ref={stage} className="gate__stage rooms">
          {HUB_BLOCKS.map((room) => (
            <a key={room.id} href={`#${room.id}`}>
              <img src={room.coverImage} alt="" loading="lazy" decoding="async" />
              <strong>{ROOMS[room.id]}</strong>
              <span>{room.description.split(' — ')[1]}</span>
            </a>
          ))}
          <Doors id="hub" />
        </div>
      </div>

      <div id="growth" className="behind">
        <h3 className="rise">Behind the scenes</h3>
        <p className="behind__intro">
          Every campaign at SALASAR Studio moves through disciplined direction, from concept storyboarding, lighting design and
          on-set cinematography to precision post-production and brand delivery.
        </p>
        <div className="reels">
          {reels
            .filter((r) => r.video_url)
            .slice(0, 6)
            .map((r) => {
              const title = r.title.replace(/^Behind The Scenes\s*[–-]\s*/i, '');
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setPlaying({ url: r.video_url!, title, poster: r.thumbnail_url, native: isVideoFile(r.video_url!) })}
                >
                  <span className="reels__frame arch">
                    <Clip url={r.video_url!} poster={r.thumbnail_url} />
                  </span>
                  <span className="reels__title">{title}</span>
                  {r.description && <span className="reels__text">{r.description}</span>}
                </button>
              );
            })}
        </div>
      </div>

      <Numbers />

      <div id="achievements" className="success">
        <MostWatched achievements={achievements} onPlay={setPlaying} />
      </div>
      {playing && <VideoDialog video={playing} onClose={() => setPlaying(null)} />}
    </section>
  );
}

/** Only figures the studio has published in Admin. Nothing is shown until there are some. */
function Numbers() {
  const { data: metrics } = useStudioMetrics();
  const { data: history } = useStudioMetricHistory();
  const { data: platforms } = useStudioPlatformMetrics();

  const figures = useMemo(() => {
    const used = new Set<string>();
    return CANONICAL_DASHBOARD_METRICS.map((slot) => ({ slot, metric: matchMetricToSlot(metrics, slot, used) })).filter(
      (f): f is { slot: typeof f.slot; metric: NonNullable<typeof f.metric> } => Boolean(f.metric?.value?.trim()),
    );
  }, [metrics]);

  const trends = useMemo(
    () =>
      (['reach', 'views'] as const)
        .map((type) => ({ type, rows: history.filter((h) => h.metric_type === type).slice(-12) }))
        .filter((t) => t.rows.length > 1),
    [history],
  );
  const channels = useMemo(() => [...platforms].sort((a, b) => b.value - a.value), [platforms]);

  if (figures.length === 0 && trends.length === 0 && channels.length === 0) return null;
  return (
    <div id="dashboard" className="numbers">
      <h3 className="rise">Our numbers, growth and reach</h3>
      {figures.length > 0 && (
        <dl className="figures">
          {figures.map(({ slot, metric }, i) => (
            <div key={metric.id} style={{ backgroundImage: `url(/film/box-${i % 6}.webp)` }}>
              <dt>{metric.label.charAt(0) + metric.label.slice(1).toLowerCase()}</dt>
              <dd>
                <b>{metric.value}</b>
                <span>{[slot.shortHint, metric.period].filter(Boolean).join(', ')}</span>
              </dd>
            </div>
          ))}
        </dl>
      )}
      {trends.map(({ type, rows }) => (
        <Stacks
          key={type}
          title={`Monthly ${type}`}
          rows={rows.map((m) => ({
            key: m.id,
            label: new Date(m.period_start).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }),
            value: Number(m.value),
          }))}
        />
      ))}
      {channels.length > 0 && (
        <Trains rows={channels.map((c) => ({ key: c.id, label: `${c.platform} ${c.metric_type}`, value: Number(c.value) }))} />
      )}
    </div>
  );
}

const short = (n: number) => formatCompactCount(n).replace('.0', '');

interface Row {
  key: string;
  label: string;
  value: number;
}

/** The round number (1, 2 or 5 and noughts) that one container should stand for. */
function containerWorth(max: number, most: number) {
  const raw = Math.max(1, max) / most;
  const ten = 10 ** Math.floor(Math.log10(raw));
  return ([1, 2, 5, 10].find((n) => n * ten >= raw * 0.999) ?? 10) * ten;
}

/** Column chart built from containers, two to a layer. A part-full layer is a cut-off container. */
function Stacks({ title, rows }: { title: string; rows: Row[] }) {
  const worth = containerWorth(Math.max(...rows.map((r) => r.value)), 26);
  return (
    <figure className="stacks">
      <h4>{title}</h4>
      <ol>
        {rows.map((r, i) => {
          const boxes = r.value / worth;
          const layers = Math.floor(boxes / 2);
          return (
            <li key={r.key} style={{ '--layers': layers, '--left': boxes - layers * 2, '--box': `url(/film/box-${i % 6}.webp)` } as CSSProperties}>
              <b>{short(r.value)}</b>
              <i className="stacks__top" />
              <i className="stacks__pile" />
              <span>{r.label}</span>
            </li>
          );
        })}
      </ol>
      <figcaption>One container is {short(worth)}</figcaption>
    </figure>
  );
}

/** Row chart built the same way, one line of containers per channel. */
function Trains({ rows }: { rows: Row[] }) {
  const worth = containerWorth(Math.max(...rows.map((r) => r.value)), 12);
  return (
    <figure className="trains">
      <h4>Distribution by channel</h4>
      <ul>
        {rows.map((r, i) => (
          <li key={r.key} style={{ '--n': r.value / worth, '--box': `url(/film/box-${i % 6}.webp)` } as CSSProperties}>
            <span>{r.label}</span>
            <i />
            <b>{short(r.value)}</b>
          </li>
        ))}
      </ul>
      <figcaption>One container is {short(worth)}</figcaption>
    </figure>
  );
}
