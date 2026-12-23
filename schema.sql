-- Sugumwah Cloudflare D1 / SQLite Schema (full schema for fresh installs)
-- Existing production databases should run migration_001_diary.sql and migration_002_messaging.sql
-- instead of dropping or recreating tables.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS albums (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  cover_url TEXT NOT NULL DEFAULT '',
  published INTEGER NOT NULL DEFAULT 0 CHECK (published IN (0, 1)),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS photos (
  id TEXT PRIMARY KEY,
  album_id TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('DIGICAM', 'PHONE')),
  image_url TEXT NOT NULL,
  caption TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  FOREIGN KEY (album_id) REFERENCES albums(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Used only when ADMIN_PASSWORD env secret is unset so first-run setup can
-- store a salted PBKDF2-SHA256 hash. An env secret always overrides this row.
CREATE TABLE IF NOT EXISTS admin_auth (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  username TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  iterations INTEGER NOT NULL DEFAULT 100000,
  created_at TEXT NOT NULL
);

-- Stores SHA-256 hashes of opaque session tokens for immediate logout revocation.
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

-- Diary entries (separate from gallery tables)
CREATE TABLE IF NOT EXISTS diary_entries (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT 'Untitled',
  entry_date TEXT NOT NULL,
  content TEXT NOT NULL DEFAULT '',
  pages_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Private two-account messaging (sugupa & suguma only; shared salted PBKDF2-SHA256 password)
CREATE TABLE IF NOT EXISTS messaging_auth (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  iterations INTEGER NOT NULL DEFAULT 100000,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS chat_sessions (
  token_hash TEXT PRIMARY KEY,
  username TEXT NOT NULL CHECK (username IN ('sugupa', 'suguma')),
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id TEXT PRIMARY KEY,
  sender TEXT NOT NULL CHECK (sender IN ('sugupa', 'suguma')),
  recipient TEXT NOT NULL CHECK (recipient IN ('sugupa', 'suguma')),
  body TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  read_at TEXT,
  deleted_at TEXT,
  CHECK (sender != recipient)
);

CREATE TABLE IF NOT EXISTS chat_presence (
  username TEXT PRIMARY KEY CHECK (username IN ('sugupa', 'suguma')),
  last_seen_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_albums_published_sort
  ON albums(published, sort_order ASC, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_photos_album_category_sort
  ON photos(album_id, category, sort_order ASC, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_sessions_expires_at
  ON sessions(expires_at);

CREATE INDEX IF NOT EXISTS idx_diary_entries_date
  ON diary_entries(entry_date DESC, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_chat_sessions_expires_at
  ON chat_sessions(expires_at);

CREATE INDEX IF NOT EXISTS idx_chat_messages_created_at
  ON chat_messages(created_at ASC);

CREATE INDEX IF NOT EXISTS idx_chat_messages_recipient_unread
  ON chat_messages(recipient, read_at, deleted_at);

-- Built-In Website Studio (SpaceHey-inspired customizer; separate from gallery tables)
CREATE TABLE IF NOT EXISTS site_studio_configs (
  scope TEXT PRIMARY KEY CHECK (scope IN ('global', 'home', 'gallery', 'diary', 'messages')),
  draft_json TEXT NOT NULL,
  published_json TEXT NOT NULL,
  previous_published_json TEXT,
  draft_updated_at TEXT NOT NULL,
  published_at TEXT,
  published_version INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS site_studio_revisions (
  id TEXT PRIMARY KEY,
  scope TEXT NOT NULL CHECK (scope IN ('global', 'home', 'gallery', 'diary', 'messages')),
  snapshot_json TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_studio_revisions_scope_created
  ON site_studio_revisions(scope, created_at DESC);

-- Studio uploaded graphics/fonts and reusable decoration presets
CREATE TABLE IF NOT EXISTS studio_assets (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('image', 'font')),
  mime_type TEXT NOT NULL,
  folder TEXT NOT NULL DEFAULT 'uploads',
  tags TEXT NOT NULL DEFAULT '',
  favorite INTEGER NOT NULL DEFAULT 0 CHECK (favorite IN (0, 1)),
  data_base64 TEXT NOT NULL,
  byte_size INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS studio_presets (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  folder TEXT NOT NULL DEFAULT 'saved',
  preset_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_studio_assets_kind_created
  ON studio_assets(kind, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_studio_presets_created
  ON studio_presets(created_at DESC);

