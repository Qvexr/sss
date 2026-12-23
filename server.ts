import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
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
  StudioElement,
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

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const DB_PATH = path.resolve(__dirname, process.env.SQLITE_DB_PATH || 'sugumwah.sqlite');
const SCHEMA_PATH = path.resolve(__dirname, 'schema.sql');
const DIST_DIR = path.resolve(__dirname, 'dist');
const COOKIE_NAME = 'sugumwah_session';
const CHAT_COOKIE_NAME = 'sugumwah_chat_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const CHAT_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const ONLINE_WINDOW_MS = 45 * 1000;
const EXPECTED_USERNAME = (process.env.ADMIN_USERNAME || 'sugumwah').trim();
const PBKDF2_ITERATIONS = 100_000;
const FALLBACK_PEPPER = crypto.randomBytes(32).toString('hex');
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');
db.exec(fs.readFileSync(SCHEMA_PATH, 'utf8'));

function getAdminEnvPassword(): string {
  return (process.env.ADMIN_PASSWORD || '').trim();
}

function getMessagingEnvPassword(): string {
  return (process.env.MESSAGING_PASSWORD || '').trim();
}

function getMessagingEnvPasswordHash(): string {
  return (process.env.MESSAGING_PASSWORD_HASH || '').trim();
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

function getSessionPepper(): string {
  return (process.env.SESSION_SECRET || '').trim() || FALLBACK_PEPPER;
}

function isChatUsername(val: unknown): val is ChatUsername {
  return val === 'sugupa' || val === 'suguma';
}

function getPartnerUsername(me: ChatUsername): ChatUsername {
  return me === 'sugupa' ? 'suguma' : 'sugupa';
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

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function timingSafeEqualString(a: string, b: string): boolean {
  const aHash = crypto.createHash('sha256').update(a).digest();
  const bHash = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(aHash, bHash);
}

async function derivePbkdf2Hex(password: string, saltHex: string, iterations: number): Promise<string> {
  const enc = new TextEncoder();
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const saltBytes = hexToBytes(saltHex);
  const bits = await globalThis.crypto.subtle.deriveBits(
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

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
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

function buildClearNamedCookie(name: string): string {
  return `${name}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0`;
}

function cleanupExpiredSessions(): void {
  const now = Date.now();
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now);
  db.prepare('DELETE FROM chat_sessions WHERE expires_at <= ?').run(now);
}

function getSessionUser(req: Request): string | null {
  const cookies = parseCookies(req.headers.cookie);
  const rawToken = cookies[COOKIE_NAME];
  if (!rawToken || rawToken.length < 20) return null;
  const tokenHash = sha256Hex(rawToken);
  const row = db
    .prepare('SELECT username, expires_at FROM sessions WHERE token_hash = ?')
    .get(tokenHash) as { username: string; expires_at: number } | undefined;
  if (!row) return null;
  if (row.expires_at <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }
  return row.username;
}

function createSession(username: string): string {
  cleanupExpiredSessions();
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = sha256Hex(rawToken);
  const now = Date.now();
  db.prepare(
    'INSERT INTO sessions (token_hash, username, expires_at, created_at) VALUES (?, ?, ?, ?)'
  ).run(tokenHash, username, now + SESSION_TTL_MS, new Date(now).toISOString());
  return rawToken;
}

function getChatSessionUser(req: Request): ChatUsername | null {
  const cookies = parseCookies(req.headers.cookie);
  const rawToken = cookies[CHAT_COOKIE_NAME];
  if (!rawToken || rawToken.length < 20) return null;
  const tokenHash = sha256Hex(rawToken);
  const row = db
    .prepare('SELECT username, expires_at FROM chat_sessions WHERE token_hash = ?')
    .get(tokenHash) as { username: string; expires_at: number } | undefined;
  if (!row || !isChatUsername(row.username)) return null;
  if (row.expires_at <= Date.now()) {
    db.prepare('DELETE FROM chat_sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }
  return row.username;
}

function createChatSession(username: ChatUsername): string {
  cleanupExpiredSessions();
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = sha256Hex(rawToken);
  const now = Date.now();
  db.prepare(
    'INSERT INTO chat_sessions (token_hash, username, expires_at, created_at) VALUES (?, ?, ?, ?)'
  ).run(tokenHash, username, now + CHAT_SESSION_TTL_MS, new Date(now).toISOString());
  return rawToken;
}

function touchChatPresence(username: ChatUsername): void {
  db.prepare(
    `INSERT INTO chat_presence (username, last_seen_at)
     VALUES (?, ?)
     ON CONFLICT(username) DO UPDATE SET last_seen_at = excluded.last_seen_at`
  ).run(username, new Date().toISOString());
}

function clearChatPresence(username: ChatUsername): void {
  const past = new Date(Date.now() - ONLINE_WINDOW_MS - 5000).toISOString();
  db.prepare(
    `INSERT INTO chat_presence (username, last_seen_at)
     VALUES (?, ?)
     ON CONFLICT(username) DO UPDATE SET last_seen_at = excluded.last_seen_at`
  ).run(username, past);
}

function getStoredAdminAuth(): {
  username: string;
  password_hash: string;
  password_salt: string;
  iterations: number;
} | undefined {
  return db
    .prepare(
      'SELECT username, password_hash, password_salt, iterations FROM admin_auth WHERE id = 1'
    )
    .get() as
    | {
        username: string;
        password_hash: string;
        password_salt: string;
        iterations: number;
      }
    | undefined;
}

function getStoredMessagingAuth(): {
  password_hash: string;
  password_salt: string;
  iterations: number;
} | undefined {
  return db
    .prepare('SELECT password_hash, password_salt, iterations FROM messaging_auth WHERE id = 1')
    .get() as
    | {
        password_hash: string;
        password_salt: string;
        iterations: number;
      }
    | undefined;
}

/**
 * Ensures MESSAGING_PASSWORD is stored solely as a salted PBKDF2-SHA256 hash in messaging_auth.
 * Re-salts and re-hashes automatically if the environment secret is rotated.
 */
async function syncEnvMessagingAuthHash(envPassword: string): Promise<{
  password_hash: string;
  password_salt: string;
  iterations: number;
}> {
  const stored = getStoredMessagingAuth();
  if (stored) {
    const checkHash = await derivePbkdf2Hex(envPassword, stored.password_salt, stored.iterations);
    if (timingSafeEqualString(checkHash, stored.password_hash)) {
      return stored;
    }
  }
  const saltHex = bytesToHex(crypto.randomBytes(16));
  const hashHex = await derivePbkdf2Hex(envPassword, saltHex, PBKDF2_ITERATIONS);
  db.prepare(
    `INSERT INTO messaging_auth (id, password_hash, password_salt, iterations, created_at)
     VALUES (1, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       password_hash = excluded.password_hash,
       password_salt = excluded.password_salt,
       iterations = excluded.iterations,
       created_at = excluded.created_at`
  ).run(hashHex, saltHex, PBKDF2_ITERATIONS, new Date().toISOString());
  return {
    password_hash: hashHex,
    password_salt: saltHex,
    iterations: PBKDF2_ITERATIONS,
  };
}

function verifyOriginAndCsrfHeader(req: Request, res: Response, next: NextFunction): void {
  if (req.headers['x-requested-with'] !== 'sugumwah') {
    res.status(403).json({ error: 'Missing required request header.' });
    return;
  }
  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin.length > 0) {
    let originHost = '';
    try {
      originHost = new URL(origin).host.toLowerCase();
    } catch {
      res.status(403).json({ error: 'Invalid Origin header.' });
      return;
    }
    const forwardedHost = typeof req.headers['x-forwarded-host'] === 'string'
      ? req.headers['x-forwarded-host'].split(',')[0].trim().toLowerCase()
      : '';
    const directHost = typeof req.headers.host === 'string' ? req.headers.host.toLowerCase() : '';
    const allowed = new Set([forwardedHost, directHost].filter(Boolean));
    if (allowed.size > 0 && !allowed.has(originHost)) {
      res.status(403).json({ error: 'Cross-origin request rejected.' });
      return;
    }
  }
  next();
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const user = getSessionUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  next();
}

function requireChatUser(req: Request, res: Response, next: NextFunction): void {
  const user = getChatSessionUser(req);
  if (!user) {
    res.status(401).json({ error: 'Messaging sign-in required.' });
    return;
  }
  (req as Request & { chatUser: ChatUsername }).chatUser = user;
  next();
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

function getSpotifySetting(): { spotifyPlaylistUrl: string; spotifyEmbedUrl: string | null } {
  const row = db
    .prepare('SELECT value FROM settings WHERE key = ?')
    .get('spotify_playlist_url') as { value: string } | undefined;
  const raw = row?.value || '';
  const parsed = parseSpotifyPlaylistUrl(raw);
  return {
    spotifyPlaylistUrl: parsed.valid ? parsed.canonicalUrl : '',
    spotifyEmbedUrl: parsed.valid ? parsed.embedUrl : null,
  };
}

function generateUniqueSlug(title: string, excludeAlbumId?: string): string {
  const base = slugifyTitle(title);
  let candidate = base;
  let suffix = 2;
  while (true) {
    const existing = excludeAlbumId
      ? (db
          .prepare('SELECT id FROM albums WHERE slug = ? AND id != ?')
          .get(candidate, excludeAlbumId) as { id: string } | undefined)
      : (db.prepare('SELECT id FROM albums WHERE slug = ?').get(candidate) as
          | { id: string }
          | undefined);
    if (!existing) return candidate;
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
}

function listAlbums(onlyPublished: boolean): AlbumSummary[] {
  const whereClause = onlyPublished ? 'WHERE a.published = 1' : '';
  const rows = db
    .prepare(
      `SELECT
        a.id, a.slug, a.title, a.cover_url, a.published, a.sort_order, a.created_at, a.updated_at,
        SUM(CASE WHEN p.category = 'DIGICAM' THEN 1 ELSE 0 END) AS digicam_count,
        SUM(CASE WHEN p.category = 'PHONE' THEN 1 ELSE 0 END) AS phone_count
      FROM albums a
      LEFT JOIN photos p ON p.album_id = a.id
      ${whereClause}
      GROUP BY a.id
      ORDER BY a.sort_order ASC, a.created_at ASC`
    )
    .all() as Array<Record<string, unknown>>;
  return rows.map(mapAlbumRow);
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

void getSessionPepper();

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, service: 'sugumwah', database: 'sqlite' });
});

/* ==================== EXISTING GALLERY & ADMIN ROUTES ==================== */

app.get('/api/public/archive', (_req: Request, res: Response) => {
  const albums = listAlbums(true);
  const spotify = getSpotifySetting();
  res.json({ albums, ...spotify });
});

app.get('/api/public/albums/:slug', (req: Request, res: Response) => {
  const slug = String(req.params.slug || '').trim();
  const albumRow = db
    .prepare(
      `SELECT
        a.id, a.slug, a.title, a.cover_url, a.published, a.sort_order, a.created_at, a.updated_at,
        SUM(CASE WHEN p.category = 'DIGICAM' THEN 1 ELSE 0 END) AS digicam_count,
        SUM(CASE WHEN p.category = 'PHONE' THEN 1 ELSE 0 END) AS phone_count
      FROM albums a
      LEFT JOIN photos p ON p.album_id = a.id
      WHERE a.slug = ? AND a.published = 1
      GROUP BY a.id`
    )
    .get(slug) as Record<string, unknown> | undefined;

  if (!albumRow) {
    res.status(404).json({ error: 'Album not found.' });
    return;
  }

  const album = mapAlbumRow(albumRow);
  const photoRows = db
    .prepare(
      `SELECT id, album_id, category, image_url, caption, sort_order, created_at
       FROM photos
       WHERE album_id = ?
       ORDER BY category ASC, sort_order ASC, created_at ASC`
    )
    .all(album.id) as Array<Record<string, unknown>>;

  res.json({
    ...album,
    photos: photoRows.map(mapPhotoRow),
  });
});

app.get('/api/auth/status', (req: Request, res: Response) => {
  const envPasswordSet = getAdminEnvPassword().length > 0;
  const storedAuth = getStoredAdminAuth();
  const configured = envPasswordSet || Boolean(storedAuth);
  const user = getSessionUser(req);
  res.json({
    authenticated: Boolean(user),
    username: user || '',
    expectedUsername: EXPECTED_USERNAME,
    configured,
    needsSetup: !configured,
  });
});

app.post('/api/auth/setup', verifyOriginAndCsrfHeader, async (req: Request, res: Response) => {
  try {
    if (getAdminEnvPassword().length > 0) {
      res.status(403).json({ error: 'Admin password is managed by server environment secret.' });
      return;
    }
    if (getStoredAdminAuth()) {
      res.status(409).json({ error: 'Admin account is already configured.' });
      return;
    }
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (username !== EXPECTED_USERNAME) {
      res.status(400).json({ error: `Username must be "${EXPECTED_USERNAME}".` });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      return;
    }

    const saltHex = bytesToHex(crypto.randomBytes(16));
    const hashHex = await derivePbkdf2Hex(password, saltHex, PBKDF2_ITERATIONS);
    const result = db
      .prepare(
        'INSERT OR IGNORE INTO admin_auth (id, username, password_hash, password_salt, iterations, created_at) VALUES (1, ?, ?, ?, ?, ?)'
      )
      .run(EXPECTED_USERNAME, hashHex, saltHex, PBKDF2_ITERATIONS, new Date().toISOString());

    if (result.changes !== 1) {
      res.status(409).json({ error: 'Admin account is already configured.' });
      return;
    }

    const token = createSession(EXPECTED_USERNAME);
    res.setHeader('Set-Cookie', buildCookie(COOKIE_NAME, token, Math.floor(SESSION_TTL_MS / 1000)));
    res.json({ ok: true, username: EXPECTED_USERNAME });
  } catch (err) {
    console.error('Setup error:', err);
    res.status(500).json({ error: 'Failed to configure admin password.' });
  }
});

app.post('/api/auth/login', verifyOriginAndCsrfHeader, async (req: Request, res: Response) => {
  try {
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!username || !password) {
      res.status(400).json({ error: 'Username and password are required.' });
      return;
    }

    const envPassword = getAdminEnvPassword();
    let valid = false;

    if (envPassword.length > 0) {
      const userOk = timingSafeEqualString(username, EXPECTED_USERNAME);
      const passOk = timingSafeEqualString(password, envPassword);
      valid = userOk && passOk;
    } else {
      const stored = getStoredAdminAuth();
      if (!stored) {
        res.status(409).json({ error: 'Admin password has not been configured yet.' });
        return;
      }
      const userOk = timingSafeEqualString(username, stored.username);
      const candidateHash = await derivePbkdf2Hex(password, stored.password_salt, stored.iterations);
      const passOk = timingSafeEqualString(candidateHash, stored.password_hash);
      valid = userOk && passOk;
    }

    if (!valid) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }

    const token = createSession(EXPECTED_USERNAME);
    res.setHeader('Set-Cookie', buildCookie(COOKIE_NAME, token, Math.floor(SESSION_TTL_MS / 1000)));
    res.json({ ok: true, username: EXPECTED_USERNAME });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Login failed.' });
  }
});

app.post('/api/auth/logout', verifyOriginAndCsrfHeader, (req: Request, res: Response) => {
  const cookies = parseCookies(req.headers.cookie);
  const rawToken = cookies[COOKIE_NAME];
  if (rawToken) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256Hex(rawToken));
  }
  res.setHeader('Set-Cookie', buildClearNamedCookie(COOKIE_NAME));
  res.json({ ok: true });
});

