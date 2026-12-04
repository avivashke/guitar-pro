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
    // The value is the guest id plus its HMAC signature.
    expect(cookie).toMatch(/^gp_guest=[0-9a-f-]{36}\.[0-9a-f]{64}$/i)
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

// A stand-in for Microsoft Graph: paged page list, per-page HTML, nothing else.
type MockPage = {
  id: string
  title: string
  html: string
}

function installGraphMock(pages: MockPage[]) {
  const originalFetch = globalThis.fetch
  let listRequests = 0
  const byId = new Map(pages.map((p) => [p.id, p]))
  const contentUrl = (id: string) =>
    `https://graph.microsoft.com/v1.0/me/onenote/pages/${id}/content`
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url
    if (url.startsWith('https://graph.microsoft.com/v1.0/me/onenote/pages?')) {
      listRequests++
      if (url.includes('$skiptoken=second')) {
        return new Response(JSON.stringify({ value: pages.slice(2).map(toGraph) }), {
          headers: { 'Content-Type': 'application/json' },
        })
      }
      return new Response(
        JSON.stringify({
          value: pages.slice(0, 2).map(toGraph),
          '@odata.nextLink':
            'https://graph.microsoft.com/v1.0/me/onenote/pages?$skiptoken=second',
        }),
        { headers: { 'Content-Type': 'application/json' } },
      )
    }
    const page = [...byId.values()].find((p) => contentUrl(p.id) === url)
    if (page) return new Response(page.html, { headers: { 'Content-Type': 'text/html' } })
    return originalFetch(input as never, init)
  }) as typeof fetch
  return {
    listRequests: () => listRequests,
    restore: () => {
      globalThis.fetch = originalFetch
    },
  }
  function toGraph(p: MockPage) {
    return {
      id: p.id,
      title: p.title,
      contentUrl: contentUrl(p.id),
      parentNotebook: { displayName: 'My Notebook' },
      parentSection: { displayName: 'Songs' },
    }
  }
}

