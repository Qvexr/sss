import type { SiteSettings } from './archiveTypes';

export const SITE_SETTINGS_KEY = 'sugumwah_site_settings_v2';

export const DEFAULT_SPOTIFY_URL =
  'https://open.spotify.com/playlist/37i9dQZF1EJtovd1dCMwBI?si=3KKCceJ_SO6s8TGweBRgXA&utm_source=copy-link&pi=Z0CYBGISTrqVR';

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  homeTitle: 'Our own little museum :>',
  musicLabel: 'spinning our playlist',
  musicUrl: DEFAULT_SPOTIFY_URL,
  vinylCoverUrl: '/cover_sunday_mornings_1797699900420.jpg',
};

export function loadSiteSettings(): SiteSettings {
  if (typeof window === 'undefined') return DEFAULT_SITE_SETTINGS;
  try {
    const raw = window.localStorage.getItem(SITE_SETTINGS_KEY);
    if (!raw) return DEFAULT_SITE_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<SiteSettings>;
    const savedMusicUrl = typeof parsed.musicUrl === 'string' ? parsed.musicUrl.trim() : '';
    return {
      homeTitle: typeof parsed.homeTitle === 'string' ? parsed.homeTitle : DEFAULT_SITE_SETTINGS.homeTitle,
      musicLabel: typeof parsed.musicLabel === 'string' ? parsed.musicLabel : DEFAULT_SITE_SETTINGS.musicLabel,
      musicUrl: savedMusicUrl || DEFAULT_SITE_SETTINGS.musicUrl,
      vinylCoverUrl:
        typeof parsed.vinylCoverUrl === 'string' && parsed.vinylCoverUrl.trim()
          ? parsed.vinylCoverUrl.trim()
          : DEFAULT_SITE_SETTINGS.vinylCoverUrl,
    };
  } catch {
    return DEFAULT_SITE_SETTINGS;
  }
}

export function saveSiteSettings(settings: SiteSettings): { ok: boolean; error?: string } {
  if (typeof window === 'undefined') return { ok: true };
  try {
    window.localStorage.setItem(SITE_SETTINGS_KEY, JSON.stringify(settings));
    return { ok: true };
  } catch {
    return { ok: false, error: 'Could not save settings in browser storage (image may be too large).' };
  }
}

export type MusicEmbed =
  | { kind: 'none' }
  | { kind: 'iframe'; src: string; title: string; height: number }
  | { kind: 'audio'; src: string };

/** Convert a Spotify, YouTube, SoundCloud, or direct audio URL into a safe embed. */
export function parseMusicEmbed(rawUrl: string): MusicEmbed {
  const url = rawUrl.trim();
  if (!url) return { kind: 'none' };

  // Spotify playlist / album / track / artist
  const spotifyMatch = url.match(
    /^https?:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(playlist|album|track|episode|show)\/([a-zA-Z0-9]+)/i
  );
  if (spotifyMatch) {
    const [, type, id] = spotifyMatch;
    return {
      kind: 'iframe',
      src: `https://open.spotify.com/embed/${type}/${id}?utm_source=generator`,
      title: 'Spotify playlist player',
      height: type === 'track' ? 80 : 152,
    };
  }

  // YouTube playlist or video
  const ytListMatch = url.match(/[?&]list=([a-zA-Z0-9_-]+)/);
  if (url.includes('youtube.com') || url.includes('youtu.be')) {
    if (ytListMatch) {
      return {
        kind: 'iframe',
        src: `https://www.youtube.com/embed/videoseries?list=${ytListMatch[1]}`,
        title: 'YouTube playlist player',
        height: 180,
      };
    }
    const ytMatch = url.match(/(?:youtu\.be\/|[?&]v=|youtube\.com\/shorts\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{6,})/i);
    if (ytMatch) {
      return {
        kind: 'iframe',
        src: `https://www.youtube.com/embed/${ytMatch[1]}`,
        title: 'YouTube music player',
        height: 180,
      };
    }
  }

  // SoundCloud URL
  if (/^https?:\/\/(m\.)?soundcloud\.com\//i.test(url)) {
    return {
      kind: 'iframe',
      src: `https://w.soundcloud.com/player/?url=${encodeURIComponent(url)}&color=%23b45ec9&auto_play=false&hide_related=true&show_comments=false&show_user=true&show_reposts=false&show_teaser=false`,
      title: 'SoundCloud player',
      height: 120,
    };
  }

  // Direct audio file (.mp3, .wav, .ogg, .m4a)
  if (/^https?:\/\//i.test(url) && /\.(mp3|wav|ogg|m4a)(\?.*)?$/i.test(url)) {
    return { kind: 'audio', src: url };
  }

  return { kind: 'none' };
}

export function isValidSafeUrlOrData(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  return /^(https?:\/\/|\/|data:image\/)/i.test(trimmed);
}
