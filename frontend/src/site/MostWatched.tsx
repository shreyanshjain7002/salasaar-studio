import type { AchievementVideo } from '@/lib/data';
import { formatCompactCount } from '@/containers/hub/hubConfig';
import { resolveAchievementPlayback } from '@/utils/achievementPlayback';
import type { Playing } from './VideoDialog';

/** The three published client videos with the most views. */
export function MostWatched({
  achievements,
  onPlay,
}: {
  achievements: AchievementVideo[];
  onPlay: (video: Playing) => void;
}) {
  const top = achievements
    .filter((a) => a.is_published === true)
    .map((a) => ({ video: a, playback: resolveAchievementPlayback(a) }))
    .filter(({ playback }) => playback.mode !== 'unavailable')
    .sort((a, b) => b.video.total_views - a.video.total_views)
    .slice(0, 3);
  if (top.length === 0) return null;

  return (
    <div className="top">
      <h3>Our highest-reaching work</h3>
      <ol>
        {top.map(({ video, playback }) => (
          <li key={video.id}>
            <button
              type="button"
              onClick={() =>
                onPlay({
                  url: playback.mode === 'native_r2' ? playback.src : playback.mode === 'social_embed' ? playback.embedSourceUrl : '',
                  title: video.title,
                  poster: video.thumbnail_url,
                  native: playback.mode === 'native_r2',
                })
              }
            >
              <span className="top__views">{formatCompactCount(video.total_views)} <small>views</small></span>
              <span>
                {video.title}
                {(video.client_name || video.campaign_name || video.platform) && (
                  <small>{[video.client_name, video.campaign_name, video.platform].filter(Boolean).join(', ')}</small>
                )}
              </span>
              {video.thumbnail_url && <img src={video.thumbnail_url} alt="" loading="lazy" />}
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
