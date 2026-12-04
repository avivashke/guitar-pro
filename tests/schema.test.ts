// A local `.wrangler/state` D1 created before `folder_id` existed used to fail every
// request: the index over the missing column aborted the schema batch, so the ALTER
// that would have added it never ran. This is that database, reconstructed.

import { afterAll, beforeAll, expect, test } from 'bun:test'
import { Miniflare } from 'miniflare'
import { ensureSchema } from '../src/worker/db'

const runtime = new Miniflare({
  workers: [
    {
      config: {
        name: 'schema-test',
        compatibilityDate: '2026-11-11',
        manifest: {
          mainModule: 'index.js',
          modules: {
            'index.js': {
              type: 'esm',
              contents: 'export default { fetch() { return new Response("test") } }',
            },
          },
        },
        env: { DB: { type: 'd1', name: 'schema-test' } },
      },
    },
  ],
  port: 0,
})
let db: D1Database
beforeAll(async () => {
  db = (await runtime.getD1Database('DB')) as unknown as D1Database
}, 20_000)
afterAll(() => runtime.dispose())

const OLD_SONGS_TABLE = `CREATE TABLE songs (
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
)`

test('an old database gets its missing columns, its indexes and a working insert', async () => {
  await db.prepare(OLD_SONGS_TABLE).run()

  await expect(ensureSchema(db)).resolves.toBeUndefined()

  const table = await db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'songs'")
    .first<{ sql: string }>()
  expect(table?.sql).toContain('folder_id')
  expect(table?.sql).toContain('lyrics')

  // This is the write the OneNote import does, and the one that returned 500.
  await db
    .prepare(
      `INSERT INTO songs (id, owner_sub, title, artist, body, source, source_url, folder_id, created_at, updated_at)
       VALUES ('s1', 'u1', 'Wonderwall', 'גיטרה שלי', '[Em7]Today', 'onenote-export', 'onenote-export:x', NULL, 1, 1)`,
    )
    .run()

  const row = await db
    .prepare('SELECT folder_id, lyrics FROM songs WHERE id = ?')
    .bind('s1')
    .first<{ folder_id: string | null; lyrics: string | null }>()
  expect(row).toEqual({ folder_id: null, lyrics: null })

  const index = await db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'songs_folder_id'")
    .first<{ name: string }>()
  expect(index?.name).toBe('songs_folder_id')

  // Anonymous libraries keep their signing key here, so the table must exist too.
  const settings = await db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'app_settings'")
    .first<{ name: string }>()
  expect(settings?.name).toBe('app_settings')

  // Running it again is a no-op, not a duplicate-column error.
  await expect(ensureSchema(db)).resolves.toBeUndefined()
})
