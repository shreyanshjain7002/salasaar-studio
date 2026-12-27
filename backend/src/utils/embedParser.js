/**
 * Strict server-side parser, validator, and sanitizer for official
 * Instagram Reel/Post/TV and YouTube video/Short URLs.
 *
 * Security guarantees:
 * - Accepts ONLY HTTPS URLs on official Instagram and YouTube hostnames.
 * - Rejects raw <iframe> HTML, scripts, javascript:/data: schemes, and arbitrary hosts.
 * - Never scrapes external pages or extracts/downloads direct MP4 streams.
 * - Produces normalized official embed URLs compatible with Neon `media_assets` constraints.
 */

const MAX_URL_LENGTH = 2048;
const YOUTUBE_VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const INSTAGRAM_SHORTCODE_RE = /^[A-Za-z0-9_-]{5,40}$/;

const INSTAGRAM_HOSTS = new Set(['instagram.com', 'www.instagram.com']);
const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'www.youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

function containsUnsafeMarkup(value) {
  return /[<>"'`]|javascript:|data:|vbscript:/i.test(value);
}

function parseInstagramUrl(parsedUrl) {
  // Supported paths:
  //   /reel/<shortcode>/
  //   /reels/<shortcode>/
  //   /p/<shortcode>/
  //   /tv/<shortcode>/
  //   /<username>/reel/<shortcode>/
  //   /<username>/p/<shortcode>/
  const segments = parsedUrl.pathname
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);

  let rawKind = null;
  let shortcode = null;
  let username = null;

  if (segments.length >= 2 && /^(reel|reels|p|tv)$/i.test(segments[0])) {
    rawKind = segments[0].toLowerCase();
    shortcode = segments[1];
  } else if (
    segments.length >= 3 &&
    /^[A-Za-z0-9._]+$/.test(segments[0]) &&
    /^(reel|reels|p|tv)$/i.test(segments[1])
  ) {
    username = segments[0];
    rawKind = segments[1].toLowerCase();
    shortcode = segments[2];
  }

  if (!rawKind || !shortcode || !INSTAGRAM_SHORTCODE_RE.test(shortcode)) {
    return {
      valid: false,
      code: 'INVALID_INSTAGRAM_URL',
      message:
        'Unsupported Instagram URL. Paste a valid Instagram Reel, Post, or TV link (for example: https://www.instagram.com/reel/<id>/).',
    };
  }

  const embedKind = rawKind === 'reels' ? 'reel' : rawKind;
  const canonicalSourceUrl = username
    ? `https://www.instagram.com/${username}/${embedKind}/${shortcode}/`
    : `https://www.instagram.com/${embedKind}/${shortcode}/`;
  const embedUrl = `https://www.instagram.com/${embedKind}/${shortcode}/embed/`;
  const aspectRatio = embedKind === 'reel' || embedKind === 'tv' ? '9:16' : '4:5';

  return {
    valid: true,
    data: {
      sourceType: 'instagram_embed',
      provider: 'instagram',
      externalMediaId: shortcode,
      sourceUrl: canonicalSourceUrl,
      embedUrl,
      aspectRatio,
      embedMetadata: {
        embedType: embedKind,
        providerLabel: embedKind === 'reel' ? 'Instagram Reel' : 'Instagram Post',
        officialEmbed: true,
        ...(username ? { authorHandle: username } : {}),
      },
    },
  };
}

function parseYouTubeUrl(parsedUrl) {
  const host = parsedUrl.hostname.toLowerCase();
  const segments = parsedUrl.pathname
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);

  let videoId = null;
  let embedType = 'video';

  if (host === 'youtu.be' || host === 'www.youtu.be') {
    if (segments.length >= 1) {
      videoId = segments[0];
    }
  } else if (segments[0]?.toLowerCase() === 'watch') {
    videoId = parsedUrl.searchParams.get('v')?.trim() || null;
  } else if (segments[0]?.toLowerCase() === 'shorts' && segments.length >= 2) {
    videoId = segments[1];
    embedType = 'short';
  } else if (segments[0]?.toLowerCase() === 'embed' && segments.length >= 2) {
    videoId = segments[1];
  } else if (segments[0]?.toLowerCase() === 'live' && segments.length >= 2) {
    videoId = segments[1];
  }

  if (!videoId || !YOUTUBE_VIDEO_ID_RE.test(videoId)) {
    return {
      valid: false,
      code: 'INVALID_YOUTUBE_URL',
      message:
        'Unsupported YouTube URL. Paste a valid YouTube watch, Shorts, embed, or youtu.be link.',
    };
  }

  const canonicalSourceUrl =
    embedType === 'short'
      ? `https://www.youtube.com/shorts/${videoId}`
      : `https://www.youtube.com/watch?v=${videoId}`;
  const embedUrl = `https://www.youtube-nocookie.com/embed/${videoId}`;
  const aspectRatio = embedType === 'short' ? '9:16' : '16:9';

  return {
    valid: true,
    data: {
      sourceType: 'youtube_embed',
      provider: 'youtube',
      externalMediaId: videoId,
      sourceUrl: canonicalSourceUrl,
      embedUrl,
      aspectRatio,
      embedMetadata: {
        embedType,
        providerLabel: embedType === 'short' ? 'YouTube Short' : 'YouTube Video',
        thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        officialEmbed: true,
      },
    },
  };
}

/**
 * Validates and sanitizes an Instagram or YouTube URL.
 * Returns normalized metadata ready for Neon `public.media_assets` persistence
 * and official responsive iframe rendering.
 */
export function parseAndValidateEmbedUrl(rawInput) {
  if (typeof rawInput !== 'string') {
    return {
      valid: false,
      code: 'INVALID_INPUT',
      message: 'A valid Instagram or YouTube URL string is required.',
    };
  }

  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      valid: false,
      code: 'EMPTY_URL',
      message: 'Please enter an Instagram Reel or YouTube video URL.',
    };
  }

  if (trimmed.length > MAX_URL_LENGTH) {
    return {
      valid: false,
      code: 'URL_TOO_LONG',
      message: 'URL exceeds the maximum allowed length.',
    };
  }

  if (containsUnsafeMarkup(trimmed)) {
    return {
      valid: false,
      code: 'UNSAFE_EMBED_INPUT',
      message:
        'Raw iframe HTML or unsafe URL schemes are not allowed. Paste only the direct Instagram or YouTube HTTPS link.',
    };
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      code: 'MALFORMED_URL',
      message: 'Malformed URL. Paste a complete https:// Instagram or YouTube link.',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      code: 'HTTPS_REQUIRED',
      message: 'Only secure HTTPS Instagram and YouTube URLs are accepted.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (INSTAGRAM_HOSTS.has(host)) {
    return parseInstagramUrl(parsed);
  }
  if (YOUTUBE_HOSTS.has(host)) {
    return parseYouTubeUrl(parsed);
  }

  return {
    valid: false,
    code: 'UNSUPPORTED_PLATFORM',
    message:
      'Only official Instagram Reel/Post and YouTube video URLs are supported for social embeds.',
  };
}
