import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import type { AlbumSummary, Photo, PhotoCategory } from './types.ts';
import { parseSpotifyPlaylistUrl, slugifyTitle, validateImageUrl } from './urls.ts';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const DB_PATH = path.resolve(__dirname, process.env.SQLITE_DB_PATH || 'sugumwah.sqlite');
const SCHEMA_PATH = path.resolve(__dirname, 'schema.sql');
const DIST_DIR = path.resolve(__dirname, 'dist');
const COOKIE_NAME = 'sugumwah_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const EXPECTED_USERNAME = (process.env.ADMIN_USERNAME || 'sugumwah').trim();
const PBKDF2_ITERATIONS = 100_000;
const FALLBACK_PEPPER = crypto.randomBytes(32).toString('hex');

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');
db.exec(fs.readFileSync(SCHEMA_PATH, 'utf8'));

function getAdminEnvPassword(): string {
  return (process.env.ADMIN_PASSWORD || '').trim();
}

function getSessionPepper(): string {
  return (process.env.SESSION_SECRET || '').trim() || FALLBACK_PEPPER;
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

function buildSessionCookie(token: string, maxAgeSeconds: number): string {
  return `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${maxAgeSeconds}`;
}

function buildClearCookie(): string {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0`;
}

function cleanupExpiredSessions(): void {
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());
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

// Security headers for API responses
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Keep session pepper initialized without ever printing it
void getSessionPepper();

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, service: 'sugumwah', database: 'sqlite' });
});

// Public archive endpoint (published albums only)
app.get('/api/public/archive', (_req: Request, res: Response) => {
  const albums = listAlbums(true);
  const spotify = getSpotifySetting();
  res.json({ albums, ...spotify });
});

// Public album detail endpoint (published album only)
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

// Auth status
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

// First-run admin password setup (only available if ADMIN_PASSWORD env is unset and no hash saved)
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
    res.setHeader('Set-Cookie', buildSessionCookie(token, Math.floor(SESSION_TTL_MS / 1000)));
    res.json({ ok: true, username: EXPECTED_USERNAME });
  } catch (err) {
    console.error('Setup error:', err);
    res.status(500).json({ error: 'Failed to configure admin password.' });
  }
});

// Login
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
    res.setHeader('Set-Cookie', buildSessionCookie(token, Math.floor(SESSION_TTL_MS / 1000)));
    res.json({ ok: true, username: EXPECTED_USERNAME });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Login failed.' });
  }
});

// Logout
app.post('/api/auth/logout', verifyOriginAndCsrfHeader, (req: Request, res: Response) => {
  const cookies = parseCookies(req.headers.cookie);
  const rawToken = cookies[COOKIE_NAME];
  if (rawToken) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256Hex(rawToken));
  }
  res.setHeader('Set-Cookie', buildClearCookie());
  res.json({ ok: true });
});

// Admin overview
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

// Create album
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

// Update album (rename, cover URL, publish/unpublish)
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

// Delete album
app.delete('/api/admin/albums/:id', requireAdmin, verifyOriginAndCsrfHeader, (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  const result = db.prepare('DELETE FROM albums WHERE id = ?').run(id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Album not found.' });
    return;
  }
  res.json({ ok: true });
});

// Reorder albums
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

// Add single or multiple photos to an album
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

// Edit photo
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

// Delete photo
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

// Reorder photos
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

// Update Spotify playlist URL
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