app.get('/api/admin/overview', requireAdmin, (_req: Request, res: Response) => {
  const albums = listAlbums(false);
  const photoRows = db
    .prepare(
      `SELECT id, album_id, category, image_url, caption, sort_order, created_at
       FROM photos
       ORDER BY album_id ASC, category ASC, sort_order ASC, created_at ASC`
    )
    .all() as Array<Record<string, unknown>>;
  const spotify = getSpotifySetting();
  res.json({
    albums,
    photos: photoRows.map(mapPhotoRow),
    ...spotify,
  });
});

app.post('/api/admin/albums', requireAdmin, verifyOriginAndCsrfHeader, (req: Request, res: Response) => {
  const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
  const coverUrlRaw = typeof req.body?.coverUrl === 'string' ? req.body.coverUrl.trim() : '';
  const published = req.body?.published ? 1 : 0;

  if (!title) {
    res.status(400).json({ error: 'Album title is required.' });
    return;
  }
  if (title.length > 120) {
    res.status(400).json({ error: 'Album title must be 120 characters or fewer.' });
    return;
  }

  let coverUrl = '';
  let warning: string | null = null;
  if (coverUrlRaw) {
    const check = validateImageUrl(coverUrlRaw);
    if (!check.valid) {
      res.status(400).json({ error: `Cover URL invalid: ${check.error}` });
      return;
    }
    coverUrl = check.normalizedUrl;
    warning = check.warning;
  }

  const maxRow = db.prepare('SELECT MAX(sort_order) AS max_order FROM albums').get() as {
    max_order: number | null;
  };
  const sortOrder = maxRow.max_order === null ? 0 : Number(maxRow.max_order) + 1;
  const id = crypto.randomUUID();
  const slug = generateUniqueSlug(title);
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO albums (id, slug, title, cover_url, published, sort_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, slug, title, coverUrl, published, sortOrder, now, now);

  res.status(201).json({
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
  });
});

