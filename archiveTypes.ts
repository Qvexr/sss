export type PhotoCategory = 'DIGICAM' | 'PHONE';

export interface PhotoItem {
  id: string;
  albumId: string;
  category: PhotoCategory;
  title: string;
  /** Lightweight thumbnail URL for fast gallery grid loading */
  thumbnailUrl: string;
  thumbnailStoragePath?: string;
  /** Uncompressed original URL shown inside the full-screen viewer & download link */
  originalUrl: string;
  originalStoragePath?: string;
  width?: number;
  height?: number;
  originalSizeBytes?: number;
  originalMimeType?: string;
  published?: boolean;
  createdBy?: string;
  createdAt: string;
}

export interface Album {
  id: string;
  name: string;
  coverUrl: string;
  coverStoragePath?: string;
  published: boolean;
  digicamCount?: number;
  phoneCount?: number;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
  photos: PhotoItem[];
}

export interface AlbumPhotoCounts {
  digicam: number;
  phone: number;
  total: number;
}

export type AppView = 'home' | 'album' | 'admin';

export interface SiteSettings {
  homeTitle: string;
  musicLabel: string;
  /** Spotify playlist/album/track URL, YouTube playlist/video URL, SoundCloud URL, or direct audio URL */
  musicUrl: string;
  /** Optional vinyl center label image URL */
  vinylCoverUrl?: string;
}

export interface AdminSession {
  authenticated: boolean;
  isAuthorizedAdmin: boolean;
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
}

export type DataSourceMode = 'cloud' | 'local-preview';
