-- Migration 001: Diary entries (separate table; does not touch gallery tables)
-- Safe to run multiple times on an existing Sugumwah D1 database.

CREATE TABLE IF NOT EXISTS diary_entries (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT 'Untitled',
  entry_date TEXT NOT NULL,
  content TEXT NOT NULL DEFAULT '',
  pages_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_diary_entries_date
  ON diary_entries(entry_date DESC, updated_at DESC);