app.patch('/api/admin/albums/:id', requireAdmin, verifyOriginAndCsrfHeader, (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  const existing = db
    .prepare('SELECT id, slug, title, cover_url, published FROM albums WHERE id = ?')
    .get(id) as
    | { id: string; slug: string; title: string; cover_url: string; published: number }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Album not found.' });
    return;
  }

  let nextTitle = existing.title;
  let nextSlug = existing.slug;
  let nextCoverUrl = existing.cover_url;
  let nextPublished = existing.published;
  let warning: string | null = null;

  if (typeof req.body?.title === 'string') {
    const trimmed = req.body.title.trim();
    if (!trimmed) {
      res.status(400).json({ error: 'Album title cannot be empty.' });
      return;
    }
    if (trimmed.length > 120) {
      res.status(400).json({ error: 'Album title must be 120 characters or fewer.' });
      return;
    }
    nextTitle = trimmed;
    if (trimmed !== existing.title) {
      nextSlug = generateUniqueSlug(trimmed, id);
    }
  }

  if (typeof req.body?.coverUrl === 'string') {
    const trimmed = req.body.coverUrl.trim();
    if (!trimmed) {
      nextCoverUrl = '';
    } else {
      const check = validateImageUrl(trimmed);
      if (!check.valid) {
        res.status(400).json({ error: `Cover URL invalid: ${check.error}` });
        return;
      }
      nextCoverUrl = check.normalizedUrl;
      warning = check.warning;
    }
  }

  if (typeof req.body?.published === 'boolean') {
    nextPublished = req.body.published ? 1 : 0;
  }

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE albums SET title = ?, slug = ?, cover_url = ?, published = ?, updated_at = ? WHERE id = ?`
  ).run(nextTitle, nextSlug, nextCoverUrl, nextPublished, now, id);

  res.json({ ok: true, id, slug: nextSlug, warning });
});

app.delete('/api/admin/albums/:id', requireAdmin, verifyOriginAndCsrfHeader, (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  const result = db.prepare('DELETE FROM albums WHERE id = ?').run(id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Album not found.' });
    return;
  }
  res.json({ ok: true });
});

app.post('/api/admin/albums/reorder', requireAdmin, verifyOriginAndCsrfHeader, (req: Request, res: Response) => {
  const orderedIds = req.body?.orderedIds;
  if (!Array.isArray(orderedIds) || orderedIds.some((v) => typeof v !== 'string')) {
    res.status(400).json({ error: 'orderedIds must be an array of album IDs.' });
    return;
  }
  const stmt = db.prepare('UPDATE albums SET sort_order = ?, updated_at = ? WHERE id = ?');
  const now = new Date().toISOString();
  db.exec('BEGIN TRANSACTION;');
  try {
    orderedIds.forEach((albumId, idx) => {
      stmt.run(idx, now, albumId);
    });
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
  res.json({ ok: true });
});

app.post('/api/admin/albums/:id/photos', requireAdmin, verifyOriginAndCsrfHeader, (req: Request, res: Response) => {
  const albumId = String(req.params.id || '').trim();
  const albumExists = db.prepare('SELECT id FROM albums WHERE id = ?').get(albumId);
  if (!albumExists) {
    res.status(404).json({ error: 'Album not found.' });
    return;
  }

  const categoryRaw = req.body?.category;
  if (categoryRaw !== 'DIGICAM' && categoryRaw !== 'PHONE') {
    res.status(400).json({ error: 'Category must be DIGICAM or PHONE.' });
    return;
  }
  const category: PhotoCategory = categoryRaw;
  const caption = typeof req.body?.caption === 'string' ? req.body.caption.trim().slice(0, 240) : '';
  const urlsInput = req.body?.urls;

  if (!Array.isArray(urlsInput) || urlsInput.length === 0) {
    res.status(400).json({ error: 'Provide at least one image URL.' });
    return;
  }
  if (urlsInput.length > 200) {
    res.status(400).json({ error: 'Cannot add more than 200 URLs in a single batch.' });
    return;
  }

  const warnings: string[] = [];
  const validatedUrls: string[] = [];
  for (const item of urlsInput) {
    if (typeof item !== 'string') {
      res.status(400).json({ error: 'All photo URLs must be strings.' });
      return;
    }
    const check = validateImageUrl(item);
    if (!check.valid) {
      res.status(400).json({ error: `Invalid URL "${item.slice(0, 80)}": ${check.error}` });
      return;
    }
    validatedUrls.push(check.normalizedUrl);
    if (check.warning) {
      warnings.push(`${check.normalizedUrl}: ${check.warning}`);
    }
  }

  const maxRow = db
    .prepare('SELECT MAX(sort_order) AS max_order FROM photos WHERE album_id = ? AND category = ?')
    .get(albumId, category) as { max_order: number | null };
  let nextOrder = maxRow.max_order === null ? 0 : Number(maxRow.max_order) + 1;
  const now = new Date().toISOString();
  const created: Photo[] = [];

  const insertStmt = db.prepare(
    `INSERT INTO photos (id, album_id, category, image_url, caption, sort_order, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );

  db.exec('BEGIN TRANSACTION;');
  try {
    for (const url of validatedUrls) {
      const photoId = crypto.randomUUID();
      const photoCaption = validatedUrls.length === 1 ? caption : '';
      insertStmt.run(photoId, albumId, category, url, photoCaption, nextOrder, now);
      created.push({
        id: photoId,
        albumId,
        category,
        imageUrl: url,
        caption: photoCaption,
        sortOrder: nextOrder,
        createdAt: now,
      });
      nextOrder += 1;
    }
    db.prepare('UPDATE albums SET updated_at = ? WHERE id = ?').run(now, albumId);
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  res.status(201).json({ photos: created, warnings });
});

