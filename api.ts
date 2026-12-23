import type {
  AdminOverviewResponse,
  AdminStudioResponse,
  AlbumDetail,
  AlbumSummary,
  AuthStatusResponse,
  ChatAuthStatusResponse,
  ChatMessage,
  ChatSyncResponse,
  ChatUsername,
  DiaryEntry,
  Photo,
  PhotoCategory,
  PublicArchiveResponse,
  PublicStudioResponse,
  StudioAsset,
  StudioAssetKind,
  StudioConfig,
  StudioElement,
  StudioPreset,
  StudioScope,
  StudioScopeRecord,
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

/* ---- Existing Public Archive & Admin APIs (unchanged) ---- */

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

/* ---- Diary APIs ---- */

export function fetchDiaryEntries(): Promise<{ entries: DiaryEntry[] }> {
  return apiRequest<{ entries: DiaryEntry[] }>('/api/diary');
}

export function createDiaryEntry(input: {
  title: string;
  entryDate: string;
  content: string;
  pages: string[];
}): Promise<{ entry: DiaryEntry }> {
  return apiRequest<{ entry: DiaryEntry }>('/api/diary', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateDiaryEntry(
  id: string,
  input: { title?: string; entryDate?: string; content?: string; pages?: string[] }
): Promise<{ entry: DiaryEntry }> {
  return apiRequest<{ entry: DiaryEntry }>(`/api/diary/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export function deleteDiaryEntry(id: string): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>(`/api/diary/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

/* ---- Private Messaging APIs (sugupa & suguma only) ---- */

export function fetchChatAuthStatus(): Promise<ChatAuthStatusResponse> {
  return apiRequest<ChatAuthStatusResponse>('/api/chat/auth/status');
}

export function setupChatPassword(
  username: ChatUsername,
  password: string
): Promise<{ ok: boolean; username: ChatUsername }> {
  return apiRequest('/api/chat/auth/setup', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
}

export function loginChat(
  username: ChatUsername,
  password: string
): Promise<{ ok: boolean; username: ChatUsername }> {
  return apiRequest('/api/chat/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
}

export function logoutChat(): Promise<{ ok: boolean }> {
  return apiRequest('/api/chat/auth/logout', { method: 'POST' });
}

export function syncChat(): Promise<ChatSyncResponse> {
  return apiRequest<ChatSyncResponse>('/api/chat/sync');
}

export function sendChatMessage(input: {
  body: string;
  imageUrl?: string;
}): Promise<{ message: ChatMessage }> {
  return apiRequest<{ message: ChatMessage }>('/api/chat/messages', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function markChatRead(): Promise<{ ok: boolean; readAt: string }> {
  return apiRequest<{ ok: boolean; readAt: string }>('/api/chat/read', {
    method: 'POST',
  });
}

export function deleteChatMessage(id: string): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>(`/api/chat/messages/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

/* ---- Website Studio APIs ---- */

export function fetchPublicStudio(): Promise<PublicStudioResponse> {
  return apiRequest<PublicStudioResponse>('/api/public/studio');
}

export function fetchAdminStudio(): Promise<AdminStudioResponse> {
  return apiRequest<AdminStudioResponse>('/api/admin/studio');
}

export function saveStudioDraft(
  scope: StudioScope,
  config: StudioConfig
): Promise<{ record: StudioScopeRecord }> {
  return apiRequest<{ record: StudioScopeRecord }>(
    `/api/admin/studio/${encodeURIComponent(scope)}/draft`,
    {
      method: 'PUT',
      body: JSON.stringify({ config }),
    }
  );
}

export function publishStudioScope(
  scope: StudioScope,
  config?: StudioConfig,
  label?: string
): Promise<{ record: StudioScopeRecord }> {
  return apiRequest<{ record: StudioScopeRecord }>(
    `/api/admin/studio/${encodeURIComponent(scope)}/publish`,
    {
      method: 'POST',
      body: JSON.stringify({ config, label }),
    }
  );
}

export function revertStudioScope(
  scope: StudioScope
): Promise<{ record: StudioScopeRecord }> {
  return apiRequest<{ record: StudioScopeRecord }>(
    `/api/admin/studio/${encodeURIComponent(scope)}/revert`,
    {
      method: 'POST',
    }
  );
}

export function uploadStudioAsset(input: {
  name: string;
  kind: StudioAssetKind;
  mimeType: string;
  folder?: string;
  tags?: string;
  dataBase64: string;
}): Promise<{ asset: StudioAsset }> {
  return apiRequest<{ asset: StudioAsset }>('/api/admin/studio/assets', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateStudioAsset(
  id: string,
  input: { name?: string; folder?: string; tags?: string; favorite?: boolean }
): Promise<{ asset: StudioAsset }> {
  return apiRequest<{ asset: StudioAsset }>(
    `/api/admin/studio/assets/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(input),
    }
  );
}

export function deleteStudioAsset(id: string): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>(
    `/api/admin/studio/assets/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    }
  );
}

export function saveStudioPreset(input: {
  name: string;
  folder?: string;
  element: StudioElement;
}): Promise<{ preset: StudioPreset }> {
  return apiRequest<{ preset: StudioPreset }>('/api/admin/studio/presets', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function deleteStudioPreset(id: string): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>(
    `/api/admin/studio/presets/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    }
  );
}