test('OneNote import pages through Graph, keeps only song pages and never duplicates', async () => {
  const user = 'onenote-user'
  expect(
    (
      await call('/api/onedrive/token', user, 'POST', {
        access_token: 'graph-test-token',
        expires_in: 3600,
      })
    ).status,
  ).toBe(200)

  const graph = installGraphMock([
    {
      id: 'page-1',
      // The title carries the app suffix OneNote appends when sharing a page.
      title: 'Wonderwall - My Notebook - OneNote',
      html:
        '<html><head><style>p{color:#333}</style></head><body>' +
        '<p>Em7  G</p>' +
        '<p>Today is gonna be the day &amp; that&#39;s for sure</p>' +
        '<script>track()</script></body></html>',
    },
    {
      id: 'page-2',
      title: 'Practice plan',
      // Prose notes with no chords and no lyric sections: must be skipped.
      html:
        '<p>Buy new strings</p><p>Warm up with scales and practise the solo slowly every day.</p>',
    },
    {
      id: 'page-3',
      // Nested markup, an escaped character and a manual line break.
      title: 'בלוז כנעני',
      html:
        '<div><p><b>C</b> <i>G7</i></p><ul><li>la la &lt;3</li></ul>' +
        '<p>line one<br>line two</p></div>',
    },
    {
      id: 'page-4',
      title: 'Corcovado',
      html: '<p>Am6  Dm7</p><p>quiet chords</p>',
    },
  ])

  try {
    const first = await call('/api/onenote/import', user, 'POST', { maxPages: 50 })
    expect(first.status).toBe(200)
    const result = (await first.json()) as {
      imported: number
      totalPages: number
      skipped?: string[]
      errors?: string[]
    }
    // Two list calls: the second page of results is only reachable via @odata.nextLink.
    expect(graph.listRequests()).toBe(2)
    expect(result.totalPages).toBe(4)
    expect(result.imported).toBe(3)
    expect(result.errors).toBeUndefined()
    expect(result.skipped).toEqual(['Practice plan'])

    const listed = (await (await call('/api/songs', user)).json()) as {
      songs: { id: string; title: string; artist?: string; body: string }[]
    }
    expect(listed.songs).toHaveLength(3)

    const byTitle = new Map(listed.songs.map((s) => [s.title, s]))
    expect([...byTitle.keys()].sort()).toEqual(
      ['Corcovado', 'Wonderwall', 'בלוז כנעני'].sort(),
    )
    for (const song of listed.songs) {
      expect(song.artist).toBe('My Notebook')
      expect(song.body).not.toMatch(/<[a-z/]/i)
      expect(song.body).not.toMatch(/&(amp|lt|gt|quot|#39);/i)
    }

    const wonderwall = byTitle.get('Wonderwall')!
    expect(wonderwall.body).toBe(
      "Em7  G\nToday is gonna be the day & that's for sure",
    )
    expect(byTitle.get('Corcovado')!.body).toBe('Am6  Dm7\nquiet chords')
    expect(byTitle.get('בלוז כנעני')!.body).toBe('C G7\nla la <3\nline one\nline two')

    // The library's search finds an imported song by title or artist.
    const matching = listed.songs.filter((s) =>
      `${s.title} ${s.artist ?? ''}`.toLowerCase().includes('wonder'),
    )
    expect(matching.map((s) => s.title)).toEqual(['Wonderwall'])

    // Every imported song opens through the normal library route.
    const opened = await call(`/api/songs/${wonderwall.id}`, user)
    expect(opened.status).toBe(200)
    expect(await opened.json()).toMatchObject({
      song: { title: 'Wonderwall', artist: 'My Notebook' },
    })

    // A second run must not create a single duplicate.
    const second = await call('/api/onenote/import', user, 'POST', { maxPages: 50 })
    expect(second.status).toBe(200)
    const again = (await second.json()) as {
      imported: number
      skipped?: string[]
    }
    expect(again.imported).toBe(0)
    expect(again.skipped?.join(' ')).toContain('already imported')
    const after = (await (await call('/api/songs', user)).json()) as {
      songs: { title: string; body: string }[]
    }
    expect(after.songs).toHaveLength(3)
    expect(new Set(after.songs.map((s) => s.title)).size).toBe(3)
  } finally {
    graph.restore()
  }
})
test('OneNote export files import without a token and re-import updates in place', async () => {
  const user = 'onenote-export-user'
  const page = {
    title: 'Wonderwall',
    notebook: 'גיטרה שלי',
    sourceKey: 'גיטרה שלי::wonderwall',
    body: '[Em7]Today is [G]gonna be the day',
  }

  const first = await call('/api/onenote/export', user, 'POST', { pages: [page] })
  expect(first.status).toBe(200)
  expect((await first.json()) as unknown).toMatchObject({ imported: 1, updated: 0 })

  // Same page again: it is refreshed, not duplicated.
  const second = await call('/api/onenote/export', user, 'POST', {
    pages: [{ ...page, body: '[Em7]Today is [G]gonna be the day (live take)' }],
  })
  expect(second.status).toBe(200)
  expect((await second.json()) as unknown).toMatchObject({ imported: 0, updated: 1 })

  const listed = (await (await call('/api/songs', user)).json()) as {
    songs: { title: string; artist?: string; body: string }[]
  }
  expect(listed.songs).toHaveLength(1)
  expect(listed.songs[0].artist).toBe('גיטרה שלי')
  expect(listed.songs[0].body).toContain('(live take)')

  // Another account gets its own song rather than writing into this one.
  const other = await call('/api/onenote/export', 'someone-else', 'POST', { pages: [page] })
  expect(((await other.json()) as { imported: number }).imported).toBe(1)

  expect((await call('/api/onenote/export', user, 'POST', { pages: [] })).status).toBe(400)
  expect(
    (await call('/api/onenote/export', undefined, 'POST', { pages: [page] })).status,
  ).toBe(401)
})
