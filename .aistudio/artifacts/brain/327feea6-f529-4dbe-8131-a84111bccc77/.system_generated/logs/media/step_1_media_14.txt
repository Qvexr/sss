export type PhotoCategory = 'DIGICAM' | 'PHONE';

export interface AlbumSummary {
  id: string;
  slug: string;
  title: string;
  coverUrl: string;
  published: boolean;
  sortOrder: number;
  digicamCount: number;
  phoneCount: number;
  photoCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Photo {
  id: string;
  albumId: string;
  category: PhotoCategory;
  imageUrl: string;
  caption: string;
  sortOrder: number;
  createdAt: string;
}

export interface AlbumDetail extends AlbumSummary {
  photos: Photo[];
}

export interface PublicArchiveResponse {
  albums: AlbumSummary[];
  spotifyPlaylistUrl: string;
  spotifyEmbedUrl: string | null;
}

export interface AdminOverviewResponse {
  albums: AlbumSummary[];
  photos: Photo[];
  spotifyPlaylistUrl: string;
  spotifyEmbedUrl: string | null;
}

export interface AuthStatusResponse {
  authenticated: boolean;
  username: string;
  expectedUsername: string;
  configured: boolean;
  needsSetup: boolean;
}

export interface UrlValidationResult {
  valid: boolean;
  normalizedUrl: string;
  directLikely: boolean;
  warning: string | null;
  error: string | null;
}

export interface SpotifyValidationResult {
  valid: boolean;
  playlistId: string | null;
  canonicalUrl: string;
  embedUrl: string | null;
  error: string | null;
}
