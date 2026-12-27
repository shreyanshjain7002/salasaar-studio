import { useEffect, useMemo, useRef, useState } from 'react';
import {
  useAchievementVideos,
  useStudioMetricHistory,
  useStudioMetrics,
  useStudioPlatformMetrics,
  useStudioReels,
} from '@/lib/data';
import {
  CANONICAL_DASHBOARD_METRICS,
  formatCompactCount,
  matchMetricToSlot,
} from '@/containers/hub/hubConfig';
import { classifyMediaUrl } from '@/utils/mediaEmbed';
import { MostWatched } from './MostWatched';
import { prefersReducedMotion } from './scroll';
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

export function Behind() {
  const { data: reels } = useStudioReels();
  const { data: achievements } = useAchievementVideos();
  const [playing, setPlaying] = useState<Playing | null>(null);

  return (
    <section id="behind" className="behind">
      <h2 className="rise">Behind the scenes</h2>
      <div className="reels">
        {reels
          .filter((r) => r.video_url)
          .slice(0, 3)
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
              </button>
            );
          })}
      </div>

      <Numbers />

      <MostWatched achievements={achievements} onPlay={setPlaying} />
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
    return CANONICAL_DASHBOARD_METRICS.map((slot) => matchMetricToSlot(metrics, slot, used)).filter(
      (m): m is NonNullable<typeof m> => Boolean(m?.value?.trim()),
    );
  }, [metrics]);

  const months = useMemo(() => {
    const views = history.filter((h) => h.metric_type === 'views');
    return (views.length > 0 ? views : history.filter((h) => h.metric_type === 'reach')).slice(-12);
  }, [history]);

  const channels = useMemo(() => [...platforms].sort((a, b) => b.value - a.value).slice(0, 6), [platforms]);

  return (
    <>
      {figures.length > 0 && (
        <dl className="figures">
          {figures.map((m) => (
            <div key={m.id}>
              <dt>{m.label.charAt(0) + m.label.slice(1).toLowerCase()}</dt>
              <dd>
                {m.value}
                {m.unit && <small> {m.unit}</small>}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {(months.length > 1 || channels.length > 0) && (
        <div className="bars">
          {months.length > 1 && (
            <Bars
              title={months[0].metric_type === 'views' ? 'Views by month' : 'Reach by month'}
              rows={months.map((m) => ({
                key: m.id,
                label: new Date(m.period_start).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }),
                value: m.value,
              }))}
            />
          )}
          {channels.length > 0 && (
            <Bars
              title="By channel"
              rows={channels.map((c) => ({ key: c.id, label: `${c.platform} ${c.metric_type}`, value: c.value }))}
            />
          )}
        </div>
      )}
    </>
  );
}

function Bars({ title, rows }: { title: string; rows: { key: string; label: string; value: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div>
      <h3>{title}</h3>
      <ul>
        {rows.map((r) => (
          <li key={r.key}>
            <span>{r.label}</span>
            <i style={{ width: `${(r.value / max) * 100}%` }} />
            <b>{formatCompactCount(r.value)}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}
