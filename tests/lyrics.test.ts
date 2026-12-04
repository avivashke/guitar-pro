import { afterEach, expect, test } from 'bun:test'
import { createApp } from '../src/worker/app'
import type { Env } from '../src/worker/auth'

// The lyrics proxy is public and needs no database: a bare env is enough.
const app = createApp(async () => null)
const env = { APP_ORIGIN: 'https://app.example.test' } as unknown as Env

const ask = (title: string, artist = '') =>
  app.request(
    `https://app.example.test/api/lyrics?title=${encodeURIComponent(title)}&artist=${encodeURIComponent(artist)}`,
    {},
    env,
  )

type Body = { lyrics: { lang: string; text: string } | null; source?: string }

let restore: (() => void) | null = null
afterEach(() => {
  restore?.()
  restore = null
})

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

// Every outbound call is answered by the handler; anything unhandled is a 404, which
// is what the real lyrics services return for an unknown song.
function mockFetch(handler: (url: string) => Response | null) {
  const original = globalThis.fetch
  const log: string[] = []
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url =
      typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    log.push(url)
    return handler(url) ?? new Response('not found', { status: 404 })
  }) as typeof fetch
  restore = () => {
    globalThis.fetch = original
  }
  return log
}

test('a song missing from lyrics.ovh still gets its words from LRCLIB, unasked', async () => {
  const log = mockFetch((url) => {
    if (url.startsWith('https://lrclib.net/api/search')) {
      return json([
        {
          trackName: 'Wonderwall',
          artistName: 'Oasis',
          instrumental: false,
          plainLyrics: 'Today is gonna be the day\nThat they gonna throw it back to you',
        },
      ])
    }
    return null
  })

  const body = (await (await ask('Wonderwall', 'Oasis')).json()) as Body
  expect(body.lyrics?.text).toContain('Today is gonna be the day')
  expect(body.lyrics?.lang).toBe('en')
  expect(body.source).toBe('lrclib.net')
  expect(log.some((url) => url.includes('api.lyrics.ovh'))).toBe(true)
})

test('lyrics.ovh is preferred when it has the song, so LRCLIB is never asked', async () => {
  const log = mockFetch((url) => {
    if (url.startsWith('https://api.lyrics.ovh/v1/')) {
      return json({ lyrics: 'Is this the real life?\r\nIs this just fantasy?\r\n' })
    }
    return null
  })

  const body = (await (await ask('Bohemian Rhapsody', 'Queen')).json()) as Body
  expect(body.lyrics?.text).toBe('Is this the real life?\nIs this just fantasy?')
  expect(body.source).toBe('lyrics.ovh')
  expect(log.some((url) => url.includes('lrclib.net'))).toBe(false)
})

test('the requested artist wins over a cover that shares the title', async () => {
  mockFetch((url) => {
    if (url.startsWith('https://lrclib.net/api/search')) {
      return json([
        {
          trackName: 'Wonderwall',
          artistName: 'Some Cover Band',
          plainLyrics: 'Cover words for the same song, not what we asked for',
        },
        {
          trackName: 'Wonderwall',
          artistName: 'Oasis',
          plainLyrics: 'Today is gonna be the day\nThat they gonna throw it back to you',
        },
      ])
    }
    return null
  })

  const body = (await (await ask('Wonderwall', 'Oasis')).json()) as Body
  expect(body.lyrics?.text).toContain('Today is gonna be the day')
  expect(body.lyrics?.text).not.toContain('Cover words')
})

test('time-stamped words lose their timestamps and Hebrew is tagged Hebrew', async () => {
  mockFetch((url) => {
    if (url.startsWith('https://lrclib.net/api/search')) {
      return json([
        {
          trackName: 'בלוז כנעני',
          artistName: 'אריק איינשטיין',
          syncedLyrics: '[00:12.34]אני הולך לי\n[00:16.00]בתל אביב הקטנה',
        },
      ])
    }
    return null
  })

  const body = (await (await ask('בלוז כנעני', 'אריק איינשטיין')).json()) as Body
  expect(body.lyrics?.text).toBe('אני הולך לי\nבתל אביב הקטנה')
  expect(body.lyrics?.lang).toBe('he')
})

test('a notebook name used as the artist still finds the song by its title', async () => {
  mockFetch((url) => {
    if (url.startsWith('https://lrclib.net/api/search')) {
      if (url.includes('artist_name=song-page')) return json([])
      if (url.includes('q=Wonderwall+song-page')) return json([])
      return json([
        {
          trackName: 'Wonderwall',
          artistName: 'Oasis',
          plainLyrics: 'Today is gonna be the day\nThat they gonna throw it back to you',
        },
      ])
    }
    if (url.startsWith('https://api.lyrics.ovh/suggest')) return json({ data: [] })
    return null
  })

  const body = (await (await ask('Wonderwall', 'song-page')).json()) as Body
  expect(body.lyrics?.text).toContain('Today is gonna be the day')
})

test('a song released in two languages offers both versions', async () => {
  mockFetch((url) => {
    if (url.startsWith('https://lrclib.net/api/search')) {
      return json([
        {
          trackName: 'שיר',
          artistName: 'אמן',
          plainLyrics: 'מאז שעזבת הרבה השתנה כאן\nזהו זמן שיגעון',
        },
        {
          trackName: 'שיר',
          artistName: 'אמן',
          plainLyrics: 'Since you left a lot has changed here\nThis is a time of madness',
        },
      ])
    }
    return null
  })

  const body = (await (await ask('שיר', 'אמן')).json()) as {
    versions: { lang: string; text: string }[]
    lyrics: { lang: string } | null
  }
  expect(body.versions.map((version) => version.lang)).toEqual(['he', 'en'])
  expect(body.lyrics?.lang).toBe('he')
})

test('a keyword hit whose title is a different song is refused', async () => {
  mockFetch((url) => {
    if (url.startsWith('https://lrclib.net/api/search')) {
      return json([
        {
          trackName: 'Wonderwall (Live at Knebworth, 1996)',
          artistName: 'Oasis',
          plainLyrics: 'Today is gonna be the day\nThat they gonna throw it back to you',
        },
      ])
    }
    if (url.startsWith('https://api.lyrics.ovh/suggest')) return json({ data: [] })
    return null
  })

  const body = (await (await ask('Hallelujah')).json()) as Body
  expect(body.lyrics).toBeNull()
})
