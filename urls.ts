import type { SpotifyValidationResult, UrlValidationResult } from './types.ts';

const DIRECT_IMAGE_EXT_RE = /\.(avif|bmp|gif|jpe?g|png|svg|webp)(\?.*)?$/i;
const SPOTIFY_ID_RE = /^[A-Za-z0-9]{15,30}$/;
const SAFE_DATA_IMAGE_RE = /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
export const MAX_CHAT_IMAGE_DATA_URL_LENGTH = 480_000;

function checkNonDirectHost(parsed: URL): string | null {
  const host = parsed.hostname.toLowerCase();
  const path = parsed.pathname.toLowerCase();

  if (host === 'drive.google.com' || host === 'docs.google.com') {
    if (path.includes('/file/d/') || path.includes('/open') || path.includes('/drive/')) {
      return 'Google Drive share link is a viewer page, not a direct image file. It often fails to load in <img> tags.';
    }
  }

  if (host === 'photos.google.com' || host === 'photos.app.goo.gl') {
    return 'Google Photos share links point to a web page, not a direct image file, and cannot be embedded reliably.';
  }

  if (host === 'www.dropbox.com' || host === 'dropbox.com') {
    const raw = parsed.searchParams.get('raw');
    if (raw !== '1') {
      return 'Dropbox share link points to a preview page unless it ends with raw=1.';
    }
  }

  if (host === 'imgur.com' || host === 'www.imgur.com' || host === 'm.imgur.com') {
    return 'Imgur page links are HTML pages, not direct images. Use the direct i.imgur.com/<id>.jpg URL instead.';
  }

  if (host === 'github.com' && path.includes('/blob/')) {
    return 'GitHub /blob/ links show an HTML page. Use raw.githubusercontent.com or append ?raw=1.';
  }

  if (host === 'www.instagram.com' || host === 'instagram.com') {
    return 'Instagram post URLs are web pages and block direct image embedding.';
  }

  if (host === 'www.pinterest.com' || host === 'pinterest.com' || host === 'pin.it') {
    return 'Pinterest pin URLs are web pages, not direct image files.';
  }

  if (host === 'www.icloud.com' || host === 'icloud.com') {
    return 'iCloud share links are web pages, not direct image files.';
  }

  if (host === 'onedrive.live.com' || host === '1drv.ms') {
    return 'OneDrive share links point to a viewer page, not a direct image file.';
  }

  if (host === 'www.flickr.com' || host === 'flickr.com') {
    return 'Flickr photo page links are HTML pages. Use the direct staticflickr.com image URL.';
  }

  return null;
}

export function validateImageUrl(raw: string): UrlValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      valid: false,
      normalizedUrl: '',
      directLikely: false,
      warning: null,
      error: 'URL is required.',
    };
  }

  if (/\s/.test(trimmed)) {
    return {
      valid: false,
      normalizedUrl: trimmed,
      directLikely: false,
      warning: null,
      error: 'URL cannot contain spaces.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      normalizedUrl: trimmed,
      directLikely: false,
      warning: null,
      error: 'Enter a complete URL starting with https:// or http://.',
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      valid: false,
      normalizedUrl: trimmed,
      directLikely: false,
      warning: null,
      error: 'Only http:// and https:// URLs are allowed.',
    };
  }

  const hostWarning = checkNonDirectHost(parsed);
  if (hostWarning) {
    return {
      valid: true,
      normalizedUrl: parsed.toString(),
      directLikely: false,
      warning: hostWarning,
      error: null,
    };
  }

  const hasImageExt = DIRECT_IMAGE_EXT_RE.test(parsed.pathname + parsed.search);
  const warning = hasImageExt
    ? null
    : 'URL does not end with a common image extension (.jpg, .png, .webp, .gif). Confirm it returns raw image bytes.';

  return {
    valid: true,
    normalizedUrl: parsed.toString(),
    directLikely: hasImageExt,
    warning,
    error: null,
  };
}

export function isSafeHttpUrl(raw: string): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isSafeChatImageUrl(raw: string): boolean {
  if (!raw) return false;
  if (raw.startsWith('data:')) {
    return raw.length <= MAX_CHAT_IMAGE_DATA_URL_LENGTH && SAFE_DATA_IMAGE_RE.test(raw);
  }
  return isSafeHttpUrl(raw);
}

export function parseBulkUrls(input: string): string[] {
  return input
    .split(/[\r\n,]+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

export function parseSpotifyPlaylistUrl(raw: string): SpotifyValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      valid: true,
      playlistId: null,
      canonicalUrl: '',
      embedUrl: null,
      error: null,
    };
  }

  let playlistId: string | null = null;

  if (trimmed.startsWith('spotify:playlist:')) {
    const candidate = trimmed.slice('spotify:playlist:'.length).split('?')[0].trim();
    if (SPOTIFY_ID_RE.test(candidate)) {
      playlistId = candidate;
    }
  } else {
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      return {
        valid: false,
        playlistId: null,
        canonicalUrl: trimmed,
        embedUrl: null,
        error: 'Enter a valid Spotify playlist URL (e.g. https://open.spotify.com/playlist/...).',
      };
    }

    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return {
        valid: false,
        playlistId: null,
        canonicalUrl: trimmed,
        embedUrl: null,
        error: 'Only https://open.spotify.com/playlist/... links are supported.',
      };
    }

    const host = parsed.hostname.toLowerCase();
    if (host !== 'open.spotify.com' && host !== 'play.spotify.com') {
      return {
        valid: false,
        playlistId: null,
        canonicalUrl: trimmed,
        embedUrl: null,
        error: 'URL must be from open.spotify.com.',
      };
    }

    const parts = parsed.pathname.split('/').filter(Boolean);
    const playlistIdx = parts.indexOf('playlist');
    if (playlistIdx !== -1 && parts[playlistIdx + 1]) {
      const candidate = parts[playlistIdx + 1];
      if (SPOTIFY_ID_RE.test(candidate)) {
        playlistId = candidate;
      }
    }
  }

  if (!playlistId) {
    return {
      valid: false,
      playlistId: null,
      canonicalUrl: trimmed,
      embedUrl: null,
      error: 'Could not find a valid Spotify playlist ID in that URL.',
    };
  }

  return {
    valid: true,
    playlistId,
    canonicalUrl: `https://open.spotify.com/playlist/${playlistId}`,
    embedUrl: `https://open.spotify.com/embed/playlist/${playlistId}?utm_source=generator`,
    error: null,
  };
}

export function slugifyTitle(title: string): string {
  const base = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'album';
}