app.patch('/api/admin/photos/:id', requireAdmin, verifyOriginAndCsrfHeader, (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  const existing = db
    .prepare('SELECT id, album_id, category, image_url, caption FROM photos WHERE id = ?')
    .get(id) as
    | { id: string; album_id: string; category: PhotoCategory; image_url: string; caption: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Photo not found.' });
    return;
  }

  let nextUrl = existing.image_url;
  let nextCategory: PhotoCategory = existing.category;
  let nextCaption = existing.caption;
  let warning: string | null = null;

  if (typeof req.body?.imageUrl === 'string') {
    const check = validateImageUrl(req.body.imageUrl);
    if (!check.valid) {
      res.status(400).json({ error: `Invalid URL: ${check.error}` });
      return;
    }
    nextUrl = check.normalizedUrl;
    warning = check.warning;
  }

  if (req.body?.category !== undefined) {
    if (req.body.category !== 'DIGICAM' && req.body.category !== 'PHONE') {
      res.status(400).json({ error: 'Category must be DIGICAM or PHONE.' });
      return;
    }
    nextCategory = req.body.category;
  }

  if (typeof req.body?.caption === 'string') {
    nextCaption = req.body.caption.trim().slice(0, 240);
  }

  const now = new Date().toISOString();
  db.prepare('UPDATE photos SET image_url = ?, category = ?, caption = ? WHERE id = ?').run(
    nextUrl,
    nextCategory,
    nextCaption,
    id
  );
  db.prepare('UPDATE albums SET updated_at = ? WHERE id = ?').run(now, existing.album_id);

  res.json({ ok: true, warning });
});

app.delete('/api/admin/photos/:id', requireAdmin, verifyOriginAndCsrfHeader, (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  const existing = db.prepare('SELECT album_id FROM photos WHERE id = ?').get(id) as
    | { album_id: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Photo not found.' });
    return;
  }
  db.prepare('DELETE FROM photos WHERE id = ?').run(id);
  db.prepare('UPDATE albums SET updated_at = ? WHERE id = ?').run(
    new Date().toISOString(),
    existing.album_id
  );
  res.json({ ok: true });
});

