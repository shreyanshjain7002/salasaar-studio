/**
 * Frontend Instagram & YouTube official embed URL parser & media classifier.
 * Mirrors backend `backend/src/utils/embedParser.js` validation rules.
 *
 * Security & Separation Rules:
 * - Accepts ONLY official HTTPS Instagram Reel/Post/TV and YouTube video/Short URLs.
 * - Rejects raw <iframe> HTML, javascript:/data: URIs, and arbitrary third-party embed domains.
 * - Never downloads or copies Instagram/YouTube videos into Cloudflare R2.
 * - Keeps direct R2 file upload size limits (10 MB images / 100 MB videos) strictly separate from embeds.
 */

export const R2_MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
export const R2_MAX_VIDEO_BYTES = 100 * 1024 * 1024; // 100 MB

export type EmbedSourceType = 'instagram_embed' | 'youtube_embed';
export type EmbedProvider = 'instagram' | 'youtube';
export type EmbedAspectRatio = '16:9' | '9:16' | '4:5' | '1:1';

export interface ParsedSocialEmbed {
  sourceType: EmbedSourceType;
  provider: EmbedProvider;
  externalMediaId: string;
  sourceUrl: string;
  embedUrl: string;
  aspectRatio: EmbedAspectRatio;
  embedMetadata: {
    embedType: string;
    providerLabel: string;
    thumbnailUrl?: string;
    authorHandle?: string;
    officialEmbed: true;
  };
}

export type ParseEmbedResult =
  | { valid: true; data: ParsedSocialEmbed }
  | { valid: false; code: string; message: string };

export type ClassifiedMedia =
  | { kind: 'empty' }
  | { kind: 'instagram_embed'; embed: ParsedSocialEmbed }
  | { kind: 'youtube_embed'; embed: ParsedSocialEmbed }
  | { kind: 'invalid_embed'; reason: string; code: string }
  | { kind: 'direct_video'; url: string };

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

