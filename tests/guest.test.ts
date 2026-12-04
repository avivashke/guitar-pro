// Anyone can use the app without an account: the browser gets a signed cookie and its
// songs live in the Cloudflare D1 database. These tests pin the part that used to be
// fragile - the signing key must come from the database, not from one isolate - and the
// session mode the UI reads.

import { afterAll, beforeAll, expect, test } from 'bun:test'
import { Miniflare } from 'miniflare'
import { createApp } from '../src/worker/app'
import { guestCookieSecret } from '../src/worker/db'
import type { Env } from '../src/worker/auth'

const runtime = new Miniflare({
  workers: [
    {
      config: {
        name: 'guest-test',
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
        env: { DB: { type: 'd1', name: 'guest-test' } },
      },
    },
  ],
  port: 0,
})
let db: D1Database
let env: Env
beforeAll(async () => {
  db = (await runtime.getD1Database('DB')) as unknown as D1Database
  env = {
    DB: db,
    APP_ORIGIN: 'https://app.example.test',
    ASSETS: { fetch: async () => new Response('public page') } as unknown as Fetcher,
  }
}, 20_000)
afterAll(() => runtime.dispose())

const guestApp = createApp(async () => null, { guestMode: true })

type Session = { user: { sub: string } | null; mode: string; database: boolean }

test('the anonymous-library signing key is stored once in D1, not per isolate', async () => {
  const first = await guestCookieSecret(db)
  const second = await guestCookieSecret(db)
  expect(first.length).toBeGreaterThanOrEqual(64)
  expect(second).toBe(first)

  const row = await db
    .prepare("SELECT value FROM app_settings WHERE key = 'guest_cookie_secret'")
    .first<{ value: string }>()
  expect(row?.value).toBe(first)
})

test('no account: a guest saves a song and reads it back with the same cookie', async () => {
  const session = await guestApp.request('https://app.example.test/api/session', {}, env)
  const cookie = (session.headers.get('set-cookie') || '').split(';')[0]!
  const body = (await session.json()) as Session
  expect(cookie).toMatch(/^gp_guest=[0-9a-f-]{36}\.[0-9a-f]{64}$/i)
  expect(body).toMatchObject({ mode: 'guest', database: true })
  expect(body.user?.sub).toMatch(/^guest:/)

  const created = await guestApp.request(
    'https://app.example.test/api/songs',
    {
      method: 'POST',
      headers: {
        Cookie: cookie,
        Origin: 'https://app.example.test',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ title: 'Anonymous song', body: 'C G Am F' }),
    },
    env,
  )
  expect(created.status).toBe(201)

  // The same cookie identifies the same library on the next request.
  const again = await guestApp.request(
    'https://app.example.test/api/session',
    { headers: { Cookie: cookie } },
    env,
  )
  expect(again.headers.get('set-cookie')).toBeNull()
  expect(((await again.json()) as Session).user?.sub).toBe(body.user?.sub)

  const list = await guestApp.request(
    'https://app.example.test/api/songs',
    { headers: { Cookie: cookie } },
    env,
  )
  const songs = ((await list.json()) as { songs: { title: string }[] }).songs
  expect(songs.map((song) => song.title)).toContain('Anonymous song')
})

test('a guest is still a guest when sign-in is configured, so the UI says so', async () => {
  const response = await guestApp.request(
    'https://app.example.test/api/session',
    {},
    { ...env, FREEBUFF_CLIENT_ID: 'client-id', FREEBUFF_ISSUER: 'https://issuer.test' },
  )
  expect((await response.json()) as Session).toMatchObject({ mode: 'guest', database: true })
})
