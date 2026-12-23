-- Migration 002: Private two-account messaging (sugupa & suguma only)
-- Safe to run multiple times on an existing Sugumwah D1 database.
-- Does not touch existing gallery tables (albums, photos, settings, admin_auth, sessions).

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

CREATE INDEX IF NOT EXISTS idx_chat_sessions_expires_at
  ON chat_sessions(expires_at);

CREATE INDEX IF NOT EXISTS idx_chat_messages_created_at
  ON chat_messages(created_at ASC);

CREATE INDEX IF NOT EXISTS idx_chat_messages_recipient_unread
  ON chat_messages(recipient, read_at, deleted_at);