function containsUnsafeMarkup(value: string): boolean {
  return /[<>"'`]|javascript:|data:|vbscript:/i.test(value);
}

export function parseSocialEmbedUrl(rawInput: string | null | undefined): ParseEmbedResult {
  if (typeof rawInput !== 'string') {
    return {
      valid: false,
      code: 'INVALID_INPUT',
      message: 'Please paste a valid Instagram Reel or YouTube video URL.',
    };
  }

  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      valid: false,
      code: 'EMPTY_URL',
      message: 'Please paste an Instagram Reel or YouTube video URL.',
    };
  }

  if (trimmed.length > MAX_URL_LENGTH) {
    return {
      valid: false,
      code: 'URL_TOO_LONG',
      message: 'The URL exceeds the maximum allowed length.',
    };
  }

  if (containsUnsafeMarkup(trimmed)) {
    return {
      valid: false,
      code: 'UNSAFE_EMBED_INPUT',
      message:
        'Raw iframe HTML or unsafe URL schemes are not permitted. Paste only the direct HTTPS Instagram or YouTube link.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      code: 'MALFORMED_URL',
      message: 'Invalid URL format. Paste a complete https:// Instagram or YouTube link.',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      code: 'HTTPS_REQUIRED',
      message: 'Only secure HTTPS Instagram and YouTube URLs are supported.',
    };
  }

  const host = parsed.hostname.toLowerCase();

  if (INSTAGRAM_HOSTS.has(host)) {
    const segments = parsed.pathname
      .split('/')
      .map((s) => s.trim())
      .filter(Boolean);

    let rawKind: string | null = null;
    let shortcode: string | null = null;
    let username: string | null = null;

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
          'Invalid Instagram link. Paste a direct Instagram Reel, Post, or TV URL (e.g. https://www.instagram.com/reel/<id>/).',
      };
    }

    const embedKind = rawKind === 'reels' ? 'reel' : rawKind;
    const canonicalSourceUrl = username
      ? `https://www.instagram.com/${username}/${embedKind}/${shortcode}/`
      : `https://www.instagram.com/${embedKind}/${shortcode}/`;

    return {
      valid: true,
      data: {
        sourceType: 'instagram_embed',
        provider: 'instagram',
        externalMediaId: shortcode,
        sourceUrl: canonicalSourceUrl,
        embedUrl: `https://www.instagram.com/${embedKind}/${shortcode}/embed/`,
        aspectRatio: embedKind === 'reel' || embedKind === 'tv' ? '9:16' : '4:5',
        embedMetadata: {
          embedType: embedKind,
          providerLabel: embedKind === 'reel' ? 'Instagram Reel' : 'Instagram Post',
          officialEmbed: true,
          ...(username ? { authorHandle: username } : {}),
        },
      },
    };
  }

  if (YOUTUBE_HOSTS.has(host)) {
    const segments = parsed.pathname
      .split('/')
      .map((s) => s.trim())
      .filter(Boolean);

    let videoId: string | null = null;
    let embedType: 'video' | 'short' = 'video';

    if (host === 'youtu.be' || host === 'www.youtu.be') {
      if (segments.length >= 1) videoId = segments[0];
    } else if (segments[0]?.toLowerCase() === 'watch') {
      videoId = parsed.searchParams.get('v')?.trim() || null;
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
        message: 'Invalid YouTube link. Paste a valid YouTube watch, Shorts, embed, or youtu.be URL.',
      };
    }

    return {
      valid: true,
      data: {
        sourceType: 'youtube_embed',
        provider: 'youtube',
        externalMediaId: videoId,
        sourceUrl:
          embedType === 'short'
            ? `https://www.youtube.com/shorts/${videoId}`
            : `https://www.youtube.com/watch?v=${videoId}`,
        embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}`,
        aspectRatio: embedType === 'short' ? '9:16' : '16:9',
        embedMetadata: {
          embedType,
          providerLabel: embedType === 'short' ? 'YouTube Short' : 'YouTube Video',
          thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          officialEmbed: true,
        },
      },
    };
  }

  return {
    valid: false,
    code: 'UNSUPPORTED_PLATFORM',
    message: 'Only official Instagram Reel/Post and YouTube video links are supported for embeds.',
  };
}

/**
 * Classifies any media URL stored on a portfolio item into:
 * - Official Instagram embed
 * - Official YouTube embed
 * - Invalid/unsafe social embed (triggers graceful fallback without exposing raw URLs)
 * - Direct local / IndexedDB / R2 video stream
 */
export function classifyMediaUrl(rawUrl: string | null | undefined): ClassifiedMedia {
  if (!rawUrl || !rawUrl.trim()) {
    return { kind: 'empty' };
  }

  const trimmed = rawUrl.trim();

  // Reject raw iframe HTML or unsafe script/data URIs immediately
  if (containsUnsafeMarkup(trimmed)) {
    return {
      kind: 'invalid_embed',
      code: 'UNSAFE_EMBED_INPUT',
      reason: 'Unsupported or unsafe media link. Only verified video files or official Instagram and YouTube embeds can play here.',
    };
  }

  // Local public assets, IndexedDB blobs, and runtime object URLs are direct videos
  if (
    trimmed.startsWith('/') ||
    trimmed.startsWith('idb://') ||
    trimmed.startsWith('blob:')
  ) {
    return { kind: 'direct_video', url: trimmed };
  }

  // Try official social embed parsing first
  const embedAttempt = parseSocialEmbedUrl(trimmed);
  if (embedAttempt.valid) {
    return embedAttempt.data.sourceType === 'instagram_embed'
      ? { kind: 'instagram_embed', embed: embedAttempt.data }
      : { kind: 'youtube_embed', embed: embedAttempt.data };
  }

  // If the URL targets Instagram/YouTube (even over http://) or fails syntax, treat as invalid embed
  if (
    /instagram\.com|youtube\.com|youtu\.be|youtube-nocookie\.com/i.test(trimmed) ||
    !/^https?:\/\//i.test(trimmed)
  ) {
    return {
      kind: 'invalid_embed',
      code: embedAttempt.code,
      reason: embedAttempt.message,
    };
  }

  // Direct external video files (Cloudflare R2 public CDN URLs or authorized public/admin backend delivery streams)
  if (
    /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(trimmed) ||
    /\.r2\.dev\//i.test(trimmed) ||
    /\/api\/media\/(?:admin\/)?[^/]+\/content$/i.test(trimmed)
  ) {
    return { kind: 'direct_video', url: trimmed };
  }

  // Any other arbitrary non-video third-party URL is rejected as unsupported embed (no arbitrary iframe loading)
  return {
    kind: 'invalid_embed',
    code: 'UNSUPPORTED_PLATFORM',
    reason:
      'This link is not a supported Instagram Reel, YouTube video, or direct video file.',
  };
}

export function getEmbedPreviewThumbnail(rawUrl: string | null | undefined): string | null {
  const classified = classifyMediaUrl(rawUrl);
  if (classified.kind === 'youtube_embed') {
    return classified.embed.embedMetadata.thumbnailUrl ?? null;
  }
  return null;
}

const ALLOWED_DIRECT_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

export function validateDirectUploadFile(file: File): { valid: true } | { valid: false; message: string } {
  const mime = (file.type || '').toLowerCase();
  const ext = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
  const isImage =
    ALLOWED_DIRECT_IMAGE_MIMES.has(mime) || /\.(jpe?g|png|webp|gif)$/i.test(ext);
  const isMp4Video = mime === 'video/mp4' || ext === '.mp4';

  if (!isImage && !isMp4Video) {
    return {
      valid: false,
      message:
        'Only JPEG, PNG, WebP, GIF images (max 10 MB) and MP4 videos (max 100 MB) are supported for direct uploads.',
    };
  }

  if (isImage && file.size > R2_MAX_IMAGE_BYTES) {
    return {
      valid: false,
      message: 'Image exceeds the 10 MB maximum upload size limit.',
    };
  }
  if (isMp4Video && file.size > R2_MAX_VIDEO_BYTES) {
    return {
      valid: false,
      message:
        'MP4 video exceeds the 100 MB maximum upload size limit. For larger videos, paste an official Instagram Reel or YouTube URL instead.',
    };
  }
  return { valid: true };
}