app.post('/api/admin/photos/reorder', requireAdmin, verifyOriginAndCsrfHeader, (req: Request, res: Response) => {
  const orderedIds = req.body?.orderedIds;
  if (!Array.isArray(orderedIds) || orderedIds.some((v) => typeof v !== 'string')) {
    res.status(400).json({ error: 'orderedIds must be an array of photo IDs.' });
    return;
  }
  const stmt = db.prepare('UPDATE photos SET sort_order = ? WHERE id = ?');
  db.exec('BEGIN TRANSACTION;');
  try {
    orderedIds.forEach((photoId, idx) => {
      stmt.run(idx, photoId);
    });
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
  res.json({ ok: true });
});

app.put('/api/admin/settings/spotify', requireAdmin, verifyOriginAndCsrfHeader, (req: Request, res: Response) => {
  const raw = typeof req.body?.url === 'string' ? req.body.url : '';
  const parsed = parseSpotifyPlaylistUrl(raw);
  if (!parsed.valid) {
    res.status(400).json({ error: parsed.error || 'Invalid Spotify playlist URL.' });
    return;
  }
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO settings (key, value, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).run('spotify_playlist_url', parsed.canonicalUrl, now);

  res.json({
    ok: true,
    spotifyPlaylistUrl: parsed.canonicalUrl,
    spotifyEmbedUrl: parsed.embedUrl,
  });
});

/* ==================== DIARY ROUTES (separate table) ==================== */

app.get('/api/diary', (_req: Request, res: Response) => {
  const rows = db
    .prepare(
      `SELECT id, title, entry_date, content, pages_json, created_at, updated_at
       FROM diary_entries
       ORDER BY entry_date DESC, updated_at DESC`
    )
    .all() as Array<Record<string, unknown>>;
  res.json({ entries: rows.map(mapDiaryRow) });
});

app.post('/api/diary', verifyOriginAndCsrfHeader, (req: Request, res: Response) => {
  const titleRaw = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
  const title = (titleRaw || 'Untitled').slice(0, 160);
  const entryDateRaw = typeof req.body?.entryDate === 'string' ? req.body.entryDate.trim() : '';
  const entryDate = DATE_RE.test(entryDateRaw) ? entryDateRaw : new Date().toISOString().slice(0, 10);
  const content = typeof req.body?.content === 'string' ? req.body.content.slice(0, 50_000) : '';
  const pages = sanitizeDiaryPages(req.body?.pages);
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO diary_entries (id, title, entry_date, content, pages_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, title, entryDate, content, JSON.stringify(pages), now, now);

  res.status(201).json({
    entry: {
      id,
      title,
      entryDate,
      content,
      pages,
      createdAt: now,
      updatedAt: now,
    },
  });
});

app.put('/api/diary/:id', verifyOriginAndCsrfHeader, (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  const existing = db
    .prepare(
      'SELECT id, title, entry_date, content, pages_json, created_at, updated_at FROM diary_entries WHERE id = ?'
    )
    .get(id) as Record<string, unknown> | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Diary entry not found.' });
    return;
  }

  const nextTitle =
    typeof req.body?.title === 'string'
      ? (req.body.title.trim() || 'Untitled').slice(0, 160)
      : String(existing.title);
  const nextDate =
    typeof req.body?.entryDate === 'string' && DATE_RE.test(req.body.entryDate.trim())
      ? req.body.entryDate.trim()
      : String(existing.entry_date);
  const nextContent =
    typeof req.body?.content === 'string'
      ? req.body.content.slice(0, 50_000)
      : String(existing.content);
  const nextPages =
    req.body?.pages !== undefined
      ? sanitizeDiaryPages(req.body.pages)
      : mapDiaryRow(existing).pages;
  const now = new Date().toISOString();

  db.prepare(
    `UPDATE diary_entries
     SET title = ?, entry_date = ?, content = ?, pages_json = ?, updated_at = ?
     WHERE id = ?`
  ).run(nextTitle, nextDate, nextContent, JSON.stringify(nextPages), now, id);

  res.json({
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
});

app.delete('/api/diary/:id', verifyOriginAndCsrfHeader, (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  const result = db.prepare('DELETE FROM diary_entries WHERE id = ?').run(id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Diary entry not found.' });
    return;
  }
  res.json({ ok: true });
});

/* ==================== PRIVATE MESSAGING (sugupa & suguma ONLY) ==================== */

app.get('/api/chat/auth/status', (req: Request, res: Response) => {
  const envManaged =
    getMessagingEnvPasswordHash().length > 0 || getMessagingEnvPassword().length > 0;
  const stored = getStoredMessagingAuth();
  const configured = envManaged || Boolean(stored);
  const user = getChatSessionUser(req);
  res.json({
    authenticated: Boolean(user),
    username: user || '',
    partner: user ? getPartnerUsername(user) : '',
    configured,
    needsSetup: !configured,
  });
});

// One-time shared password setup if neither MESSAGING_PASSWORD_HASH nor MESSAGING_PASSWORD is set
app.post('/api/chat/auth/setup', verifyOriginAndCsrfHeader, async (req: Request, res: Response) => {
  try {
    if (getMessagingEnvPasswordHash().length > 0 || getMessagingEnvPassword().length > 0) {
      res.status(403).json({ error: 'Messaging password is managed by server environment secret.' });
      return;
    }
    if (getStoredMessagingAuth()) {
      res.status(409).json({ error: 'Messaging password is already configured.' });
      return;
    }

    const username = req.body?.username;
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!isChatUsername(username)) {
      res.status(400).json({ error: 'Only sugupa and suguma accounts are permitted.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters long.' });
      return;
    }

    const saltHex = bytesToHex(crypto.randomBytes(16));
    const hashHex = await derivePbkdf2Hex(password, saltHex, PBKDF2_ITERATIONS);
    const result = db
      .prepare(
        'INSERT OR IGNORE INTO messaging_auth (id, password_hash, password_salt, iterations, created_at) VALUES (1, ?, ?, ?, ?)'
      )
      .run(hashHex, saltHex, PBKDF2_ITERATIONS, new Date().toISOString());

    if (result.changes !== 1) {
      res.status(409).json({ error: 'Messaging password is already configured.' });
      return;
    }

    const token = createChatSession(username);
    touchChatPresence(username);
    res.setHeader(
      'Set-Cookie',
      buildCookie(CHAT_COOKIE_NAME, token, Math.floor(CHAT_SESSION_TTL_MS / 1000))
    );
    res.json({ ok: true, username });
  } catch (err) {
    console.error('Chat setup error:', err);
    res.status(500).json({ error: 'Failed to configure messaging password.' });
  }
});

// Login strictly for sugupa or suguma using the shared password
app.post('/api/chat/auth/login', verifyOriginAndCsrfHeader, async (req: Request, res: Response) => {
  try {
    const username = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!isChatUsername(username)) {
      res.status(401).json({ error: 'Only sugupa and suguma accounts exist.' });
      return;
    }
    if (!password) {
      res.status(400).json({ error: 'Password is required.' });
      return;
    }

    const envHashRaw = getMessagingEnvPasswordHash();
    const envPassword = getMessagingEnvPassword();
    let valid = false;

    if (envHashRaw.length > 0) {
      const parsedHash = parsePbkdf2EnvHash(envHashRaw);
      if (!parsedHash) {
        res.status(500).json({ error: 'Server MESSAGING_PASSWORD_HASH format is invalid.' });
        return;
      }
      const candidateHash = await derivePbkdf2Hex(
        password,
        parsedHash.saltHex,
        parsedHash.iterations
      );
      valid = timingSafeEqualString(candidateHash, parsedHash.hashHex);
    } else if (envPassword.length > 0) {
      // Never compare plaintext directly: derive/sync a salted PBKDF2-SHA256 hash in messaging_auth
      const authRow = await syncEnvMessagingAuthHash(envPassword);
      const candidateHash = await derivePbkdf2Hex(
        password,
        authRow.password_salt,
        authRow.iterations
      );
      valid = timingSafeEqualString(candidateHash, authRow.password_hash);
    } else {
      const stored = getStoredMessagingAuth();
      if (!stored) {
        res.status(409).json({ error: 'Messaging password has not been configured yet.' });
        return;
      }
      const candidateHash = await derivePbkdf2Hex(password, stored.password_salt, stored.iterations);
      valid = timingSafeEqualString(candidateHash, stored.password_hash);
    }

    if (!valid) {
      res.status(401).json({ error: 'Invalid password.' });
      return;
    }

    const token = createChatSession(username);
    touchChatPresence(username);
    res.setHeader(
      'Set-Cookie',
      buildCookie(CHAT_COOKIE_NAME, token, Math.floor(CHAT_SESSION_TTL_MS / 1000))
    );
    res.json({ ok: true, username });
  } catch (err) {
    console.error('Chat login error:', err);
    res.status(500).json({ error: 'Sign-in failed.' });
  }
});

