import type {
  AdminOverviewResponse,
  AlbumDetail,
  AlbumSummary,
  AuthStatusResponse,
  Photo,
  PhotoCategory,
  PublicArchiveResponse,
} from './types.ts';

async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('X-Requested-With', 'sugumwah');
  if (init.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, {
    ...init,
    headers,
    credentials: 'include',
  });

  let payload: Record<string, unknown> | null = null;
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    payload = (await res.json()) as Record<string, unknown>;
  }

  if (!res.ok) {
    const message =
      payload && typeof payload.error === 'string'
        ? payload.error
        : `Request failed (${res.status})`;
    throw new Error(message);
  }

  return payload as T;
}

export function fetchPublicArchive(): Promise<PublicArchiveResponse> {
  return apiRequest<PublicArchiveResponse>('/api/public/archive');
}

export function fetchPublicAlbum(slug: string): Promise<AlbumDetail> {
  return apiRequest<AlbumDetail>(`/api/public/albums/${encodeURIComponent(slug)}`);
}

export function fetchAuthStatus(): Promise<AuthStatusResponse> {
  return apiRequest<AuthStatusResponse>('/api/auth/status');
}

export function setupAdminPassword(username: string, password: string): Promise<{ ok: boolean; username: string }> {
  return apiRequest('/api/auth/setup', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
}

export function loginAdmin(username: string, password: string): Promise<{ ok: boolean; username: string }> {
  return apiRequest('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
}

export function logoutAdmin(): Promise<{ ok: boolean }> {
  return apiRequest('/api/auth/logout', { method: 'POST' });
}

export function fetchAdminOverview(): Promise<AdminOverviewResponse> {
  return apiRequest<AdminOverviewResponse>('/api/admin/overview');
}

export function createAlbum(input: {
  title: string;
  coverUrl: string;
  published: boolean;
}): Promise<{ album: AlbumSummary; warning: string | null }> {
  return apiRequest('/api/admin/albums', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateAlbum(
  id: string,
  input: { title?: string; coverUrl?: string; published?: boolean }
): Promise<{ ok: boolean; id: string; slug: string; warning: string | null }> {
  return apiRequest(`/api/admin/albums/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function deleteAlbum(id: string): Promise<{ ok: boolean }> {
  return apiRequest(`/api/admin/albums/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function reorderAlbums(orderedIds: string[]): Promise<{ ok: boolean }> {
  return apiRequest('/api/admin/albums/reorder', {
    method: 'POST',
    body: JSON.stringify({ orderedIds }),
  });
}

export function addPhotos(
  albumId: string,
  input: { category: PhotoCategory; urls: string[]; caption?: string }
): Promise<{ photos: Photo[]; warnings: string[] }> {
  return apiRequest(`/api/admin/albums/${encodeURIComponent(albumId)}/photos`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updatePhoto(
  id: string,
  input: { imageUrl?: string; category?: PhotoCategory; caption?: string }
): Promise<{ ok: boolean; warning: string | null }> {
  return apiRequest(`/api/admin/photos/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function deletePhoto(id: string): Promise<{ ok: boolean }> {
  return apiRequest(`/api/admin/photos/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function reorderPhotos(orderedIds: string[]): Promise<{ ok: boolean }> {
  return apiRequest('/api/admin/photos/reorder', {
    method: 'POST',
    body: JSON.stringify({ orderedIds }),
  });
}

export function updateSpotifyUrl(
  url: string
): Promise<{ ok: boolean; spotifyPlaylistUrl: string; spotifyEmbedUrl: string | null }> {
  return apiRequest('/api/admin/settings/spotify', {
    method: 'PUT',
    body: JSON.stringify({ url }),
  });
}
