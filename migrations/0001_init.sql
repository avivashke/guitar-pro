-- 0001_init.sql
-- Guitar Pro schema. Safe to apply on a fresh D1 database.
-- The Worker also calls ensureSchema() at runtime with CREATE TABLE IF NOT EXISTS,
-- so applying this migration first is optional but recommended for a clean deploy.

CREATE TABLE IF NOT EXISTS songs (
  id TEXT PRIMARY KEY,
  owner_sub TEXT NOT NULL,
  title TEXT NOT NULL,
  artist TEXT,
  key TEXT,
  capo INTEGER,
  bpm INTEGER,
  time_signature TEXT,
  body TEXT NOT NULL,
  source TEXT,
  source_url TEXT,
  audio_url TEXT,
  youtube_id TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS songs_owner_created ON songs(owner_sub, created_at DESC, id DESC);
