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

const schema = [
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
  `CREATE TABLE IF NOT EXISTS onedrive_tokens (
    owner_sub TEXT PRIMARY KEY,
    access_token TEXT NOT NULL,
    refresh_token TEXT,
    expires_at INTEGER NOT NULL,
    scope TEXT,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS songs_owner_created ON songs(owner_sub, created_at DESC, id DESC)`,
  `CREATE INDEX IF NOT EXISTS songs_folder_id ON songs(folder_id)`,
  `CREATE INDEX IF NOT EXISTS folders_owner_sub ON folders(owner_sub)`,
  `CREATE INDEX IF NOT EXISTS folders_parent_id ON folders(parent_id)`,
]

const ready = new WeakMap<D1Database, Promise<void>>()
export function ensureSchema(db: D1Database): Promise<void> {
  let pending = ready.get(db)
  if (!pending) {
    pending = db
      .batch(schema.map((sql) => db.prepare(sql)))
      .then(async () => {
        // Apply schema migrations for existing databases
        try {
          await db.prepare('ALTER TABLE songs ADD COLUMN folder_id TEXT').run()
        } catch (e) {
          // Column may already exist - ignore
        }
        try {
          await db.prepare('ALTER TABLE songs ADD COLUMN lyrics TEXT').run()
        } catch (e) {
          // Column may already exist - ignore
        }
      })
      .catch((error) => {
        ready.delete(db)
        throw error
      })
    ready.set(db, pending)
  }
  return pending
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