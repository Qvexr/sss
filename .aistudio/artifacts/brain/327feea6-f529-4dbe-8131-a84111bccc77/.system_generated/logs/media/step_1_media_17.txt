import type { AlbumSummary, Photo, PhotoCategory } from './types.ts';
import { parseSpotifyPlaylistUrl, slugifyTitle, validateImageUrl } from './urls.ts';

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
  SESSION_SECRET?: string;
}

const COOKIE_NAME = 'sugumwah_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const PBKDF2_ITERATIONS = 100_000;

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

function buildSessionCookie(token: string, maxAgeSeconds: number): string {
  return `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${maxAgeSeconds}`;
}

function buildClearCookie(): string {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0`;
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
          { 'Set-Cookie': buildSessionCookie(token, Math.floor(SESSION_TTL_MS / 1000)) }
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
          { 'Set-Cookie': buildSessionCookie(token, Math.floor(SESSION_TTL_MS / 1000)) }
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
        return jsonResponse({ ok: true }, 200, { 'Set-Cookie': buildClearCookie() });
      }

      // All /api/admin/* endpoints require authentication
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

      return jsonResponse({ error: 'API route not found.' }, 404);
    } catch (err) {
      console.error('Worker API error:', err);
      return jsonResponse({ error: 'Internal server error.' }, 500);
    }
  },
};
