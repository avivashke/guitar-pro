import { afterAll, beforeAll, expect, test } from 'bun:test'
import { Miniflare } from 'miniflare'
import { createApp } from '../src/worker/app'
import { currentUser, type Env } from '../src/worker/auth'

const runtime = new Miniflare({
  workers: [
    {
      config: {
        name: 'test-db',
        compatibilityDate: '2026-11-11',
        manifest: {
          mainModule: 'index.js',
          modules: {
            'index.js': {
              type: 'esm',
              contents:
                'export default { fetch() { return new Response("test") } }',
            },
          },
        },
        env: { DB: { type: 'd1', name: 'songs-test' } },
      },
    },
  ],
  port: 0,
})
let env: Env
beforeAll(async () => {
  const db = await runtime.getD1Database('DB')
  env = {
    DB: db as unknown as D1Database,
    APP_ORIGIN: 'https://app.example.test',
    ASSETS: {
      fetch: async () => new Response('public page'),
    } as unknown as Fetcher,
  }
}, 20_000)
afterAll(() => runtime.dispose())

const app = createApp(async (request) => {
  const sub = request.headers.get('test-user')
  return sub ? { sub } : null
})
const call = (
  path: string,
  user?: string,
  method = 'GET',
  body?: unknown,
  origin = env.APP_ORIGIN!,
) =>
  app.request(
    `https://app.example.test${path}`,
    {
      method,
      headers: {
        ...(user ? { 'test-user': user } : {}),
        Origin: origin,
        'Content-Type': 'application/json',
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
    env,
  )

test('unauthenticated data routes refuse access and public assets remain public', async () => {
  for (const [path, method] of [
    ['/api/songs', 'GET'],
    ['/api/songs', 'POST'],
    ['/api/songs/absent', 'PATCH'],
    ['/api/songs/absent', 'DELETE'],
  ]) {
    const response = await call(path!, undefined, method)
    expect(response.status).toBe(401)
    expect(response.headers.get('Cache-Control')).toBe('private, no-store')
  }
  expect(await (await call('/')).text()).toBe('public page')
  expect((await call('/api/health')).status).toBe(200)
})

test('create, edit and delete are isolated by the authenticated owner', async () => {
  const created = await call('/api/songs', 'alice', 'POST', {
    title: '  First song  ',
    body: 'C G Am F',
  })
  expect(created.status).toBe(201)
  const { song } = (await created.json()) as { song: { id: string; title: string; body: string } }
  expect(song.title).toBe('First song')
  expect(song.body).toBe('C G Am F')
  expect(
    ((await (await call('/api/songs', 'alice')).json()) as { songs: unknown[] })
      .songs,
  ).toHaveLength(1)
  expect(
    ((await (await call('/api/songs', 'bob')).json()) as { songs: unknown[] })
      .songs,
  ).toHaveLength(0)
  expect(
    (
      await call(`/api/songs/${song.id}`, 'bob', 'PATCH', {
        body: 'Taken over',
      })
    ).status,
  ).toBe(404)
  expect((await call(`/api/songs/${song.id}`, 'bob', 'DELETE')).status).toBe(
    404,
  )
  const updated = await call(`/api/songs/${song.id}`, 'alice', 'PATCH', {
    body: 'Revised body',
  })
  expect(await updated.json()).toMatchObject({
    song: { body: 'Revised body' },
  })
  expect((await call(`/api/songs/${song.id}`, 'alice', 'DELETE')).status).toBe(
    200,
  )
  expect(
    ((await (await call('/api/songs', 'alice')).json()) as { songs: unknown[] })
      .songs,
  ).toHaveLength(0)
})

test('rejects foreign and absent origins, owner spoofing, malformed input and oversized bodies', async () => {
  expect(
    (
      await call(
        '/api/songs',
        'alice',
        'POST',
        { title: 't', body: 'b' },
        'https://foreign.example',
      )
    ).status,
  ).toBe(403)
  expect(
    (
      await app.request(
        'https://app.example.test/api/songs',
        { method: 'POST', headers: { 'test-user': 'alice' } },
        env,
      )
    ).status,
  ).toBe(403)
  for (const body of [
    { title: ' ' },
    { title: 'x', body: '' },
    { title: 'x', body: 1 },
    { title: 'x'.repeat(201), body: 'b' },
    { title: 't', body: 'x'.repeat(200001) },
    { title: 't', body: 'b', owner_sub: 'bob' },
    [],
    null,
  ]) {
    expect((await call('/api/songs', 'alice', 'POST', body)).status).toBe(400)
  }
  expect(
    (await call('/api/songs', 'alice', 'POST', { title: 't', body: 'x'.repeat(2_100_000) })).status,
  ).toBe(413)
  const malformed = await app.request(
    'https://app.example.test/api/songs',
    {
      method: 'POST',
      headers: {
        'test-user': 'alice',
        Origin: env.APP_ORIGIN!,
        'Content-Type': 'application/json',
      },
      body: 'not JSON',
    },
    env,
  )
  expect(malformed.status).toBe(400)
})

test('missing database reports setup and local preview identity never activates on hosted origins', async () => {
  const noDb = await app.request(
    'https://app.example.test/api/songs',
    { headers: { 'test-user': 'alice' } },
    { ...env, DB: undefined },
  )
  expect(noDb.status).toBe(503)
  expect(
    await currentUser(new Request('https://app.example.test/'), {} as Env),
  ).toBeNull()
  expect(
    await currentUser(new Request('http://localhost:5000/'), {
      APP_ORIGIN: 'https://app.example.test',
    } as Env),
  ).toBeNull()
  expect(
    await currentUser(new Request('http://localhost:5000/'), {} as Env),
  ).toMatchObject({ sub: 'local-preview' })
})

test('guest mode gives each browser its own library without an auth provider', async () => {
  const guestApp = createApp(async () => null, { guestMode: true })
  const start = async () => {
    const response = await guestApp.request(
      'https://app.example.test/api/session',
      {},
      env,
    )
    const cookie = (response.headers.get('set-cookie') || '').split(';')[0]!
    expect(cookie).toMatch(/^gp_guest=[0-9a-f-]{36}$/i)
    expect(await response.json()).toMatchObject({ mode: 'guest', database: true })
    return cookie
  }
  const alice = await start()
  const bob = await start()
  expect(alice).not.toBe(bob)

  const created = await guestApp.request(
    'https://app.example.test/api/songs',
    {
      method: 'POST',
      headers: {
        Cookie: alice,
        Origin: 'https://app.example.test',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ title: 'Guest song', body: 'G D Am' }),
    },
    env,
  )
  expect(created.status).toBe(201)
  const { song } = (await created.json()) as { song: { id: string } }

  const mine = await guestApp.request(
    'https://app.example.test/api/songs',
    { headers: { Cookie: alice } },
    env,
  )
  expect(
    ((await mine.json()) as { songs: { id: string }[] }).songs.map((s) => s.id),
  ).toContain(song.id)
  const others = await guestApp.request(
    'https://app.example.test/api/songs',
    { headers: { Cookie: bob } },
    env,
  )
  expect(((await others.json()) as { songs: unknown[] }).songs).toHaveLength(0)

  // A cross-site write is still refused in guest mode.
  expect(
    (
      await guestApp.request(
        'https://app.example.test/api/songs',
        {
          method: 'POST',
          headers: {
            Cookie: alice,
            Origin: 'https://foreign.example',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ title: 'x', body: 'y' }),
        },
        env,
      )
    ).status,
  ).toBe(403)
})