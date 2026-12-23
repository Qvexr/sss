import type {
  AlbumSummary,
  ChatMessage,
  ChatUsername,
  DiaryEntry,
  Photo,
  PhotoCategory,
  StudioAsset,
  StudioAssetKind,
  StudioConfig,
  StudioPreset,
  StudioRevision,
  StudioScope,
  StudioScopeRecord,
} from './types.ts';
import {
  isSafeChatImageUrl,
  parseSpotifyPlaylistUrl,
  slugifyTitle,
  validateImageUrl,
} from './urls.ts';
import {
  ALLOWED_FONT_MIMES,
  ALLOWED_IMAGE_MIMES,
  MAX_STUDIO_ASSET_BYTES,
  STUDIO_SCOPES,
  createEmptyStudioConfig,
  isStudioScope,
  sanitizeStudioConfig,
  sanitizeStudioElement,
  sanitizeUploadedSvg,
} from './studioSanitize.ts';

function parseStoredStudioConfig(raw: unknown): StudioConfig {
  try {
    return sanitizeStudioConfig(JSON.parse(String(raw ?? '{}')));
  } catch {
    return createEmptyStudioConfig();
  }
}

function mapStudioScopeRow(scope: StudioScope, row: Record<string, unknown> | undefined): StudioScopeRecord {
  if (!row) {
    return {
      scope,
      draft: createEmptyStudioConfig(),
      published: createEmptyStudioConfig(),
      hasPreviousPublished: false,
      draftUpdatedAt: '',
      publishedAt: null,
      publishedVersion: 0,
    };
  }
  return {
    scope,
    draft: parseStoredStudioConfig(row.draft_json),
    published: parseStoredStudioConfig(row.published_json),
    hasPreviousPublished: Boolean(row.previous_published_json),
    draftUpdatedAt: String(row.draft_updated_at ?? ''),
    publishedAt: row.published_at ? String(row.published_at) : null,
    publishedVersion: Number(row.published_version ?? 0),
  };
}

function mapStudioAssetRow(row: Record<string, unknown>): StudioAsset {
  const id = String(row.id);
  const kind: StudioAssetKind = row.kind === 'font' ? 'font' : 'image';
  return {
    id,
    name: String(row.name ?? ''),
    kind,
    mimeType: String(row.mime_type ?? 'application/octet-stream'),
    folder: String(row.folder ?? 'General'),
    tags: String(row.tags ?? ''),
    favorite: Number(row.favorite) === 1,
    byteSize: Number(row.byte_size ?? 0),
    url: `/api/public/studio/assets/${encodeURIComponent(id)}`,
    createdAt: String(row.created_at ?? ''),
  };
}

function mapStudioPresetRow(row: Record<string, unknown>): StudioPreset | null {
  try {
    const parsed = sanitizeStudioElement(JSON.parse(String(row.preset_json ?? '{}')));
    if (!parsed) return null;
    return {
      id: String(row.id),
      name: String(row.name ?? 'Preset'),
      folder: String(row.folder ?? 'Saved'),
      element: parsed,
      createdAt: String(row.created_at ?? ''),
    };
  } catch {
    return null;
  }
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64.replace(/\s+/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function detectFontMimeFromHeader(bytes: Uint8Array, rawName: string): string | null {
  if (bytes.length < 4) return null;
  const sig = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  const ext = rawName.toLowerCase().split('.').pop() || '';
  if (sig === 'wOF2') return 'font/woff2';
  if (sig === 'wOFF') return 'font/woff';
  if (sig === 'OTTO') return 'font/otf';
  if (
    (bytes[0] === 0x00 && bytes[1] === 0x01 && bytes[2] === 0x00 && bytes[3] === 0x00) ||
    sig === 'true' ||
    sig === 'typ1'
  ) {
    return ext === 'otf' ? 'font/otf' : 'font/ttf';
  }
  return null;
}

function normalizeImageMime(rawMime: string, rawName: string): string | null {
  const clean = rawMime.trim().toLowerCase();
  if (clean === 'image/jpg') return 'image/jpeg';
  if (ALLOWED_IMAGE_MIMES.has(clean)) return clean;
  const ext = rawName.toLowerCase().split('.').pop() || '';
  if (ext === 'png') return 'image/png';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'gif') return 'image/gif';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'svg') return 'image/svg+xml';
  return null;
}

interface D1Result<T = Record<string, unknown>> {
  results: T[];
  success: boolean;
  meta: { changes?: number };
}

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run(): Promise<D1Result>;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch(statements: D1PreparedStatement[]): Promise<D1Result[]>;
}

interface AssetsBinding {
  fetch(request: Request): Promise<Response>;
}

export interface Env {
  DB: D1Database;
  ASSETS: AssetsBinding;
  ADMIN_PASSWORD?: string;
  ADMIN_USERNAME?: string;
  MESSAGING_PASSWORD?: string;
  MESSAGING_PASSWORD_HASH?: string;
  SESSION_SECRET?: string;
}

const COOKIE_NAME = 'sugumwah_session';
const CHAT_COOKIE_NAME = 'sugumwah_chat_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const CHAT_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const ONLINE_WINDOW_MS = 45 * 1000;
const PBKDF2_ITERATIONS = 100_000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isChatUsername(val: unknown): val is ChatUsername {
  return val === 'sugupa' || val === 'suguma';
}

function getPartnerUsername(me: ChatUsername): ChatUsername {
  return me === 'sugupa' ? 'suguma' : 'sugupa';
}

function jsonResponse(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    ...(extraHeaders || {}),
  });
  return new Response(JSON.stringify(data), { status, headers });
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function sha256Bytes(value: string): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return new Uint8Array(digest);
}

async function sha256Hex(value: string): Promise<string> {
  return bytesToHex(await sha256Bytes(value));
}

async function timingSafeEqualString(a: string, b: string): Promise<boolean> {
  const aHash = await sha256Bytes(a);
  const bHash = await sha256Bytes(b);
  let diff = aHash.length ^ bHash.length;
  for (let i = 0; i < aHash.length; i += 1) {
    diff |= aHash[i] ^ bHash[i];
  }
  return diff === 0;
}

async function derivePbkdf2Hex(password: string, saltHex: string, iterations: number): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const saltBytes = hexToBytes(saltHex);
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: saltBytes.buffer as ArrayBuffer,
      iterations,
    },
    key,
    256
  );
  return bytesToHex(new Uint8Array(bits));
}

interface ParsedPbkdf2Hash {
  iterations: number;
  saltHex: string;
  hashHex: string;
}

function parsePbkdf2EnvHash(raw: string): ParsedPbkdf2Hash | null {
  const parts = raw.trim().split('$');
  if (parts.length !== 4 || parts[0].toLowerCase() !== 'pbkdf2-sha256') return null;
  const iterations = Number(parts[1]);
  const saltHex = parts[2].toLowerCase();
  const hashHex = parts[3].toLowerCase();
  if (!Number.isInteger(iterations) || iterations < 10_000 || iterations > 100_000) return null;
  if (!/^[0-9a-f]{16,128}$/.test(saltHex) || saltHex.length % 2 !== 0) return null;
  if (!/^[0-9a-f]{64}$/.test(hashHex)) return null;
  return { iterations, saltHex, hashHex };
}

/**
 * Ensures MESSAGING_PASSWORD is stored solely as a salted PBKDF2-SHA256 hash in D1 messaging_auth.
 * Re-salts and re-hashes automatically if the Worker secret is rotated.
 */
async function syncEnvMessagingAuthHash(
  env: Env,
  envPassword: string
): Promise<{
  password_hash: string;
  password_salt: string;
  iterations: number;
}> {
  const stored = await env.DB.prepare(
    'SELECT password_hash, password_salt, iterations FROM messaging_auth WHERE id = 1'
  ).first<{
    password_hash: string;
    password_salt: string;
    iterations: number;
  }>();
  if (stored) {
    const checkHash = await derivePbkdf2Hex(envPassword, stored.password_salt, stored.iterations);
    if (await timingSafeEqualString(checkHash, stored.password_hash)) {
      return stored;
    }
  }
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const saltHex = bytesToHex(saltBytes);
  const hashHex = await derivePbkdf2Hex(envPassword, saltHex, PBKDF2_ITERATIONS);
  await env.DB.prepare(
    `INSERT INTO messaging_auth (id, password_hash, password_salt, iterations, created_at)
     VALUES (1, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       password_hash = excluded.password_hash,
       password_salt = excluded.password_salt,
       iterations = excluded.iterations,
       created_at = excluded.created_at`
  )
    .bind(hashHex, saltHex, PBKDF2_ITERATIONS, new Date().toISOString())
    .run();
  return {
    password_hash: hashHex,
    password_salt: saltHex,
    iterations: PBKDF2_ITERATIONS,
  };
}