app.post('/api/chat/auth/logout', verifyOriginAndCsrfHeader, (req: Request, res: Response) => {
  const user = getChatSessionUser(req);
  const cookies = parseCookies(req.headers.cookie);
  const rawToken = cookies[CHAT_COOKIE_NAME];
  if (rawToken) {
    db.prepare('DELETE FROM chat_sessions WHERE token_hash = ?').run(sha256Hex(rawToken));
  }
  if (user) {
    clearChatPresence(user);
  }
  res.setHeader('Set-Cookie', buildClearNamedCookie(CHAT_COOKIE_NAME));
  res.json({ ok: true });
});

app.get('/api/chat/sync', requireChatUser, (req: Request, res: Response) => {
  const me = (req as Request & { chatUser: ChatUsername }).chatUser;
  const partnerName = getPartnerUsername(me);
  touchChatPresence(me);

  const presenceRow = db
    .prepare('SELECT last_seen_at FROM chat_presence WHERE username = ?')
    .get(partnerName) as { last_seen_at: string } | undefined;
  const lastSeenAt = presenceRow?.last_seen_at || null;
  const online = Boolean(
    lastSeenAt && Date.now() - Date.parse(lastSeenAt) <= ONLINE_WINDOW_MS
  );

  const rows = db
    .prepare(
      `SELECT id, sender, recipient, body, image_url, created_at, read_at, deleted_at
       FROM chat_messages
       WHERE (sender = ? AND recipient = ?) OR (sender = ? AND recipient = ?)
       ORDER BY created_at ASC
       LIMIT 300`
    )
    .all(me, partnerName, partnerName, me) as Array<Record<string, unknown>>;

  res.json({
    me,
    partner: {
      username: partnerName,
      online,
      lastSeenAt,
    },
    messages: rows.map(mapChatMessageRow),
    serverTime: new Date().toISOString(),
  });
});

app.post('/api/chat/messages', requireChatUser, verifyOriginAndCsrfHeader, (req: Request, res: Response) => {
  const me = (req as Request & { chatUser: ChatUsername }).chatUser;
  const recipient = getPartnerUsername(me);
  const body = typeof req.body?.body === 'string' ? req.body.body.trim().slice(0, 4000) : '';
  const imageUrlRaw = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim() : '';

  if (imageUrlRaw && !isSafeChatImageUrl(imageUrlRaw)) {
    res.status(400).json({ error: 'Image must be an https:// URL or a supported compressed image (JPEG/PNG/WebP/GIF under 350 KB).' });
    return;
  }

  if (!body && !imageUrlRaw) {
    res.status(400).json({ error: 'Write a message or attach an image.' });
    return;
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO chat_messages (id, sender, recipient, body, image_url, created_at, read_at, deleted_at)
     VALUES (?, ?, ?, ?, ?, ?, NULL, NULL)`
  ).run(id, me, recipient, body, imageUrlRaw, now);
  touchChatPresence(me);

  res.status(201).json({
    message: {
      id,
      sender: me,
      recipient,
      body,
      imageUrl: imageUrlRaw,
      createdAt: now,
      readAt: null,
      deletedAt: null,
    },
  });
});

app.post('/api/chat/read', requireChatUser, verifyOriginAndCsrfHeader, (req: Request, res: Response) => {
  const me = (req as Request & { chatUser: ChatUsername }).chatUser;
  const readAt = new Date().toISOString();
  db.prepare(
    `UPDATE chat_messages
     SET read_at = ?
     WHERE recipient = ? AND read_at IS NULL AND deleted_at IS NULL`
  ).run(readAt, me);
  touchChatPresence(me);
  res.json({ ok: true, readAt });
});

app.delete('/api/chat/messages/:id', requireChatUser, verifyOriginAndCsrfHeader, (req: Request, res: Response) => {
  const me = (req as Request & { chatUser: ChatUsername }).chatUser;
  const id = String(req.params.id || '').trim();
  const existing = db
    .prepare('SELECT id, sender FROM chat_messages WHERE id = ?')
    .get(id) as { id: string; sender: string } | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Message not found.' });
    return;
  }
  if (existing.sender !== me) {
    res.status(403).json({ error: 'You can only delete your own messages.' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE chat_messages
     SET body = '', image_url = '', deleted_at = ?
     WHERE id = ? AND sender = ?`
  ).run(now, id, me);

  res.json({ ok: true });
});

/* ==================== WEBSITE STUDIO ROUTES (Admin write, Public published read) ==================== */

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

app.get('/api/public/studio', (_req: Request, res: Response) => {
  const rows = db
    .prepare('SELECT scope, published_json FROM site_studio_configs')
    .all() as Array<Record<string, unknown>>;
  const configs: Record<StudioScope, StudioConfig> = {
    global: createEmptyStudioConfig(),
    home: createEmptyStudioConfig(),
    gallery: createEmptyStudioConfig(),
    diary: createEmptyStudioConfig(),
    messages: createEmptyStudioConfig(),
  };
  for (const row of rows) {
    if (isStudioScope(row.scope)) {
      configs[row.scope] = parseStoredStudioConfig(row.published_json);
    }
  }
  res.json({ configs });
});

app.get('/api/public/studio/assets/:id', (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  const row = db
    .prepare('SELECT mime_type, data_base64 FROM studio_assets WHERE id = ?')
    .get(id) as { mime_type: string; data_base64: string } | undefined;
  if (!row) {
    res.status(404).json({ error: 'Asset not found.' });
    return;
  }
  const mime = String(row.mime_type || 'application/octet-stream');
  const bytes = Buffer.from(String(row.data_base64 || ''), 'base64');
  res.setHeader('Content-Type', mime);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  if (mime === 'image/svg+xml') {
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
  }
  res.send(bytes);
});

