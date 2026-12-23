-- Migration 003: Built-In Website Studio (SpaceHey-inspired customizer)
-- Safe to run multiple times on an existing Sugumwah D1 database.
-- Does NOT touch albums, photos, settings, admin_auth, sessions, diary_entries, or chat tables.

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
