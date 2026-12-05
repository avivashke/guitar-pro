import type { Song, LyricVersion } from '../shared/types'

function safeParseLyrics(raw: string): LyricVersion[] | undefined {
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return undefined
    return parsed.filter(
      (x: any) => x && typeof x.lang === 'string' && typeof x.text === 'string',
    ) as LyricVersion[]
  } catch {
    return undefined
  }
}

// Tables first, indexes after the column reconciliation below: an index over a
// column an older database does not have yet fails the whole batch, which is how a
// local D1 created before `folder_id` broke every request.
const tables = [
  `CREATE TABLE IF NOT EXISTS folders (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    name TEXT NOT NULL,
    parent_id TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS songs (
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
  )`,
  // Small key/value store for settings that must outlive one isolate, such as the
  // key that signs anonymous (no account) library cookies.
  `CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS onedrive_tokens (
    owner_sub TEXT PRIMARY KEY,
    access_token TEXT NOT NULL,
    refresh_token TEXT,
    expires_at INTEGER NOT NULL,
    scope TEXT,
    updated_at INTEGER NOT NULL
  )`,
  // Lyrics fetched from the web are kept here so every browser gets the words from
  // D1 instead of re-querying LRCLIB/lyrics.ovh on each open. The key is the
  // normalised title + artist, so the same song always maps to one row.
  `CREATE TABLE IF NOT EXISTS lyrics_cache (
    cache_key TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    artist TEXT,
    payload TEXT NOT NULL,
    source TEXT,
    updated_at INTEGER NOT NULL
  )`,
]

const indexes = [
  `CREATE INDEX IF NOT EXISTS songs_owner_created ON songs(owner_sub, created_at DESC, id DESC)`,
  `CREATE INDEX IF NOT EXISTS songs_folder_id ON songs(folder_id)`,
  `CREATE INDEX IF NOT EXISTS folders_owner_sub ON folders(owner_sub)`,
  `CREATE INDEX IF NOT EXISTS folders_parent_id ON folders(parent_id)`,
]

/** Columns declared by one of the CREATE TABLE statements above. */
function declaredColumns(ddl: string): { name: string; definition: string }[] {
  const open = ddl.indexOf('(')
  const close = ddl.lastIndexOf(')')
  if (open === -1 || close <= open) return []
  return ddl
    .slice(open + 1, close)
    .split(',')
    .map((line) => line.trim())
    .filter(Boolean)
    .flatMap((line) => {
      const match = line.match(/^([A-Za-z_][\w]*)\s+(.+)$/)
      return match ? [{ name: match[1], definition: match[2].trim() }] : []
    })
}

async function existingColumns(db: D1Database, table: string): Promise<Set<string> | null> {
  const row = await db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?")
    .bind(table)
    .first<{ sql: string | null }>()
  if (!row?.sql) return null
  return new Set(declaredColumns(row.sql).map((column) => column.name))
}

/**
 * Bring an existing database up to the schema in this file. `CREATE TABLE IF NOT
 * EXISTS` never adds a column to a table that already exists, so a database created
 * by an older version of the Worker keeps its old columns until we add them here.
 * Runs on every isolate start, which is what makes `bun run dev` against a stale
 * `.wrangler/state` (or a production database from before a column existed) work.
 */
async function addMissingColumns(db: D1Database): Promise<void> {
  for (const ddl of tables) {
    const table = ddl.match(/CREATE TABLE IF NOT EXISTS (\w+)/)?.[1]
    if (!table) continue
    const existing = await existingColumns(db, table)
    if (!existing) continue
    for (const column of declaredColumns(ddl)) {
      if (existing.has(column.name)) continue
      // SQLite cannot add a PRIMARY KEY or a NOT NULL column without a default; the
      // columns that appeared after the first release are all nullable, so skip the rest.
      if (/PRIMARY KEY|NOT NULL/i.test(column.definition)) continue
      await db.prepare(`ALTER TABLE ${table} ADD COLUMN ${column.name} ${column.definition}`).run()
    }
  }
}

const ready = new WeakMap<D1Database, Promise<void>>()
export function ensureSchema(db: D1Database): Promise<void> {
  let pending = ready.get(db)
  if (!pending) {
    pending = (async () => {
      await db.batch(tables.map((sql) => db.prepare(sql)))
      await addMissingColumns(db)
      await db.batch(indexes.map((sql) => db.prepare(sql)))
    })().catch((error) => {
      ready.delete(db)
      throw error
    })
    ready.set(db, pending)
  }
  return pending
}

const GUEST_SECRET_KEY = 'guest_cookie_secret'

/**
 * The key that signs an anonymous library's cookie, minted once and kept in D1 so it
 * survives isolates and deploys. A per-isolate key makes every existing cookie fail
 * verification, and the browser silently opens a different, empty library while the
 * old songs are still in the database.
 */
export async function guestCookieSecret(db: D1Database): Promise<string> {
  await ensureSchema(db)
  await db
    .prepare('INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)')
    .bind(GUEST_SECRET_KEY, `${crypto.randomUUID()}${crypto.randomUUID()}`, Date.now())
    .run()
  const row = await db
    .prepare('SELECT value FROM app_settings WHERE key = ?')
    .bind(GUEST_SECRET_KEY)
    .first<{ value: string }>()
  return row?.value?.trim() || ''
}

export type SongRow = {
  id: string
  owner_sub: string
  title: string
  artist: string | null
  key: string | null
  capo: number | null
  bpm: number | null
  time_signature: string | null
  body: string
  lyrics: string | null
  source: string | null
  source_url: string | null
  audio_url: string | null
  youtube_id: string | null
  folder_id: string | null
  created_at: number
  updated_at: number
}

export const mapSong = (row: SongRow): Song => ({
  id: row.id,
  title: row.title,
  artist: row.artist ?? undefined,
  key: row.key ?? undefined,
  capo: row.capo ?? undefined,
  bpm: row.bpm ?? undefined,
  timeSignature: row.time_signature ?? undefined,
  body: row.body,
  lyrics: row.lyrics ? safeParseLyrics(row.lyrics) : undefined,
  source: row.source ?? undefined,
  sourceUrl: row.source_url ?? undefined,
  audioUrl: row.audio_url ?? undefined,
  youtubeId: row.youtube_id ?? undefined,
  folderId: row.folder_id ?? undefined,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  ownerSub: row.owner_sub,
})