app.get('/api/admin/studio', requireAdmin, (_req: Request, res: Response) => {
  const rows = db
    .prepare(
      `SELECT scope, draft_json, published_json, previous_published_json, draft_updated_at, published_at, published_version
       FROM site_studio_configs`
    )
    .all() as Array<Record<string, unknown>>;
  const byScope = new Map<StudioScope, Record<string, unknown>>();
  for (const row of rows) {
    if (isStudioScope(row.scope)) byScope.set(row.scope, row);
  }
  const scopes = STUDIO_SCOPES.map((s) => mapStudioScopeRow(s, byScope.get(s)));
  const revRows = db
    .prepare(
      `SELECT id, scope, label, created_at
       FROM site_studio_revisions
       ORDER BY created_at DESC
       LIMIT 30`
    )
    .all() as Array<Record<string, unknown>>;
  const revisions: StudioRevision[] = revRows
    .filter((r) => isStudioScope(r.scope))
    .map((r) => ({
      id: String(r.id),
      scope: r.scope as StudioScope,
      label: String(r.label ?? ''),
      createdAt: String(r.created_at),
    }));
  const assetRows = db
    .prepare(
      `SELECT id, name, kind, mime_type, folder, tags, favorite, byte_size, created_at
       FROM studio_assets
       ORDER BY favorite DESC, created_at DESC`
    )
    .all() as Array<Record<string, unknown>>;
  const assets = assetRows.map(mapStudioAssetRow);
  const presetRows = db
    .prepare(
      `SELECT id, name, folder, preset_json, created_at
       FROM studio_presets
       ORDER BY created_at DESC`
    )
    .all() as Array<Record<string, unknown>>;
  const presets = presetRows
    .map(mapStudioPresetRow)
    .filter((p): p is StudioPreset => p !== null);
  res.json({ scopes, revisions, assets, presets });
});

app.post('/api/admin/studio/assets', requireAdmin, verifyOriginAndCsrfHeader, (req: Request, res: Response) => {
  const nameRaw = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const kindRaw = req.body?.kind === 'font' ? 'font' : 'image';
  const rawMime = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim().toLowerCase() : '';
  const folder = typeof req.body?.folder === 'string' && req.body.folder.trim()
    ? req.body.folder.trim().slice(0, 48)
    : kindRaw === 'font'
      ? 'Fonts'
      : 'Uploads';
  const tags = typeof req.body?.tags === 'string' ? req.body.tags.trim().slice(0, 160) : '';
  const rawBase64 = typeof req.body?.dataBase64 === 'string' ? req.body.dataBase64.trim() : '';

  if (!nameRaw || !rawBase64) {
    res.status(400).json({ error: 'Asset name and file data are required.' });
    return;
  }

  const cleanBase64 = rawBase64.includes(',') ? rawBase64.slice(rawBase64.indexOf(',') + 1) : rawBase64;
  if (!/^[A-Za-z0-9+/=\s]+$/.test(cleanBase64)) {
    res.status(400).json({ error: 'Invalid base64 payload.' });
    return;
  }

  let buf = Buffer.from(cleanBase64, 'base64');
  if (buf.byteLength === 0 || buf.byteLength > MAX_STUDIO_ASSET_BYTES) {
    res.status(400).json({ error: 'File must be between 1 byte and 600 KB.' });
    return;
  }

  let finalMime: string | null = null;
  if (kindRaw === 'font') {
    if (rawMime && !ALLOWED_FONT_MIMES.has(rawMime)) {
      res.status(400).json({ error: 'Unsupported font MIME type. Upload .woff2, .woff, .ttf, or .otf.' });
      return;
    }
    finalMime = detectFontMimeFromHeader(buf, nameRaw);
    if (!finalMime) {
      res.status(400).json({ error: 'Invalid font binary header. Upload a real .woff2, .woff, .ttf, or .otf file.' });
      return;
    }
  } else {
    finalMime = normalizeImageMime(rawMime, nameRaw);
    if (!finalMime) {
      res.status(400).json({ error: 'Unsupported image type. Upload PNG, JPG, SVG, GIF, or WebP.' });
      return;
    }
    if (finalMime === 'image/svg+xml') {
      const sanitized = sanitizeUploadedSvg(buf.toString('utf8'));
      if (!sanitized.includes('<svg')) {
        res.status(400).json({ error: 'Uploaded SVG does not contain a valid <svg> element.' });
        return;
      }
      buf = Buffer.from(sanitized, 'utf8');
    }
  }

  const id = crypto.randomUUID();
  const safeName = nameRaw.slice(0, 80);
  const storedBase64 = buf.toString('base64');
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO studio_assets (id, name, kind, mime_type, folder, tags, favorite, data_base64, byte_size, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`
  ).run(id, safeName, kindRaw, finalMime, folder, tags, storedBase64, buf.byteLength, now);

  res.status(201).json({
    asset: {
      id,
      name: safeName,
      kind: kindRaw,
      mimeType: finalMime,
      folder,
      tags,
      favorite: false,
      byteSize: buf.byteLength,
      url: `/api/public/studio/assets/${encodeURIComponent(id)}`,
      createdAt: now,
    } satisfies StudioAsset,
  });
});

app.patch('/api/admin/studio/assets/:id', requireAdmin, verifyOriginAndCsrfHeader, (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  const existing = db
    .prepare(
      'SELECT id, name, kind, mime_type, folder, tags, favorite, byte_size, created_at FROM studio_assets WHERE id = ?'
    )
    .get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Asset not found.' });
    return;
  }
  const nextName =
    typeof req.body?.name === 'string' && req.body.name.trim()
      ? req.body.name.trim().slice(0, 80)
      : String(existing.name);
  const nextFolder =
    typeof req.body?.folder === 'string' && req.body.folder.trim()
      ? req.body.folder.trim().slice(0, 48)
      : String(existing.folder);
  const nextTags =
    typeof req.body?.tags === 'string'
      ? req.body.tags.trim().slice(0, 160)
      : String(existing.tags ?? '');
  const nextFavorite =
    typeof req.body?.favorite === 'boolean'
      ? req.body.favorite
        ? 1
        : 0
      : Number(existing.favorite ?? 0);

  db.prepare(
    'UPDATE studio_assets SET name = ?, folder = ?, tags = ?, favorite = ? WHERE id = ?'
  ).run(nextName, nextFolder, nextTags, nextFavorite, id);

  res.json({
    asset: mapStudioAssetRow({
      ...existing,
      name: nextName,
      folder: nextFolder,
      tags: nextTags,
      favorite: nextFavorite,
    }),
  });
});

app.delete('/api/admin/studio/assets/:id', requireAdmin, verifyOriginAndCsrfHeader, (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  const result = db.prepare('DELETE FROM studio_assets WHERE id = ?').run(id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Asset not found.' });
    return;
  }
  res.json({ ok: true });
});

app.post('/api/admin/studio/presets', requireAdmin, verifyOriginAndCsrfHeader, (req: Request, res: Response) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 80) : '';
  const folder = typeof req.body?.folder === 'string' && req.body.folder.trim()
    ? req.body.folder.trim().slice(0, 48)
    : 'Saved';
  const cleanElement = sanitizeStudioElement(req.body?.element);
  if (!name || !cleanElement) {
    res.status(400).json({ error: 'Preset name and valid element are required.' });
    return;
  }
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO studio_presets (id, name, folder, preset_json, created_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run(id, name, folder, JSON.stringify(cleanElement), now);
  res.status(201).json({
    preset: { id, name, folder, element: cleanElement, createdAt: now } satisfies StudioPreset,
  });
});

app.delete('/api/admin/studio/presets/:id', requireAdmin, verifyOriginAndCsrfHeader, (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  const result = db.prepare('DELETE FROM studio_presets WHERE id = ?').run(id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Preset not found.' });
    return;
  }
  res.json({ ok: true });
});

app.put('/api/admin/studio/:scope/draft', requireAdmin, verifyOriginAndCsrfHeader, (req: Request, res: Response) => {
  const scope = req.params.scope;
  if (!isStudioScope(scope)) {
    res.status(400).json({ error: 'Invalid studio scope.' });
    return;
  }
  const cleanConfig = sanitizeStudioConfig(req.body?.config);
  const draftJson = JSON.stringify(cleanConfig);
  const emptyJson = JSON.stringify(createEmptyStudioConfig());
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO site_studio_configs (scope, draft_json, published_json, previous_published_json, draft_updated_at, published_at, published_version)
     VALUES (?, ?, ?, NULL, ?, NULL, 0)
     ON CONFLICT(scope) DO UPDATE SET draft_json = excluded.draft_json, draft_updated_at = excluded.draft_updated_at`
  ).run(scope, draftJson, emptyJson, now);

  const row = db
    .prepare(
      `SELECT scope, draft_json, published_json, previous_published_json, draft_updated_at, published_at, published_version
       FROM site_studio_configs WHERE scope = ?`
    )
    .get(scope) as Record<string, unknown> | undefined;
  res.json({ record: mapStudioScopeRow(scope, row) });
});