function parseCookies(cookieHeader: string | null): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

function buildCookie(name: string, token: string, maxAgeSeconds: number): string {
  return `${name}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${maxAgeSeconds}`;
}

function buildClearCookie(name: string): string {
  return `${name}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0`;
}

function checkCsrf(request: Request): Response | null {
  if (request.headers.get('X-Requested-With') !== 'sugumwah') {
    return jsonResponse({ error: 'Missing required request header.' }, 403);
  }
  const origin = request.headers.get('Origin');
  if (origin) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      const requestHost = (request.headers.get('X-Forwarded-Host') || new URL(request.url).host)
        .split(',')[0]
        .trim()
        .toLowerCase();
      if (requestHost && originHost !== requestHost) {
        return jsonResponse({ error: 'Cross-origin request rejected.' }, 403);
      }
    } catch {
      return jsonResponse({ error: 'Invalid Origin header.' }, 403);
    }
  }
  return null;
}

async function readJsonBody(request: Request): Promise<Record<string, unknown>> {
  try {
    const data = await request.json();
    return typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

async function getSessionUser(request: Request, env: Env): Promise<string | null> {
  const cookies = parseCookies(request.headers.get('Cookie'));
  const rawToken = cookies[COOKIE_NAME];
  if (!rawToken || rawToken.length < 20) return null;
  const tokenHash = await sha256Hex(rawToken);
  const row = await env.DB.prepare('SELECT username, expires_at FROM sessions WHERE token_hash = ?')
    .bind(tokenHash)
    .first<{ username: string; expires_at: number }>();
  if (!row) return null;
  if (Number(row.expires_at) <= Date.now()) {
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
    return null;
  }
  return row.username;
}

async function createSession(env: Env, username: string): Promise<string> {
  const now = Date.now();
  await env.DB.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now).run();
  const rawTokenBytes = new Uint8Array(32);
  crypto.getRandomValues(rawTokenBytes);
  const rawToken = bytesToBase64Url(rawTokenBytes);
  const tokenHash = await sha256Hex(rawToken);
  await env.DB.prepare(
    'INSERT INTO sessions (token_hash, username, expires_at, created_at) VALUES (?, ?, ?, ?)'
  )
    .bind(tokenHash, username, now + SESSION_TTL_MS, new Date(now).toISOString())
    .run();
  return rawToken;
}

async function getChatSessionUser(request: Request, env: Env): Promise<ChatUsername | null> {
  const cookies = parseCookies(request.headers.get('Cookie'));
  const rawToken = cookies[CHAT_COOKIE_NAME];
  if (!rawToken || rawToken.length < 20) return null;
  const tokenHash = await sha256Hex(rawToken);
  const row = await env.DB.prepare(
    'SELECT username, expires_at FROM chat_sessions WHERE token_hash = ?'
  )
    .bind(tokenHash)
    .first<{ username: string; expires_at: number }>();
  if (!row || !isChatUsername(row.username)) return null;
  if (Number(row.expires_at) <= Date.now()) {
    await env.DB.prepare('DELETE FROM chat_sessions WHERE token_hash = ?').bind(tokenHash).run();
    return null;
  }
  return row.username;
}

async function createChatSession(env: Env, username: ChatUsername): Promise<string> {
  const now = Date.now();
  await env.DB.prepare('DELETE FROM chat_sessions WHERE expires_at <= ?').bind(now).run();
  const rawTokenBytes = new Uint8Array(32);
  crypto.getRandomValues(rawTokenBytes);
  const rawToken = bytesToBase64Url(rawTokenBytes);
  const tokenHash = await sha256Hex(rawToken);
  await env.DB.prepare(
    'INSERT INTO chat_sessions (token_hash, username, expires_at, created_at) VALUES (?, ?, ?, ?)'
  )
    .bind(tokenHash, username, now + CHAT_SESSION_TTL_MS, new Date(now).toISOString())
    .run();
  return rawToken;
}

async function touchChatPresence(env: Env, username: ChatUsername): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO chat_presence (username, last_seen_at)
     VALUES (?, ?)
     ON CONFLICT(username) DO UPDATE SET last_seen_at = excluded.last_seen_at`
  )
    .bind(username, new Date().toISOString())
    .run();
}

async function clearChatPresence(env: Env, username: ChatUsername): Promise<void> {
  const past = new Date(Date.now() - ONLINE_WINDOW_MS - 5000).toISOString();
  await env.DB.prepare(
    `INSERT INTO chat_presence (username, last_seen_at)
     VALUES (?, ?)
     ON CONFLICT(username) DO UPDATE SET last_seen_at = excluded.last_seen_at`
  )
    .bind(username, past)
    .run();
}

function mapAlbumRow(row: Record<string, unknown>): AlbumSummary {
  const digicamCount = Number(row.digicam_count ?? 0);
  const phoneCount = Number(row.phone_count ?? 0);
  return {
    id: String(row.id),
    slug: String(row.slug),
    title: String(row.title),
    coverUrl: String(row.cover_url ?? ''),
    published: Number(row.published) === 1,
    sortOrder: Number(row.sort_order ?? 0),
    digicamCount,
    phoneCount,
    photoCount: digicamCount + phoneCount,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapPhotoRow(row: Record<string, unknown>): Photo {
  return {
    id: String(row.id),
    albumId: String(row.album_id),
    category: row.category === 'PHONE' ? 'PHONE' : 'DIGICAM',
    imageUrl: String(row.image_url),
    caption: String(row.caption ?? ''),
    sortOrder: Number(row.sort_order ?? 0),
    createdAt: String(row.created_at),
  };
}

function mapDiaryRow(row: Record<string, unknown>): DiaryEntry {
  let pages: string[] = [];
  try {
    const parsed = JSON.parse(String(row.pages_json ?? '[]'));
    if (Array.isArray(parsed)) {
      pages = parsed.filter((p): p is string => typeof p === 'string');
    }
  } catch {
    pages = [];
  }
  return {
    id: String(row.id),
    title: String(row.title ?? 'Untitled'),
    entryDate: String(row.entry_date ?? ''),
    content: String(row.content ?? ''),
    pages,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapChatMessageRow(row: Record<string, unknown>): ChatMessage {
  return {
    id: String(row.id),
    sender: row.sender === 'sugupa' ? 'sugupa' : 'suguma',
    recipient: row.recipient === 'sugupa' ? 'sugupa' : 'suguma',
    body: String(row.body ?? ''),
    imageUrl: String(row.image_url ?? ''),
    createdAt: String(row.created_at),
    readAt: row.read_at ? String(row.read_at) : null,
    deletedAt: row.deleted_at ? String(row.deleted_at) : null,
  };
}

function sanitizeDiaryPages(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((p): p is string => typeof p === 'string')
    .slice(0, 100)
    .map((p) => p.slice(0, 2000));
}

async function getSpotifySetting(
  env: Env
): Promise<{ spotifyPlaylistUrl: string; spotifyEmbedUrl: string | null }> {
  const row = await env.DB.prepare('SELECT value FROM settings WHERE key = ?')
    .bind('spotify_playlist_url')
    .first<{ value: string }>();
  const parsed = parseSpotifyPlaylistUrl(row?.value || '');
  return {
    spotifyPlaylistUrl: parsed.valid ? parsed.canonicalUrl : '',
    spotifyEmbedUrl: parsed.valid ? parsed.embedUrl : null,
  };
}

async function listAlbums(env: Env, onlyPublished: boolean): Promise<AlbumSummary[]> {
  const whereClause = onlyPublished ? 'WHERE a.published = 1' : '';
  const { results } = await env.DB.prepare(
    `SELECT
      a.id, a.slug, a.title, a.cover_url, a.published, a.sort_order, a.created_at, a.updated_at,
      SUM(CASE WHEN p.category = 'DIGICAM' THEN 1 ELSE 0 END) AS digicam_count,
      SUM(CASE WHEN p.category = 'PHONE' THEN 1 ELSE 0 END) AS phone_count
    FROM albums a
    LEFT JOIN photos p ON p.album_id = a.id
    ${whereClause}
    GROUP BY a.id
    ORDER BY a.sort_order ASC, a.created_at ASC`
  ).all<Record<string, unknown>>();
  return results.map(mapAlbumRow);
}

async function generateUniqueSlug(env: Env, title: string, excludeId?: string): Promise<string> {
  const base = slugifyTitle(title);
  let candidate = base;
  let suffix = 2;
  while (true) {
    const existing = excludeId
      ? await env.DB.prepare('SELECT id FROM albums WHERE slug = ? AND id != ?')
          .bind(candidate, excludeId)
          .first<{ id: string }>()
      : await env.DB.prepare('SELECT id FROM albums WHERE slug = ?')
          .bind(candidate)
          .first<{ id: string }>();
    if (!existing) return candidate;
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;
    const method = request.method.toUpperCase();
    const expectedUsername = (env.ADMIN_USERNAME || 'sugumwah').trim();

    if (!pathname.startsWith('/api/')) {
      return env.ASSETS.fetch(request);
    }

    try {
      if (pathname === '/api/health' && method === 'GET') {
        return jsonResponse({ ok: true, service: 'sugumwah', database: 'd1' });
      }

      /* ==================== EXISTING PUBLIC GALLERY ==================== */
      if (pathname === '/api/public/archive' && method === 'GET') {
        const [albums, spotify] = await Promise.all([listAlbums(env, true), getSpotifySetting(env)]);
        return jsonResponse({ albums, ...spotify });
      }

      const publicAlbumMatch = pathname.match(/^\/api\/public\/albums\/([^/]+)$/);
      if (publicAlbumMatch && method === 'GET') {
        const slug = decodeURIComponent(publicAlbumMatch[1]);
        const albumRow = await env.DB.prepare(
          `SELECT
            a.id, a.slug, a.title, a.cover_url, a.published, a.sort_order, a.created_at, a.updated_at,
            SUM(CASE WHEN p.category = 'DIGICAM' THEN 1 ELSE 0 END) AS digicam_count,
            SUM(CASE WHEN p.category = 'PHONE' THEN 1 ELSE 0 END) AS phone_count
          FROM albums a
          LEFT JOIN photos p ON p.album_id = a.id
          WHERE a.slug = ? AND a.published = 1
          GROUP BY a.id`
        )
          .bind(slug)
          .first<Record<string, unknown>>();
        if (!albumRow) return jsonResponse({ error: 'Album not found.' }, 404);
        const album = mapAlbumRow(albumRow);
        const { results: photoRows } = await env.DB.prepare(
          `SELECT id, album_id, category, image_url, caption, sort_order, created_at
           FROM photos
           WHERE album_id = ?
           ORDER BY category ASC, sort_order ASC, created_at ASC`
        )
          .bind(album.id)
          .all<Record<string, unknown>>();
        return jsonResponse({ ...album, photos: photoRows.map(mapPhotoRow) });
      }

      /* ==================== EXISTING ADMIN AUTH ==================== */
      if (pathname === '/api/auth/status' && method === 'GET') {
        const envPasswordSet = Boolean((env.ADMIN_PASSWORD || '').trim());
        const stored = await env.DB.prepare('SELECT id FROM admin_auth WHERE id = 1').first();
        const configured = envPasswordSet || Boolean(stored);
        const user = await getSessionUser(request, env);
        return jsonResponse({
          authenticated: Boolean(user),
          username: user || '',
          expectedUsername,
          configured,
          needsSetup: !configured,
        });
      }

      if (pathname === '/api/auth/setup' && method === 'POST') {
        const csrfError = checkCsrf(request);
        if (csrfError) return csrfError;
        if ((env.ADMIN_PASSWORD || '').trim().length > 0) {
          return jsonResponse({ error: 'Admin password is managed by Worker secret.' }, 403);
        }
        const existing = await env.DB.prepare('SELECT id FROM admin_auth WHERE id = 1').first();
        if (existing) return jsonResponse({ error: 'Admin account is already configured.' }, 409);

        const body = await readJsonBody(request);
        const username = typeof body.username === 'string' ? body.username.trim() : '';
        const password = typeof body.password === 'string' ? body.password : '';
        if (username !== expectedUsername) {
          return jsonResponse({ error: `Username must be "${expectedUsername}".` }, 400);
        }
        if (password.length < 8) {
          return jsonResponse({ error: 'Password must be at least 8 characters long.' }, 400);
        }

        const saltBytes = new Uint8Array(16);
        crypto.getRandomValues(saltBytes);
        const saltHex = bytesToHex(saltBytes);
        const hashHex = await derivePbkdf2Hex(password, saltHex, PBKDF2_ITERATIONS);
        const insertRes = await env.DB.prepare(
          'INSERT OR IGNORE INTO admin_auth (id, username, password_hash, password_salt, iterations, created_at) VALUES (1, ?, ?, ?, ?, ?)'
        )
          .bind(expectedUsername, hashHex, saltHex, PBKDF2_ITERATIONS, new Date().toISOString())
          .run();
        if ((insertRes.meta?.changes ?? 0) !== 1) {
          return jsonResponse({ error: 'Admin account is already configured.' }, 409);
        }

        const token = await createSession(env, expectedUsername);
        return jsonResponse(
          { ok: true, username: expectedUsername },
          200,
          { 'Set-Cookie': buildCookie(COOKIE_NAME, token, Math.floor(SESSION_TTL_MS / 1000)) }
        );
      }

      if (pathname === '/api/auth/login' && method === 'POST') {
        const csrfError = checkCsrf(request);
        if (csrfError) return csrfError;
        const body = await readJsonBody(request);
        const username = typeof body.username === 'string' ? body.username.trim() : '';
        const password = typeof body.password === 'string' ? body.password : '';
        if (!username || !password) {
          return jsonResponse({ error: 'Username and password are required.' }, 400);
        }

        const envPassword = (env.ADMIN_PASSWORD || '').trim();
        let valid = false;
        if (envPassword.length > 0) {
          const userOk = await timingSafeEqualString(username, expectedUsername);
          const passOk = await timingSafeEqualString(password, envPassword);
          valid = userOk && passOk;
        } else {
          const stored = await env.DB.prepare(
            'SELECT username, password_hash, password_salt, iterations FROM admin_auth WHERE id = 1'
          ).first<{
            username: string;
            password_hash: string;
            password_salt: string;
            iterations: number;
          }>();
          if (!stored) {
            return jsonResponse({ error: 'Admin password has not been configured yet.' }, 409);
          }
          const userOk = await timingSafeEqualString(username, stored.username);
          const candidateHash = await derivePbkdf2Hex(
            password,
            stored.password_salt,
            stored.iterations
          );
          const passOk = await timingSafeEqualString(candidateHash, stored.password_hash);
          valid = userOk && passOk;
        }

        if (!valid) {
          return jsonResponse({ error: 'Invalid username or password.' }, 401);
        }

        const token = await createSession(env, expectedUsername);
        return jsonResponse(
          { ok: true, username: expectedUsername },
          200,
          { 'Set-Cookie': buildCookie(COOKIE_NAME, token, Math.floor(SESSION_TTL_MS / 1000)) }
        );
      }

      if (pathname === '/api/auth/logout' && method === 'POST') {
        const csrfError = checkCsrf(request);
        if (csrfError) return csrfError;
        const cookies = parseCookies(request.headers.get('Cookie'));
        const rawToken = cookies[COOKIE_NAME];
        if (rawToken) {
          await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?')
            .bind(await sha256Hex(rawToken))
            .run();
        }
        return jsonResponse({ ok: true }, 200, { 'Set-Cookie': buildClearCookie(COOKIE_NAME) });
      }

      /* ==================== EXISTING ADMIN ROUTES ==================== */
      if (pathname.startsWith('/api/admin/')) {
        const user = await getSessionUser(request, env);
        if (!user) return jsonResponse({ error: 'Authentication required.' }, 401);
        if (method !== 'GET') {
          const csrfError = checkCsrf(request);
          if (csrfError) return csrfError;
        }

        if (pathname === '/api/admin/overview' && method === 'GET') {
          const [albums, photoQuery, spotify] = await Promise.all([
            listAlbums(env, false),
            env.DB.prepare(
              `SELECT id, album_id, category, image_url, caption, sort_order, created_at
               FROM photos
               ORDER BY album_id ASC, category ASC, sort_order ASC, created_at ASC`
            ).all<Record<string, unknown>>(),
            getSpotifySetting(env),
          ]);
          return jsonResponse({
            albums,
            photos: photoQuery.results.map(mapPhotoRow),
            ...spotify,
          });
        }

        if (pathname === '/api/admin/albums' && method === 'POST') {
          const body = await readJsonBody(request);
          const title = typeof body.title === 'string' ? body.title.trim() : '';
          const coverUrlRaw = typeof body.coverUrl === 'string' ? body.coverUrl.trim() : '';
          const published = body.published ? 1 : 0;
          if (!title) return jsonResponse({ error: 'Album title is required.' }, 400);
          if (title.length > 120) {
            return jsonResponse({ error: 'Album title must be 120 characters or fewer.' }, 400);
          }

          let coverUrl = '';
          let warning: string | null = null;
          if (coverUrlRaw) {
            const check = validateImageUrl(coverUrlRaw);
            if (!check.valid) return jsonResponse({ error: `Cover URL invalid: ${check.error}` }, 400);
            coverUrl = check.normalizedUrl;
            warning = check.warning;
          }

          const maxRow = await env.DB.prepare(
            'SELECT MAX(sort_order) AS max_order FROM albums'
          ).first<{ max_order: number | null }>();
          const sortOrder = maxRow?.max_order === null || maxRow?.max_order === undefined
            ? 0
            : Number(maxRow.max_order) + 1;
          const id = crypto.randomUUID();
          const slug = await generateUniqueSlug(env, title);
          const now = new Date().toISOString();

          await env.DB.prepare(
            `INSERT INTO albums (id, slug, title, cover_url, published, sort_order, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
          )
            .bind(id, slug, title, coverUrl, published, sortOrder, now, now)
            .run();

          return jsonResponse(
            {
              album: {
                id,
                slug,
                title,
                coverUrl,
                published: published === 1,
                sortOrder,
                digicamCount: 0,
                phoneCount: 0,
                photoCount: 0,
                createdAt: now,
                updatedAt: now,
              },
              warning,
            },
            201
          );
        }

        if (pathname === '/api/admin/albums/reorder' && method === 'POST') {
          const body = await readJsonBody(request);
          const orderedIds = body.orderedIds;
          if (!Array.isArray(orderedIds) || orderedIds.some((v) => typeof v !== 'string')) {
            return jsonResponse({ error: 'orderedIds must be an array of album IDs.' }, 400);
          }
          const now = new Date().toISOString();
          const stmts = orderedIds.map((albumId, idx) =>
            env.DB.prepare('UPDATE albums SET sort_order = ?, updated_at = ? WHERE id = ?').bind(
              idx,
              now,
              albumId
            )
          );
          if (stmts.length > 0) await env.DB.batch(stmts);
          return jsonResponse({ ok: true });
        }

        const albumPhotosMatch = pathname.match(/^\/api\/admin\/albums\/([^/]+)\/photos$/);
        if (albumPhotosMatch && method === 'POST') {
          const albumId = decodeURIComponent(albumPhotosMatch[1]);
          const albumExists = await env.DB.prepare('SELECT id FROM albums WHERE id = ?')
            .bind(albumId)
            .first();
          if (!albumExists) return jsonResponse({ error: 'Album not found.' }, 404);

          const body = await readJsonBody(request);
          const categoryRaw = body.category;
          if (categoryRaw !== 'DIGICAM' && categoryRaw !== 'PHONE') {
            return jsonResponse({ error: 'Category must be DIGICAM or PHONE.' }, 400);
          }
          const category: PhotoCategory = categoryRaw;
          const caption = typeof body.caption === 'string' ? body.caption.trim().slice(0, 240) : '';
          const urlsInput = body.urls;
          if (!Array.isArray(urlsInput) || urlsInput.length === 0) {
            return jsonResponse({ error: 'Provide at least one image URL.' }, 400);
          }
          if (urlsInput.length > 200) {
            return jsonResponse({ error: 'Cannot add more than 200 URLs in a single batch.' }, 400);
          }

          const warnings: string[] = [];
          const validatedUrls: string[] = [];
          for (const item of urlsInput) {
            if (typeof item !== 'string') {
              return jsonResponse({ error: 'All photo URLs must be strings.' }, 400);
            }
            const check = validateImageUrl(item);
            if (!check.valid) {
              return jsonResponse(
                { error: `Invalid URL "${item.slice(0, 80)}": ${check.error}` },
                400
              );
            }
            validatedUrls.push(check.normalizedUrl);
            if (check.warning) warnings.push(`${check.normalizedUrl}: ${check.warning}`);
          }

          const maxRow = await env.DB.prepare(
            'SELECT MAX(sort_order) AS max_order FROM photos WHERE album_id = ? AND category = ?'
          )
            .bind(albumId, category)
            .first<{ max_order: number | null }>();
          let nextOrder = maxRow?.max_order === null || maxRow?.max_order === undefined
            ? 0
            : Number(maxRow.max_order) + 1;
          const now = new Date().toISOString();
          const created: Photo[] = [];
          const stmts: D1PreparedStatement[] = [];

          for (const imgUrl of validatedUrls) {
            const photoId = crypto.randomUUID();
            const photoCaption = validatedUrls.length === 1 ? caption : '';
            stmts.push(
              env.DB.prepare(
                `INSERT INTO photos (id, album_id, category, image_url, caption, sort_order, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?)`
              ).bind(photoId, albumId, category, imgUrl, photoCaption, nextOrder, now)
            );
            created.push({
              id: photoId,
              albumId,
              category,
              imageUrl: imgUrl,
              caption: photoCaption,
              sortOrder: nextOrder,
              createdAt: now,
            });
            nextOrder += 1;
          }
          stmts.push(
            env.DB.prepare('UPDATE albums SET updated_at = ? WHERE id = ?').bind(now, albumId)
          );
          await env.DB.batch(stmts);
          return jsonResponse({ photos: created, warnings }, 201);
        }

        const albumIdMatch = pathname.match(/^\/api\/admin\/albums\/([^/]+)$/);
        if (albumIdMatch) {
          const id = decodeURIComponent(albumIdMatch[1]);
          if (method === 'PATCH') {
            const existing = await env.DB.prepare(
              'SELECT id, slug, title, cover_url, published FROM albums WHERE id = ?'
            )
              .bind(id)
              .first<{ id: string; slug: string; title: string; cover_url: string; published: number }>();
            if (!existing) return jsonResponse({ error: 'Album not found.' }, 404);

            const body = await readJsonBody(request);
            let nextTitle = existing.title;
            let nextSlug = existing.slug;
            let nextCoverUrl = existing.cover_url;
            let nextPublished = existing.published;
            let warning: string | null = null;

            if (typeof body.title === 'string') {
              const trimmed = body.title.trim();
              if (!trimmed) return jsonResponse({ error: 'Album title cannot be empty.' }, 400);
              if (trimmed.length > 120) {
                return jsonResponse({ error: 'Album title must be 120 characters or fewer.' }, 400);
              }
              nextTitle = trimmed;
              if (trimmed !== existing.title) {
                nextSlug = await generateUniqueSlug(env, trimmed, id);
              }
            }

            if (typeof body.coverUrl === 'string') {
              const trimmed = body.coverUrl.trim();
              if (!trimmed) {
                nextCoverUrl = '';
              } else {
                const check = validateImageUrl(trimmed);
                if (!check.valid) {
                  return jsonResponse({ error: `Cover URL invalid: ${check.error}` }, 400);
                }
                nextCoverUrl = check.normalizedUrl;
                warning = check.warning;
              }
            }

            if (typeof body.published === 'boolean') {
              nextPublished = body.published ? 1 : 0;
            }

            await env.DB.prepare(
              'UPDATE albums SET title = ?, slug = ?, cover_url = ?, published = ?, updated_at = ? WHERE id = ?'
            )
              .bind(nextTitle, nextSlug, nextCoverUrl, nextPublished, new Date().toISOString(), id)
              .run();
            return jsonResponse({ ok: true, id, slug: nextSlug, warning });
          }

          if (method === 'DELETE') {
            const result = await env.DB.prepare('DELETE FROM albums WHERE id = ?').bind(id).run();
            if ((result.meta?.changes ?? 0) === 0) {
              return jsonResponse({ error: 'Album not found.' }, 404);
            }
            return jsonResponse({ ok: true });
          }
        }

        if (pathname === '/api/admin/photos/reorder' && method === 'POST') {
          const body = await readJsonBody(request);
          const orderedIds = body.orderedIds;
          if (!Array.isArray(orderedIds) || orderedIds.some((v) => typeof v !== 'string')) {
            return jsonResponse({ error: 'orderedIds must be an array of photo IDs.' }, 400);
          }
          const stmts = orderedIds.map((photoId, idx) =>
            env.DB.prepare('UPDATE photos SET sort_order = ? WHERE id = ?').bind(idx, photoId)
          );
          if (stmts.length > 0) await env.DB.batch(stmts);
          return jsonResponse({ ok: true });
        }

        const photoIdMatch = pathname.match(/^\/api\/admin\/photos\/([^/]+)$/);
        if (photoIdMatch) {
          const id = decodeURIComponent(photoIdMatch[1]);
          if (method === 'PATCH') {
            const existing = await env.DB.prepare(
              'SELECT id, album_id, category, image_url, caption FROM photos WHERE id = ?'
            )
              .bind(id)
              .first<{
                id: string;
                album_id: string;
                category: PhotoCategory;
                image_url: string;
                caption: string;
              }>();
            if (!existing) return jsonResponse({ error: 'Photo not found.' }, 404);

            const body = await readJsonBody(request);
            let nextUrl = existing.image_url;
            let nextCategory: PhotoCategory = existing.category;
            let nextCaption = existing.caption;
            let warning: string | null = null;

            if (typeof body.imageUrl === 'string') {
              const check = validateImageUrl(body.imageUrl);
              if (!check.valid) return jsonResponse({ error: `Invalid URL: ${check.error}` }, 400);
              nextUrl = check.normalizedUrl;
              warning = check.warning;
            }
            if (body.category !== undefined) {
              if (body.category !== 'DIGICAM' && body.category !== 'PHONE') {
                return jsonResponse({ error: 'Category must be DIGICAM or PHONE.' }, 400);
              }
              nextCategory = body.category;
            }
            if (typeof body.caption === 'string') {
              nextCaption = body.caption.trim().slice(0, 240);
            }

            await env.DB.batch([
              env.DB.prepare(
                'UPDATE photos SET image_url = ?, category = ?, caption = ? WHERE id = ?'
              ).bind(nextUrl, nextCategory, nextCaption, id),
              env.DB.prepare('UPDATE albums SET updated_at = ? WHERE id = ?').bind(
                new Date().toISOString(),
                existing.album_id
              ),
            ]);
            return jsonResponse({ ok: true, warning });
          }

          if (method === 'DELETE') {
            const existing = await env.DB.prepare('SELECT album_id FROM photos WHERE id = ?')
              .bind(id)
              .first<{ album_id: string }>();
            if (!existing) return jsonResponse({ error: 'Photo not found.' }, 404);
            await env.DB.batch([
              env.DB.prepare('DELETE FROM photos WHERE id = ?').bind(id),
              env.DB.prepare('UPDATE albums SET updated_at = ? WHERE id = ?').bind(
                new Date().toISOString(),
                existing.album_id
              ),
            ]);
            return jsonResponse({ ok: true });
          }
        }

        if (pathname === '/api/admin/settings/spotify' && method === 'PUT') {
          const body = await readJsonBody(request);
          const raw = typeof body.url === 'string' ? body.url : '';
          const parsed = parseSpotifyPlaylistUrl(raw);
          if (!parsed.valid) {
            return jsonResponse({ error: parsed.error || 'Invalid Spotify playlist URL.' }, 400);
          }
          await env.DB.prepare(
            `INSERT INTO settings (key, value, updated_at)
             VALUES (?, ?, ?)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
          )
            .bind('spotify_playlist_url', parsed.canonicalUrl, new Date().toISOString())
            .run();
          return jsonResponse({
            ok: true,
            spotifyPlaylistUrl: parsed.canonicalUrl,
            spotifyEmbedUrl: parsed.embedUrl,
          });
        }
      }

      /* ==================== DIARY ROUTES (separate table) ==================== */
      if (pathname === '/api/diary' && method === 'GET') {
        const { results } = await env.DB.prepare(
          `SELECT id, title, entry_date, content, pages_json, created_at, updated_at
           FROM diary_entries
           ORDER BY entry_date DESC, updated_at DESC`
        ).all<Record<string, unknown>>();
        return jsonResponse({ entries: results.map(mapDiaryRow) });
      }

      if (pathname === '/api/diary' && method === 'POST') {
        const csrfError = checkCsrf(request);
        if (csrfError) return csrfError;
        const body = await readJsonBody(request);
        const titleRaw = typeof body.title === 'string' ? body.title.trim() : '';
        const title = (titleRaw || 'Untitled').slice(0, 160);
        const entryDateRaw = typeof body.entryDate === 'string' ? body.entryDate.trim() : '';
        const entryDate = DATE_RE.test(entryDateRaw)
          ? entryDateRaw
          : new Date().toISOString().slice(0, 10);
        const content = typeof body.content === 'string' ? body.content.slice(0, 50_000) : '';
        const pages = sanitizeDiaryPages(body.pages);
        const id = crypto.randomUUID();
        const now = new Date().toISOString();

        await env.DB.prepare(
          `INSERT INTO diary_entries (id, title, entry_date, content, pages_json, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
          .bind(id, title, entryDate, content, JSON.stringify(pages), now, now)
          .run();

        return jsonResponse(
          {
            entry: {
              id,
              title,
              entryDate,
              content,
              pages,
              createdAt: now,
              updatedAt: now,
            },
          },
          201
        );
      }

      const diaryIdMatch = pathname.match(/^\/api\/diary\/([^/]+)$/);
      if (diaryIdMatch) {
        const id = decodeURIComponent(diaryIdMatch[1]);
        if (method === 'PUT') {
          const csrfError = checkCsrf(request);
          if (csrfError) return csrfError;
          const existing = await env.DB.prepare(
            'SELECT id, title, entry_date, content, pages_json, created_at, updated_at FROM diary_entries WHERE id = ?'
          )
            .bind(id)
            .first<Record<string, unknown>>();
          if (!existing) return jsonResponse({ error: 'Diary entry not found.' }, 404);

          const body = await readJsonBody(request);
          const nextTitle =
            typeof body.title === 'string'
              ? (body.title.trim() || 'Untitled').slice(0, 160)
              : String(existing.title);
          const nextDate =
            typeof body.entryDate === 'string' && DATE_RE.test(body.entryDate.trim())
              ? body.entryDate.trim()
              : String(existing.entry_date);
          const nextContent =
            typeof body.content === 'string'
              ? body.content.slice(0, 50_000)
              : String(existing.content);
          const nextPages =
            body.pages !== undefined
              ? sanitizeDiaryPages(body.pages)
              : mapDiaryRow(existing).pages;
          const now = new Date().toISOString();

          await env.DB.prepare(
            `UPDATE diary_entries
             SET title = ?, entry_date = ?, content = ?, pages_json = ?, updated_at = ?
             WHERE id = ?`
          )
            .bind(nextTitle, nextDate, nextContent, JSON.stringify(nextPages), now, id)
            .run();

          return jsonResponse({
            entry: {
              id,
              title: nextTitle,
              entryDate: nextDate,
              content: nextContent,
              pages: nextPages,
              createdAt: String(existing.created_at),
              updatedAt: now,
            },
          });
        }

        if (method === 'DELETE') {
          const csrfError = checkCsrf(request);
          if (csrfError) return csrfError;
          const result = await env.DB.prepare('DELETE FROM diary_entries WHERE id = ?')
            .bind(id)
            .run();
          if ((result.meta?.changes ?? 0) === 0) {
            return jsonResponse({ error: 'Diary entry not found.' }, 404);
          }
          return jsonResponse({ ok: true });
        }
      }

      /* ==================== PRIVATE MESSAGING (sugupa & suguma ONLY) ==================== */
      if (pathname === '/api/chat/auth/status' && method === 'GET') {
        const envManaged =
          Boolean((env.MESSAGING_PASSWORD_HASH || '').trim()) ||
          Boolean((env.MESSAGING_PASSWORD || '').trim());
        const stored = await env.DB.prepare('SELECT id FROM messaging_auth WHERE id = 1').first();
        const configured = envManaged || Boolean(stored);
        const user = await getChatSessionUser(request, env);
        return jsonResponse({
          authenticated: Boolean(user),
          username: user || '',
          partner: user ? getPartnerUsername(user) : '',
          configured,
          needsSetup: !configured,
        });
      }

      if (pathname === '/api/chat/auth/setup' && method === 'POST') {
        const csrfError = checkCsrf(request);
        if (csrfError) return csrfError;
        if (
          (env.MESSAGING_PASSWORD_HASH || '').trim().length > 0 ||
          (env.MESSAGING_PASSWORD || '').trim().length > 0
        ) {
          return jsonResponse({ error: 'Messaging password is managed by Worker secret.' }, 403);
        }
        const existing = await env.DB.prepare('SELECT id FROM messaging_auth WHERE id = 1').first();
        if (existing) {
          return jsonResponse({ error: 'Messaging password is already configured.' }, 409);
        }

        const body = await readJsonBody(request);
        const username = body.username;
        const password = typeof body.password === 'string' ? body.password : '';
        if (!isChatUsername(username)) {
          return jsonResponse({ error: 'Only sugupa and suguma accounts are permitted.' }, 400);
        }
        if (password.length < 6) {
          return jsonResponse({ error: 'Password must be at least 6 characters long.' }, 400);
        }

        const saltBytes = new Uint8Array(16);
        crypto.getRandomValues(saltBytes);
        const saltHex = bytesToHex(saltBytes);
        const hashHex = await derivePbkdf2Hex(password, saltHex, PBKDF2_ITERATIONS);
        const insertRes = await env.DB.prepare(
          'INSERT OR IGNORE INTO messaging_auth (id, password_hash, password_salt, iterations, created_at) VALUES (1, ?, ?, ?, ?)'
        )
          .bind(hashHex, saltHex, PBKDF2_ITERATIONS, new Date().toISOString())
          .run();
        if ((insertRes.meta?.changes ?? 0) !== 1) {
          return jsonResponse({ error: 'Messaging password is already configured.' }, 409);
        }

        const token = await createChatSession(env, username);
        await touchChatPresence(env, username);
        return jsonResponse(
          { ok: true, username },
          200,
          { 'Set-Cookie': buildCookie(CHAT_COOKIE_NAME, token, Math.floor(CHAT_SESSION_TTL_MS / 1000)) }
        );
      }

      if (pathname === '/api/chat/auth/login' && method === 'POST') {
        const csrfError = checkCsrf(request);
        if (csrfError) return csrfError;
        const body = await readJsonBody(request);
        const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
        const password = typeof body.password === 'string' ? body.password : '';

        if (!isChatUsername(username)) {
          return jsonResponse({ error: 'Only sugupa and suguma accounts exist.' }, 401);
        }
        if (!password) {
          return jsonResponse({ error: 'Password is required.' }, 400);
        }

        const envHashRaw = (env.MESSAGING_PASSWORD_HASH || '').trim();
        const envPassword = (env.MESSAGING_PASSWORD || '').trim();
        let valid = false;

        if (envHashRaw.length > 0) {
          const parsedHash = parsePbkdf2EnvHash(envHashRaw);
          if (!parsedHash) {
            return jsonResponse({ error: 'Server MESSAGING_PASSWORD_HASH format is invalid.' }, 500);
          }
          const candidateHash = await derivePbkdf2Hex(
            password,
            parsedHash.saltHex,
            parsedHash.iterations
          );
          valid = await timingSafeEqualString(candidateHash, parsedHash.hashHex);
        } else if (envPassword.length > 0) {
          // Never compare plaintext directly: derive/sync a salted PBKDF2-SHA256 hash in D1 messaging_auth
          const authRow = await syncEnvMessagingAuthHash(env, envPassword);
          const candidateHash = await derivePbkdf2Hex(
            password,
            authRow.password_salt,
            authRow.iterations
          );
          valid = await timingSafeEqualString(candidateHash, authRow.password_hash);
        } else {
          const stored = await env.DB.prepare(
            'SELECT password_hash, password_salt, iterations FROM messaging_auth WHERE id = 1'
          ).first<{
            password_hash: string;
            password_salt: string;
            iterations: number;
          }>();
          if (!stored) {
            return jsonResponse({ error: 'Messaging password has not been configured yet.' }, 409);
          }
          const candidateHash = await derivePbkdf2Hex(
            password,
            stored.password_salt,
            stored.iterations
          );
          valid = await timingSafeEqualString(candidateHash, stored.password_hash);
        }

        if (!valid) {
          return jsonResponse({ error: 'Invalid password.' }, 401);
        }

        const token = await createChatSession(env, username);
        await touchChatPresence(env, username);
        return jsonResponse(
          { ok: true, username },
          200,
          { 'Set-Cookie': buildCookie(CHAT_COOKIE_NAME, token, Math.floor(CHAT_SESSION_TTL_MS / 1000)) }
        );
      }

      if (pathname === '/api/chat/auth/logout' && method === 'POST') {
        const csrfError = checkCsrf(request);
        if (csrfError) return csrfError;
        const user = await getChatSessionUser(request, env);
        const cookies = parseCookies(request.headers.get('Cookie'));
        const rawToken = cookies[CHAT_COOKIE_NAME];
        if (rawToken) {
          await env.DB.prepare('DELETE FROM chat_sessions WHERE token_hash = ?')
            .bind(await sha256Hex(rawToken))
            .run();
        }
        if (user) {
          await clearChatPresence(env, user);
        }
        return jsonResponse({ ok: true }, 200, { 'Set-Cookie': buildClearCookie(CHAT_COOKIE_NAME) });
      }

      if (pathname.startsWith('/api/chat/')) {
        const me = await getChatSessionUser(request, env);
        if (!me) return jsonResponse({ error: 'Messaging sign-in required.' }, 401);
        if (method !== 'GET') {
          const csrfError = checkCsrf(request);
          if (csrfError) return csrfError;
        }
        const partnerName = getPartnerUsername(me);

        if (pathname === '/api/chat/sync' && method === 'GET') {
          await touchChatPresence(env, me);
          const presenceRow = await env.DB.prepare(
            'SELECT last_seen_at FROM chat_presence WHERE username = ?'
          )
            .bind(partnerName)
            .first<{ last_seen_at: string }>();
          const lastSeenAt = presenceRow?.last_seen_at || null;
          const online = Boolean(
            lastSeenAt && Date.now() - Date.parse(lastSeenAt) <= ONLINE_WINDOW_MS
          );
          const { results } = await env.DB.prepare(
            `SELECT id, sender, recipient, body, image_url, created_at, read_at, deleted_at
             FROM chat_messages
             WHERE (sender = ? AND recipient = ?) OR (sender = ? AND recipient = ?)
             ORDER BY created_at ASC
             LIMIT 300`
          )
            .bind(me, partnerName, partnerName, me)
            .all<Record<string, unknown>>();

          return jsonResponse({
            me,
            partner: { username: partnerName, online, lastSeenAt },
            messages: results.map(mapChatMessageRow),
            serverTime: new Date().toISOString(),
          });
        }

        if (pathname === '/api/chat/messages' && method === 'POST') {
          const body = await readJsonBody(request);
          const text = typeof body.body === 'string' ? body.body.trim().slice(0, 4000) : '';
          const imageUrlRaw = typeof body.imageUrl === 'string' ? body.imageUrl.trim() : '';

          if (imageUrlRaw && !isSafeChatImageUrl(imageUrlRaw)) {
            return jsonResponse(
              {
                error:
                  'Image must be an https:// URL or a supported compressed image (JPEG/PNG/WebP/GIF under 350 KB).',
              },
              400
            );
          }
          if (!text && !imageUrlRaw) {
            return jsonResponse({ error: 'Write a message or attach an image.' }, 400);
          }

          const id = crypto.randomUUID();
          const now = new Date().toISOString();
          await env.DB.prepare(
            `INSERT INTO chat_messages (id, sender, recipient, body, image_url, created_at, read_at, deleted_at)
             VALUES (?, ?, ?, ?, ?, ?, NULL, NULL)`
          )
            .bind(id, me, partnerName, text, imageUrlRaw, now)
            .run();
          await touchChatPresence(env, me);

          return jsonResponse(
            {
              message: {
                id,
                sender: me,
                recipient: partnerName,
                body: text,
                imageUrl: imageUrlRaw,
                createdAt: now,
                readAt: null,
                deletedAt: null,
              },
            },
            201
          );
        }

        if (pathname === '/api/chat/read' && method === 'POST') {
          const readAt = new Date().toISOString();
          await env.DB.prepare(
            `UPDATE chat_messages
             SET read_at = ?
             WHERE recipient = ? AND read_at IS NULL AND deleted_at IS NULL`
          )
            .bind(readAt, me)
            .run();
          await touchChatPresence(env, me);
          return jsonResponse({ ok: true, readAt });
        }

        const msgIdMatch = pathname.match(/^\/api\/chat\/messages\/([^/]+)$/);
        if (msgIdMatch && method === 'DELETE') {
          const id = decodeURIComponent(msgIdMatch[1]);
          const existing = await env.DB.prepare(
            'SELECT id, sender FROM chat_messages WHERE id = ?'
          )
            .bind(id)
            .first<{ id: string; sender: string }>();
          if (!existing) return jsonResponse({ error: 'Message not found.' }, 404);
          if (existing.sender !== me) {
            return jsonResponse({ error: 'You can only delete your own messages.' }, 403);
          }
          await env.DB.prepare(
            `UPDATE chat_messages
             SET body = '', image_url = '', deleted_at = ?
             WHERE id = ? AND sender = ?`
          )
            .bind(new Date().toISOString(), id, me)
            .run();
          return jsonResponse({ ok: true });
        }
      }

      /* ==================== WEBSITE STUDIO ROUTES ==================== */
      if (pathname === '/api/public/studio' && method === 'GET') {
        const { results } = await env.DB.prepare(
          'SELECT scope, published_json FROM site_studio_configs'
        ).all<Record<string, unknown>>();
        const configs: Record<StudioScope, StudioConfig> = {
          global: createEmptyStudioConfig(),
          home: createEmptyStudioConfig(),
          gallery: createEmptyStudioConfig(),
          diary: createEmptyStudioConfig(),
          messages: createEmptyStudioConfig(),
        };
        for (const row of results) {
          if (isStudioScope(row.scope)) {
            configs[row.scope] = parseStoredStudioConfig(row.published_json);
          }
        }
        return jsonResponse({ configs });
      }

      const publicAssetMatch = pathname.match(/^\/api\/public\/studio\/assets\/([^/]+)$/);
      if (publicAssetMatch && method === 'GET') {
        const id = decodeURIComponent(publicAssetMatch[1]);
        const row = await env.DB.prepare(
          'SELECT mime_type, data_base64 FROM studio_assets WHERE id = ?'
        )
          .bind(id)
          .first<{ mime_type: string; data_base64: string }>();
        if (!row) return jsonResponse({ error: 'Asset not found.' }, 404);
        const mime = String(row.mime_type || 'application/octet-stream');
        const bytes = base64ToBytes(String(row.data_base64 || ''));
        const headers = new Headers({
          'Content-Type': mime,
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'public, max-age=86400',
          'Referrer-Policy': 'strict-origin-when-cross-origin',
        });
        if (mime === 'image/svg+xml') {
          headers.set(
            'Content-Security-Policy',
            "default-src 'none'; style-src 'unsafe-inline'; sandbox"
          );
        }
        return new Response(bytes.buffer as ArrayBuffer, { status: 200, headers });
      }

      if (pathname.startsWith('/api/admin/studio')) {
        const adminUser = await getSessionUser(request, env);
        if (!adminUser) return jsonResponse({ error: 'Authentication required.' }, 401);
        if (method !== 'GET') {
          const csrfError = checkCsrf(request);
          if (csrfError) return csrfError;
        }

        if (pathname === '/api/admin/studio' && method === 'GET') {
          const [configsRes, revsRes, assetsRes, presetsRes] = await Promise.all([
            env.DB.prepare(
              `SELECT scope, draft_json, published_json, previous_published_json, draft_updated_at, published_at, published_version
               FROM site_studio_configs`
            ).all<Record<string, unknown>>(),
            env.DB.prepare(
              `SELECT id, scope, label, created_at
               FROM site_studio_revisions
               ORDER BY created_at DESC
               LIMIT 30`
            ).all<Record<string, unknown>>(),
            env.DB.prepare(
              `SELECT id, name, kind, mime_type, folder, tags, favorite, byte_size, created_at
               FROM studio_assets
               ORDER BY favorite DESC, created_at DESC`
            ).all<Record<string, unknown>>(),
            env.DB.prepare(
              `SELECT id, name, folder, preset_json, created_at
               FROM studio_presets
               ORDER BY created_at DESC`
            ).all<Record<string, unknown>>(),
          ]);
          const byScope = new Map<StudioScope, Record<string, unknown>>();
          for (const row of configsRes.results) {
            if (isStudioScope(row.scope)) byScope.set(row.scope, row);
          }
          const scopes = STUDIO_SCOPES.map((s) => mapStudioScopeRow(s, byScope.get(s)));
          const revisions: StudioRevision[] = revsRes.results
            .filter((r) => isStudioScope(r.scope))
            .map((r) => ({
              id: String(r.id),
              scope: r.scope as StudioScope,
              label: String(r.label ?? ''),
              createdAt: String(r.created_at),
            }));
          const assets = assetsRes.results.map(mapStudioAssetRow);
          const presets = presetsRes.results
            .map(mapStudioPresetRow)
            .filter((p): p is StudioPreset => p !== null);
          return jsonResponse({ scopes, revisions, assets, presets });
        }

        if (pathname === '/api/admin/studio/assets' && method === 'POST') {
          const body = await readJsonBody(request);
          const nameRaw = typeof body.name === 'string' ? body.name.trim() : '';
          const kindRaw: StudioAssetKind = body.kind === 'font' ? 'font' : 'image';
          const rawMime = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
          const folder = typeof body.folder === 'string' && body.folder.trim()
            ? body.folder.trim().slice(0, 48)
            : kindRaw === 'font'
              ? 'Fonts'
              : 'Uploads';
          const tags = typeof body.tags === 'string' ? body.tags.trim().slice(0, 160) : '';
          const rawBase64 = typeof body.dataBase64 === 'string' ? body.dataBase64.trim() : '';

          if (!nameRaw || !rawBase64) {
            return jsonResponse({ error: 'Asset name and file data are required.' }, 400);
          }
          const cleanBase64 = rawBase64.includes(',')
            ? rawBase64.slice(rawBase64.indexOf(',') + 1)
            : rawBase64;
          if (!/^[A-Za-z0-9+/=\s]+$/.test(cleanBase64)) {
            return jsonResponse({ error: 'Invalid base64 payload.' }, 400);
          }

          let bytes: Uint8Array;
          try {
            bytes = base64ToBytes(cleanBase64);
          } catch {
            return jsonResponse({ error: 'Invalid base64 encoding.' }, 400);
          }
          if (bytes.byteLength === 0 || bytes.byteLength > MAX_STUDIO_ASSET_BYTES) {
            return jsonResponse({ error: 'File must be between 1 byte and 600 KB.' }, 400);
          }

          let finalMime: string | null = null;
          if (kindRaw === 'font') {
            if (rawMime && !ALLOWED_FONT_MIMES.has(rawMime)) {
              return jsonResponse(
                { error: 'Unsupported font MIME type. Upload .woff2, .woff, .ttf, or .otf.' },
                400
              );
            }
            finalMime = detectFontMimeFromHeader(bytes, nameRaw);
            if (!finalMime) {
              return jsonResponse(
                { error: 'Invalid font binary header. Upload a real .woff2, .woff, .ttf, or .otf file.' },
                400
              );
            }
          } else {
            finalMime = normalizeImageMime(rawMime, nameRaw);
            if (!finalMime) {
              return jsonResponse(
                { error: 'Unsupported image type. Upload PNG, JPG, SVG, GIF, or WebP.' },
                400
              );
            }
            if (finalMime === 'image/svg+xml') {
              const sanitized = sanitizeUploadedSvg(new TextDecoder().decode(bytes));
              if (!sanitized.includes('<svg')) {
                return jsonResponse(
                  { error: 'Uploaded SVG does not contain a valid <svg> element.' },
                  400
                );
              }
              bytes = new TextEncoder().encode(sanitized);
            }
          }

          const id = crypto.randomUUID();
          const safeName = nameRaw.slice(0, 80);
          const storedBase64 = bytesToBase64(bytes);
          const now = new Date().toISOString();
          await env.DB.prepare(
            `INSERT INTO studio_assets (id, name, kind, mime_type, folder, tags, favorite, data_base64, byte_size, created_at)
             VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`
          )
            .bind(id, safeName, kindRaw, finalMime, folder, tags, storedBase64, bytes.byteLength, now)
            .run();

          return jsonResponse(
            {
              asset: {
                id,
                name: safeName,
                kind: kindRaw,
                mimeType: finalMime,
                folder,
                tags,
                favorite: false,
                byteSize: bytes.byteLength,
                url: `/api/public/studio/assets/${encodeURIComponent(id)}`,
                createdAt: now,
              } satisfies StudioAsset,
            },
            201
          );
        }

        const assetIdMatch = pathname.match(/^\/api\/admin\/studio\/assets\/([^/]+)$/);
        if (assetIdMatch) {
          const id = decodeURIComponent(assetIdMatch[1]);
          if (method === 'PATCH') {
            const existing = await env.DB.prepare(
              'SELECT id, name, kind, mime_type, folder, tags, favorite, byte_size, created_at FROM studio_assets WHERE id = ?'
            )
              .bind(id)
              .first<Record<string, unknown>>();
            if (!existing) return jsonResponse({ error: 'Asset not found.' }, 404);
            const body = await readJsonBody(request);
            const nextName =
              typeof body.name === 'string' && body.name.trim()
                ? body.name.trim().slice(0, 80)
                : String(existing.name);
            const nextFolder =
              typeof body.folder === 'string' && body.folder.trim()
                ? body.folder.trim().slice(0, 48)
                : String(existing.folder);
            const nextTags =
              typeof body.tags === 'string'
                ? body.tags.trim().slice(0, 160)
                : String(existing.tags ?? '');
            const nextFavorite =
              typeof body.favorite === 'boolean'
                ? body.favorite
                  ? 1
                  : 0
                : Number(existing.favorite ?? 0);
            await env.DB.prepare(
              'UPDATE studio_assets SET name = ?, folder = ?, tags = ?, favorite = ? WHERE id = ?'
            )
              .bind(nextName, nextFolder, nextTags, nextFavorite, id)
              .run();
            return jsonResponse({
              asset: mapStudioAssetRow({
                ...existing,
                name: nextName,
                folder: nextFolder,
                tags: nextTags,
                favorite: nextFavorite,
              }),
            });
          }
          if (method === 'DELETE') {
            const result = await env.DB.prepare('DELETE FROM studio_assets WHERE id = ?')
              .bind(id)
              .run();
            if ((result.meta?.changes ?? 0) === 0) {
              return jsonResponse({ error: 'Asset not found.' }, 404);
            }
            return jsonResponse({ ok: true });
          }
        }

        if (pathname === '/api/admin/studio/presets' && method === 'POST') {
          const body = await readJsonBody(request);
          const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
          const folder = typeof body.folder === 'string' && body.folder.trim()
            ? body.folder.trim().slice(0, 48)
            : 'Saved';
          const cleanElement = sanitizeStudioElement(body.element);
          if (!name || !cleanElement) {
            return jsonResponse({ error: 'Preset name and valid element are required.' }, 400);
          }
          const id = crypto.randomUUID();
          const now = new Date().toISOString();
          await env.DB.prepare(
            `INSERT INTO studio_presets (id, name, folder, preset_json, created_at)
             VALUES (?, ?, ?, ?, ?)`
          )
            .bind(id, name, folder, JSON.stringify(cleanElement), now)
            .run();
          return jsonResponse(
            {
              preset: { id, name, folder, element: cleanElement, createdAt: now } satisfies StudioPreset,
            },
            201
          );
        }

        const presetIdMatch = pathname.match(/^\/api\/admin\/studio\/presets\/([^/]+)$/);
        if (presetIdMatch && method === 'DELETE') {
          const id = decodeURIComponent(presetIdMatch[1]);
          const result = await env.DB.prepare('DELETE FROM studio_presets WHERE id = ?')
            .bind(id)
            .run();
          if ((result.meta?.changes ?? 0) === 0) {
            return jsonResponse({ error: 'Preset not found.' }, 404);
          }
          return jsonResponse({ ok: true });
        }

        const draftMatch = pathname.match(/^\/api\/admin\/studio\/([^/]+)\/draft$/);
        if (draftMatch && method === 'PUT') {
          const scope = decodeURIComponent(draftMatch[1]);
          if (!isStudioScope(scope)) return jsonResponse({ error: 'Invalid studio scope.' }, 400);
          const body = await readJsonBody(request);
          const cleanConfig = sanitizeStudioConfig(body.config);
          const now = new Date().toISOString();
          await env.DB.prepare(
            `INSERT INTO site_studio_configs (scope, draft_json, published_json, previous_published_json, draft_updated_at, published_at, published_version)
             VALUES (?, ?, ?, NULL, ?, NULL, 0)
             ON CONFLICT(scope) DO UPDATE SET draft_json = excluded.draft_json, draft_updated_at = excluded.draft_updated_at`
          )
            .bind(scope, JSON.stringify(cleanConfig), JSON.stringify(createEmptyStudioConfig()), now)
            .run();
          const row = await env.DB.prepare(
            `SELECT scope, draft_json, published_json, previous_published_json, draft_updated_at, published_at, published_version
             FROM site_studio_configs WHERE scope = ?`
          )
            .bind(scope)
            .first<Record<string, unknown>>();
          return jsonResponse({ record: mapStudioScopeRow(scope, row || undefined) });
        }

        const publishMatch = pathname.match(/^\/api\/admin\/studio\/([^/]+)\/publish$/);
        if (publishMatch && method === 'POST') {
          const scope = decodeURIComponent(publishMatch[1]);
          if (!isStudioScope(scope)) return jsonResponse({ error: 'Invalid studio scope.' }, 400);
          const body = await readJsonBody(request);
          const existing = await env.DB.prepare(
            `SELECT draft_json, published_json, published_version
             FROM site_studio_configs WHERE scope = ?`
          )
            .bind(scope)
            .first<{ draft_json: string; published_json: string; published_version: number }>();

          const cleanConfig =
            body.config !== undefined
              ? sanitizeStudioConfig(body.config)
              : existing
                ? parseStoredStudioConfig(existing.draft_json)
                : createEmptyStudioConfig();
          const nextJson = JSON.stringify(cleanConfig);
          const prevPublishedJson = existing ? existing.published_json : null;
          const nextVersion = existing ? Number(existing.published_version) + 1 : 1;
          const now = new Date().toISOString();
          const label = typeof body.label === 'string' && body.label.trim()
            ? body.label.trim().slice(0, 80)
            : `v${nextVersion}`;

          await env.DB.batch([
            env.DB.prepare(
              `INSERT INTO site_studio_configs (scope, draft_json, published_json, previous_published_json, draft_updated_at, published_at, published_version)
               VALUES (?, ?, ?, ?, ?, ?, ?)
               ON CONFLICT(scope) DO UPDATE SET
                 draft_json = excluded.draft_json,
                 published_json = excluded.published_json,
                 previous_published_json = excluded.previous_published_json,
                 draft_updated_at = excluded.draft_updated_at,
                 published_at = excluded.published_at,
                 published_version = excluded.published_version`
            ).bind(scope, nextJson, nextJson, prevPublishedJson, now, now, nextVersion),
            env.DB.prepare(
              `INSERT INTO site_studio_revisions (id, scope, snapshot_json, label, created_at)
               VALUES (?, ?, ?, ?, ?)`
            ).bind(crypto.randomUUID(), scope, nextJson, label, now),
          ]);

          const row = await env.DB.prepare(
            `SELECT scope, draft_json, published_json, previous_published_json, draft_updated_at, published_at, published_version
             FROM site_studio_configs WHERE scope = ?`
          )
            .bind(scope)
            .first<Record<string, unknown>>();
          return jsonResponse({ record: mapStudioScopeRow(scope, row || undefined) });
        }

        const revertMatch = pathname.match(/^\/api\/admin\/studio\/([^/]+)\/revert$/);
        if (revertMatch && method === 'POST') {
          const scope = decodeURIComponent(revertMatch[1]);
          if (!isStudioScope(scope)) return jsonResponse({ error: 'Invalid studio scope.' }, 400);
          const existing = await env.DB.prepare(
            `SELECT published_json, previous_published_json, published_version
             FROM site_studio_configs WHERE scope = ?`
          )
            .bind(scope)
            .first<{
              published_json: string;
              previous_published_json: string | null;
              published_version: number;
            }>();
          if (!existing || !existing.previous_published_json) {
            return jsonResponse(
              { error: 'No previous published version available to revert.' },
              400
            );
          }
          const now = new Date().toISOString();
          const nextVersion = Number(existing.published_version) + 1;
          await env.DB.prepare(
            `UPDATE site_studio_configs
             SET draft_json = ?, published_json = ?, previous_published_json = ?, draft_updated_at = ?, published_at = ?, published_version = ?
             WHERE scope = ?`
          )
            .bind(
              existing.previous_published_json,
              existing.previous_published_json,
              existing.published_json,
              now,
              now,
              nextVersion,
              scope
            )
            .run();
          const row = await env.DB.prepare(
            `SELECT scope, draft_json, published_json, previous_published_json, draft_updated_at, published_at, published_version
             FROM site_studio_configs WHERE scope = ?`
          )
            .bind(scope)
            .first<Record<string, unknown>>();
          return jsonResponse({ record: mapStudioScopeRow(scope, row || undefined) });
        }
      }

      return jsonResponse({ error: 'API route not found.' }, 404);
    } catch (err) {
      console.error('Worker API error:', err);
      return jsonResponse({ error: 'Internal server error.' }, 500);
    }
  },
};
