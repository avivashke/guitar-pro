-- 0001_init.sql
-- Guitar Pro schema. Safe to apply on a fresh D1 database.
-- The Worker also calls ensureSchema() at runtime with CREATE TABLE IF NOT EXISTS
-- plus a column reconciliation, so applying this migration first is optional but
-- recommended for a clean deploy. A database created by an older version keeps its
-- old columns; ensureSchema() adds the missing ones on the next request.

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
  lyrics TEXT,
  source TEXT,
  source_url TEXT,
  audio_url TEXT,
  youtube_id TEXT,
  folder_id TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS folders (
  id TEXT PRIMARY KEY,
  owner_sub TEXT NOT NULL,
  name TEXT NOT NULL,
  parent_id TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

-- Settings that must outlive a single Worker isolate (e.g. the key that signs
-- anonymous-library cookies).
CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS onedrive_tokens (
  owner_sub TEXT PRIMARY KEY,
  access_token TEXT NOT NULL,
  refresh_token TEXT,
  expires_at INTEGER NOT NULL,
  scope TEXT,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS songs_owner_created ON songs(owner_sub, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS songs_folder_id ON songs(folder_id);
CREATE INDEX IF NOT EXISTS folders_owner_sub ON folders(owner_sub);
CREATE INDEX IF NOT EXISTS folders_parent_id ON folders(parent_id);