app.post('/api/admin/studio/:scope/publish', requireAdmin, verifyOriginAndCsrfHeader, (req: Request, res: Response) => {
  const scope = req.params.scope;
  if (!isStudioScope(scope)) {
    res.status(400).json({ error: 'Invalid studio scope.' });
    return;
  }
  const existing = db
    .prepare(
      `SELECT draft_json, published_json, published_version
       FROM site_studio_configs WHERE scope = ?`
    )
    .get(scope) as
    | { draft_json: string; published_json: string; published_version: number }
    | undefined;

  const cleanConfig =
    req.body?.config !== undefined
      ? sanitizeStudioConfig(req.body.config)
      : existing
        ? parseStoredStudioConfig(existing.draft_json)
        : createEmptyStudioConfig();
  const nextJson = JSON.stringify(cleanConfig);
  const prevPublishedJson = existing ? existing.published_json : null;
  const nextVersion = existing ? Number(existing.published_version) + 1 : 1;
  const now = new Date().toISOString();
  const label = typeof req.body?.label === 'string' && req.body.label.trim()
    ? req.body.label.trim().slice(0, 80)
    : `v${nextVersion}`;

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare(
      `INSERT INTO site_studio_configs (scope, draft_json, published_json, previous_published_json, draft_updated_at, published_at, published_version)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(scope) DO UPDATE SET
         draft_json = excluded.draft_json,
         published_json = excluded.published_json,
         previous_published_json = excluded.previous_published_json,
         draft_updated_at = excluded.draft_updated_at,
         published_at = excluded.published_at,
         published_version = excluded.published_version`
    ).run(scope, nextJson, nextJson, prevPublishedJson, now, now, nextVersion);

    db.prepare(
      `INSERT INTO site_studio_revisions (id, scope, snapshot_json, label, created_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(crypto.randomUUID(), scope, nextJson, label, now);
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  const row = db
    .prepare(
      `SELECT scope, draft_json, published_json, previous_published_json, draft_updated_at, published_at, published_version
       FROM site_studio_configs WHERE scope = ?`
    )
    .get(scope) as Record<string, unknown> | undefined;
  res.json({ record: mapStudioScopeRow(scope, row) });
});

app.post('/api/admin/studio/:scope/revert', requireAdmin, verifyOriginAndCsrfHeader, (req: Request, res: Response) => {
  const scope = req.params.scope;
  if (!isStudioScope(scope)) {
    res.status(400).json({ error: 'Invalid studio scope.' });
    return;
  }
  const existing = db
    .prepare(
      `SELECT published_json, previous_published_json, published_version
       FROM site_studio_configs WHERE scope = ?`
    )
    .get(scope) as
    | { published_json: string; previous_published_json: string | null; published_version: number }
    | undefined;

  if (!existing || !existing.previous_published_json) {
    res.status(400).json({ error: 'No previous published version available to revert.' });
    return;
  }

  const now = new Date().toISOString();
  const nextVersion = Number(existing.published_version) + 1;
  db.prepare(
    `UPDATE site_studio_configs
     SET draft_json = ?, published_json = ?, previous_published_json = ?, draft_updated_at = ?, published_at = ?, published_version = ?
     WHERE scope = ?`
  ).run(
    existing.previous_published_json,
    existing.previous_published_json,
    existing.published_json,
    now,
    now,
    nextVersion,
    scope
  );

  const row = db
    .prepare(
      `SELECT scope, draft_json, published_json, previous_published_json, draft_updated_at, published_at, published_version
       FROM site_studio_configs WHERE scope = ?`
    )
    .get(scope) as Record<string, unknown> | undefined;
  res.json({ record: mapStudioScopeRow(scope, row) });
});

// Catch unknown API routes before SPA fallback
app.all('/api/*', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API route not found.' });
});

async function startServer(): Promise<void> {
  if (process.env.NODE_ENV === 'production' && fs.existsSync(DIST_DIR)) {
    app.use(express.static(DIST_DIR));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Sugumwah server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Sugumwah server:', err);
  process.exit(1);
});
