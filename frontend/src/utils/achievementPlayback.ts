import { classifyMediaUrl } from '@/utils/mediaEmbed';
import type { AchievementVideo } from '@/lib/data';

export type ResolvedAchievementPlayback =
  | {
      mode: 'native_r2';
      src: string;
      poster: string | null;
      preservedSourceUrl: string | null;
    }
  | {
      mode: 'social_embed';
      provider: 'instagram' | 'youtube';
      embedSourceUrl: string;
      poster: string | null;
    }
  | {
      mode: 'unavailable';
      reason: string;
      poster: string | null;
    };

const ADMIN_MEDIA_CONTENT_RE = /\/api\/media\/admin\/[^/]+\/content$/i;

function isSafeDirectVideoUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  // Never serve admin-protected endpoints to the public portfolio
  if (ADMIN_MEDIA_CONTENT_RE.test(trimmed)) return null;

  // Strictly guarantee an Instagram/YouTube URL is NEVER fed into HTML5 <video>
  const classified = classifyMediaUrl(trimmed);
  if (classified.kind !== 'direct_video') return null;

  return classified.url;
}

/**
 * Authoritative Container 06 Achievements playback source selection:
 *
 * 1. IF `video_media_id` references a valid published R2 video (`native_video_url` resolved
 *    from `media_assets` with `source_type === 'r2_upload'`, or a verified direct R2/MP4 URL):
 *       -> Render the SALASAR Studio Native Reel Player (no Instagram UI or redirects).
 * 2. ELSE IF the video is a valid official Instagram (or YouTube) embed:
 *       -> Render the existing official embed as a fallback.
 * 3. ELSE:
 *       -> Render an unavailable-media state.
 *
 * Guarantees an Instagram URL is NEVER used as an HTML5 <video> source.
 */
export function resolveAchievementPlayback(
  video: Pick<
    AchievementVideo,
    'video_url' | 'video_media_id' | 'video_source_type' | 'native_video_url' | 'source_video_url' | 'thumbnail_url'
  >,
): ResolvedAchievementPlayback {
  const poster = video.thumbnail_url?.trim() || null;

  // 1. Prefer verified published Cloudflare R2 native MP4 video
  const explicitNativeUrl = isSafeDirectVideoUrl(video.native_video_url);
  if (explicitNativeUrl) {
    return {
      mode: 'native_r2',
      src: explicitNativeUrl,
      poster,
      preservedSourceUrl: video.source_video_url?.trim() || null,
    };
  }

  // Also support direct R2/MP4 URLs stored in `video_url` (e.g., direct public R2 content URL or local MP4)
  if (video.video_source_type === 'r2_upload' || !video.video_media_id) {
    const directFromVideoUrl = isSafeDirectVideoUrl(video.video_url);
    if (directFromVideoUrl) {
      return {
        mode: 'native_r2',
        src: directFromVideoUrl,
        poster,
        preservedSourceUrl: video.source_video_url?.trim() || null,
      };
    }
  }

  // 2. Fallback to valid official Instagram (or YouTube) embed
  const candidateEmbedUrl = video.video_url?.trim() || video.source_video_url?.trim() || '';
  if (candidateEmbedUrl) {
    const classified = classifyMediaUrl(candidateEmbedUrl);
    if (classified.kind === 'instagram_embed') {
      return {
        mode: 'social_embed',
        provider: 'instagram',
        embedSourceUrl: classified.embed.sourceUrl,
        poster,
      };
    }
    if (classified.kind === 'youtube_embed') {
      return {
        mode: 'social_embed',
        provider: 'youtube',
        embedSourceUrl: classified.embed.sourceUrl,
        poster,
      };
    }
  }

  // 3. Unavailable media state
  return {
    mode: 'unavailable',
    reason: 'This achievement video is currently unavailable for playback.',
    poster,
  };
}
