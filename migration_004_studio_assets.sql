-- Migration 004: Studio uploaded assets (images/SVGs/GIFs/custom fonts) and reusable presets.
-- Non-destructive: only creates new tables with IF NOT EXISTS.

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
