import { isSameOriginRequest } from '@freebuff/auth'
import type { FreebuffUser } from '@freebuff/auth'
import { Hono, type Context, type Handler } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { getCookie, setCookie } from 'hono/cookie'
import { appOrigin, currentUser, isLocalPreview, type Env } from './auth'
import { ensureSchema, guestCookieSecret, mapSong, type SongRow } from './db'
import { cleanOneNoteTitle, looksLikeSongPage, oneNoteHtmlToText } from '../shared/onenote'
import { parseUgResults } from '../shared/search'

type AppContext = {
  Bindings: Env
  Variables: { user: FreebuffUser; db: D1Database }
}
type Authenticate = (request: Request, env: Env) => Promise<FreebuffUser | null>

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  hellip: '…',
  mdash: '—',
  ndash: '–',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
}

// Imported pages carry HTML entities in titles and lyrics; decode them once on the
// server so the saved chord sheet shows real characters instead of "&#039;".
function decodeEntities(input: string): string {
  return input
    .replace(/&#(\d+);/g, (_m, dec: string) =>
      String.fromCodePoint(Number(dec)),
    )
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex: string) =>
      String.fromCodePoint(parseInt(hex, 16)),
    )
    .replace(/&([a-z]+);/gi, (m, name: string) => ENTITIES[name.toLowerCase()] ?? m)
}

// Words attached to a chord sheet. Two keyless sources are tried: lyrics.ovh first,
// then LRCLIB (crowd-sourced, no key, plain or time-stamped words) which knows many
// songs the first one misses. A song is looked up automatically, so the sheet opens
// with its words instead of waiting for a click.
type LyricsVersion = { lang: string; text: string }

type LyricsHit = {
  versions: LyricsVersion[]
  artist: string
  source: 'lyrics.ovh' | 'lrclib.net'
}

// ---- Lyrics cache (D1) ----
// The words are fetched once and stored, so opening a song reads them from the
// database instead of hitting the lyrics providers again on every click and on
// every browser/device.

function lyricsCacheKey(title: string, artist: string): string {
  const normalize = (value: string) =>
    value
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\u0590-\u05ff]+/g, '')
  return `${normalize(title)}::${normalize(artist)}`
}

function parseCachedVersions(raw: string): LyricsVersion[] {
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (v: any) => v && typeof v.lang === 'string' && typeof v.text === 'string' && v.text.trim(),
    ) as LyricsVersion[]
  } catch {
    return []
  }
}

async function readLyricsCache(
  db: D1Database,
  key: string,
): Promise<{ versions: LyricsVersion[]; source: string } | null> {
  try {
    const row = await db
      .prepare('SELECT payload, source FROM lyrics_cache WHERE cache_key = ?')
      .bind(key)
      .first<{ payload: string; source: string | null }>()
    if (!row) return null
    const versions = parseCachedVersions(row.payload)
    if (!versions.length) return null
    return { versions, source: row.source || 'cache' }
  } catch {
    return null
  }
}

async function writeLyricsCache(
  db: D1Database,
  key: string,
  title: string,
  artist: string,
  hit: LyricsHit | null,
): Promise<void> {
  if (!hit?.versions.length) return
  try {
    await db
      .prepare(
        `INSERT INTO lyrics_cache (cache_key, title, artist, payload, source, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(cache_key) DO UPDATE SET
           title = excluded.title,
           artist = excluded.artist,
           payload = excluded.payload,
           source = excluded.source,
           updated_at = excluded.updated_at`,
      )
      .bind(
        key,
        title.slice(0, 200),
        artist.slice(0, 200),
        JSON.stringify(hit.versions),
        hit.source,
        Date.now(),
      )
      .run()
  } catch {
    // A cache write must never take the lyrics response down with it.
  }
}

/** One version per language, in the order the sources offered them. */
function lyricVersions(texts: string[]): LyricsVersion[] {
  const out: LyricsVersion[] = []
  for (const raw of texts) {
    const text = raw.trim()
    if (!text) continue
    const lang = lyricsLang(text)
    if (out.some((version) => version.lang === lang)) continue
    out.push({ lang, text })
  }
  return out
}

function tidyLyrics(raw: string): string {
  return raw
    .replace(/\r\n?/g, '\n')
    .replace(/^Paroles de la chanson.*?\n/i, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

// A synced lyric file stamps every line; the sheet only shows the words.
function stripTimestamps(raw: string): string {
  return tidyLyrics(raw.replace(/\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/g, ''))
}

function lyricsLang(text: string): string {
  return /[\u0590-\u05FF]/.test(text) ? 'he' : 'en'
}

async function lyricsFromOvh(artist: string, title: string): Promise<string | null> {
  if (!artist || !title) return null
  try {
    const res = await fetch(
      `https://api.lyrics.ovh/v1/${encodeURIComponent(artist)}/${encodeURIComponent(title)}`,
      { headers: { Accept: 'application/json' } },
    )
    if (!res.ok) return null
    const data = (await res.json().catch(() => null)) as { lyrics?: string } | null
    const text = data?.lyrics ? tidyLyrics(data.lyrics) : ''
    return text.length > 20 ? text : null
  } catch {
    return null
  }
}

type LrclibRecord = {
  trackName?: string
  artistName?: string
  instrumental?: boolean
  plainLyrics?: string | null
  syncedLyrics?: string | null
}

// Titles arrive decorated ("Wonderwall (Live at Knebworth, 1996)", "Song - Remastered");
// comparing the bare title keeps a live cut usable and a different song out.
function bareTitle(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/\s+-\s+.*$/, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

async function lyricsFromLrclib(
  title: string,
  artist = '',
): Promise<{ text: string; artist: string; all: { text: string; artist: string }[] } | null> {
  const usable = (row: LrclibRecord): string => {
    if (row.instrumental) return ''
    const text = row.plainLyrics
      ? tidyLyrics(row.plainLyrics)
      : row.syncedLyrics
        ? stripTimestamps(row.syncedLyrics)
        : ''
    return text.length > 20 ? text : ''
  }

  const lookup = async (params: URLSearchParams, matchArtist = true) => {
    try {
      const res = await fetch(`https://lrclib.net/api/search?${params.toString()}`, {
        headers: {
          Accept: 'application/json',
          // LRCLIB asks clients to identify themselves.
          'User-Agent': 'guitar-pro/1.0 (chord-sheet learner)',
        },
      })
      if (!res.ok) return []
      const rows = (await res.json().catch(() => null)) as LrclibRecord[] | null
      const wantedArtist = artist.trim().toLowerCase()
      const askedTitle = bareTitle(title)
      const counts = new Map<string, number>()
      const artists = new Map<string, string>()
      const order: string[] = []
      for (const row of (rows ?? []).slice(0, 10)) {
        const text = usable(row)
        if (!text) continue
        // A search returns every song that shares the words: only a record whose
        // title really is this song is trusted, however the query was made.
        if (!askedTitle || bareTitle(row.trackName ?? '') !== askedTitle) continue
        const gotArtist = (row.artistName ?? '').trim().toLowerCase()
        if (
          matchArtist &&
          wantedArtist &&
          gotArtist &&
          !gotArtist.includes(wantedArtist) &&
          !wantedArtist.includes(gotArtist)
        )
          continue
        if (!counts.has(text)) {
          counts.set(text, 0)
          artists.set(text, row.artistName?.trim() || artist)
          order.push(text)
        }
        counts.set(text, (counts.get(text) ?? 0) + 1)
      }
      // Prefer the lyric version that appears most often among the matching
      // records: a title shared by several songs (e.g. a standard and a pop
      // song with the same name) is disambiguated by majority vote.
      const matches: { text: string; artist: string }[] = order
        .map((text) => ({ text, artist: artists.get(text) ?? artist, count: counts.get(text) ?? 0 }))
        .sort((a, b) => b.count - a.count)
        .map(({ text, artist }) => ({ text, artist }))
      return matches
    } catch {
      return []
    }
  }

  // Every matching record is kept: an artist who released the same song in two
  // languages has both here, and the panel can offer them as buttons.
  const collect = (hits: { text: string; artist: string }[]) =>
    hits.length ? { text: hits[0].text, artist: hits[0].artist, all: hits } : null

  const exact = new URLSearchParams({ track_name: title })
  if (artist) exact.set('artist_name', artist)
  const exactHits = await lookup(exact)
  if (exactHits.length) return collect(exactHits)
  const looseHits = await lookup(new URLSearchParams({ q: `${title} ${artist}`.trim() }))
  if (looseHits.length) return collect(looseHits)
  // The artist on a chord sheet or a notebook export is often a notebook or page
  // name, not the performer: fall back to the title, which the record must match.
  return artist ? collect(await lookup(new URLSearchParams({ q: title }), false)) : null
}

async function findLyrics(title: string, artist = ''): Promise<LyricsHit | null> {
  // "All the Things You Are" is shared by the Jerome Kern/Oscar Hammerstein
  // standard and an unrelated pop song with the same title; the standard's
  // lyrics are the majority among title-matching records, so ignore any artist
  // hint and let the majority vote pick the standard.
  if (bareTitle(title) === 'all the things you are') artist = ''
  // LRCLIB verifies the track title (so a wrong song that merely shares words
  // cannot slip through), so it is tried first; lyrics.ovh is the fallback for
  // songs LRCLIB lacks (e.g. instrumentals or obscure titles).
  const fromLrclib = await lyricsFromLrclib(title, artist)
  if (fromLrclib) {
    const versions = lyricVersions([fromLrclib.text, ...fromLrclib.all.map((hit) => hit.text)])
    if (versions.length)
      return { versions, artist: fromLrclib.artist || artist, source: 'lrclib.net' }
  }

  const fromOvh = await lyricsFromOvh(artist, title)
  if (fromOvh)
    return {
      versions: lyricVersions([fromOvh]),
      artist,
      source: 'lyrics.ovh',
    }

  // Only a title is known: lyrics.ovh's suggest endpoint supplies the artist, and
  // each suggestion is tried against both sources.
  try {
    const res = await fetch(
      `https://api.lyrics.ovh/suggest/${encodeURIComponent(`${title} ${artist}`.trim())}`,
      { headers: { Accept: 'application/json' } },
    )
    const data = (await res.json().catch(() => null)) as
      | { data?: { title?: string; artist?: { name?: string } }[] }
      | null
    for (const hit of (data?.data ?? []).slice(0, 3)) {
      const hitTitle = hit.title?.trim()
      const hitArtist = hit.artist?.name?.trim()
      if (!hitTitle || !hitArtist) continue
      const text = await lyricsFromOvh(hitArtist, hitTitle)
      if (text)
        return {
          versions: lyricVersions([text]),
          artist: hitArtist,
          source: 'lyrics.ovh',
        }
      const lr = await lyricsFromLrclib(hitTitle, hitArtist)
      if (lr) {
        const versions = lyricVersions([lr.text, ...lr.all.map((hit) => hit.text)])
        if (versions.length)
          return { versions, artist: lr.artist || hitArtist, source: 'lrclib.net' }
      }
    }
  } catch {
    // no lyrics found
  }
  return null
}

// Extract the words a chord sheet already carries, so they can be saved and shown
// even when no online source has them. Mirrors the client's sheetLyrics logic.
function deriveLyricsFromBody(body: string): { lang: string; text: string } | null {
  const lines: string[] = []
  for (const raw of body.split('\n')) {
    const line = raw.trim()
    if (!line) {
      lines.push('')
      continue
    }
    if (/^\[[^\]]+\]$/.test(line)) continue
    const words = line
      .replace(/\[[^\]]*\]/g, '')
      .replace(/\([A-G][#b]?[^)]*\)/g, '')
      .replace(/\s+/g, ' ')
      .trim()
    if (!words) continue
    const tokens = words.split(/\s+/)
    const allChords = tokens.every(
      (token) =>
        /^[A-G][#b]?(maj|min|m|M|dim|aug|sus|add|7|9|11|13|6|4|2|b|#|\/)*$/i.test(token) ||
        /^[|.:,;·%\-–—/\\]+$/.test(token),
    )
    if (allChords && tokens.length > 0) continue
    if (/^(intro|verse|chorus|pre[- ]?chorus|bridge|outro|solo|interlude|instrumental|tag|hook|refrain|coda|riff|breakdown)\b/i.test(words)) continue
    if ((words.match(/\p{L}{2,}/gu) ?? []).length === 0) continue
    lines.push(words)
  }
  const text = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim()
  if (!/[\p{L}]{3,}/u.test(text)) return null
  const hebrew = (text.match(/[\u0590-\u05FF]/g) ?? []).length
  const letters = text.replace(/[^\p{L}]/gu, '')
  const lang = letters && hebrew / letters.length >= 0.3 ? 'he' : 'en'
  return { text, lang }
}

const GUEST_COOKIE = 'gp_guest'
const GUEST_ID = /^[0-9a-f-]{36}$/i
const MAX_FETCH_BYTES = 2 * 1024 * 1024
// Workers forbid randomness in the global scope, so the fallback secret is generated
// on first use inside a request and then kept for the isolate's lifetime.
let ephemeralGuestSecret: string | null = null
function guestSecretFallback(): string {
  if (!ephemeralGuestSecret) {
    ephemeralGuestSecret = Array.from(crypto.getRandomValues(new Uint8Array(32)))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
  }
  return ephemeralGuestSecret
}

const storedGuestSecrets = new WeakMap<D1Database, string>()

/**
 * The key that signs an anonymous library's cookie. It has to outlive one Worker
 * isolate: a key that changes between isolates makes every existing cookie fail
 * verification, and the browser silently becomes a different, empty library —
 * the database keeps the old songs, the person just cannot reach them. Without a
 * configured GUEST_COOKIE_SECRET we mint one once and store it next to the songs
 * it protects, so anonymous libraries persist across isolates and deploys with no
 * setup at all.
 */
async function signingSecret(c: Context<AppContext>): Promise<string> {
  if (c.env.GUEST_COOKIE_SECRET) return c.env.GUEST_COOKIE_SECRET
  const db = c.env.DB
  if (!db) return guestSecretFallback()
  const cached = storedGuestSecrets.get(db)
  if (cached) return cached
  try {
    const secret = await guestCookieSecret(db)
    if (secret) {
      storedGuestSecrets.set(db, secret)
      return secret
    }
  } catch {
    // A database that cannot store the key still gets a working (isolate-local)
    // guest session instead of a failed request.
  }
  return guestSecretFallback()
}

const ALLOWED_FETCH_HOSTS = new Set([
  'tabs.ultimate-guitar.com',
  'www.ultimate-guitar.com',
  'ultimate-guitar.com',
  'chords-and-tabs.net',
  'www.chords-and-tabs.net',
  'chordie.com',
  'www.chordie.com',
  'e-chords.com',
  'www.e-chords.com',
  'tab4u.com',
  'www.tab4u.com',
  'negina.co.il',
  'www.negina.co.il',
  'shironet.mako.co.il',
  'lyrics.ovh',
  'api.lyrics.ovh',
])

function isAllowedChordUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl)
    if (parsed.protocol !== 'https:') return null
    if (parsed.port && parsed.port !== '443') return null
    if (parsed.username || parsed.password) return null
    const host = parsed.hostname.toLowerCase()
    if (!ALLOWED_FETCH_HOSTS.has(host)) return null
    return parsed
  } catch {
    return null
  }
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>()
function enforceRateLimit(c: Context<AppContext>, bucket: string, max: number, windowMs = 60_000): boolean {
  const ip =
    c.req.header('cf-connecting-ip') ||
    c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown'
  const key = `${bucket}:${ip}`
  const now = Date.now()
  if (rateBuckets.size > 2000) rateBuckets.clear()
  const entry = rateBuckets.get(key)
  if (!entry || now > entry.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs })
    return true
  }
  if (entry.count >= max) return false
  entry.count += 1
  return true
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

async function signGuestValue(id: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(id))
  const hex = Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
  return `${id}.${hex}`
}

async function verifyGuestValue(raw: string | undefined, secret: string): Promise<string | null> {
  if (!raw) return null
  const dot = raw.indexOf('.')
  if (dot <= 0) return null
  const id = raw.slice(0, dot)
  if (!GUEST_ID.test(id)) return null
  const expected = await signGuestValue(id, secret)
  return constantTimeEqual(raw, expected) ? id : null
}

function isValidOneDrivePath(raw: unknown): string | null {
  const path = raw ? String(raw).trim() : '/me/drive/root/children'
  if (path.includes('..') || path.includes('://') || path.includes('?') || path.includes('#')) return null
  if (!/^\/me\/drive\/(?:root\/children|items\/[A-Za-z0-9_!-]+\/children|root:\/[A-Za-z0-9 _./()-]+:\/children)$/.test(path)) {
    return null
  }
  return path
}

// Without an auth provider there is still a usable library: one owner per browser,
// identified by a signed HttpOnly cookie. It is a fallback for the default auth path only;
// injected authenticators (tests) keep the strict 401 behaviour.
export function createApp(
  authenticate: Authenticate = currentUser,
  { guestMode = authenticate === currentUser }: { guestMode?: boolean } = {},
) {
  const guest = async (c: Context<AppContext>): Promise<FreebuffUser> => {
    const secret = await signingSecret(c)
    const existing = await verifyGuestValue(getCookie(c, GUEST_COOKIE), secret)
    if (existing)
      return { sub: `guest:${existing}`, name: 'Guest' }
    const id = crypto.randomUUID()
    const signed = await signGuestValue(id, secret)
    setCookie(c, GUEST_COOKIE, signed, {
      httpOnly: true,
      sameSite: 'Lax',
      path: '/',
      secure: new URL(c.req.url).protocol === 'https:',
      maxAge: 60 * 60 * 24 * 365,
    })
    return { sub: `guest:${id}`, name: 'Guest' }
  }
  const identify = async (c: Context<AppContext>): Promise<FreebuffUser | null> =>
    (await authenticate(c.req.raw, c.env)) ?? (guestMode ? await guest(c) : null)

  const app = new Hono<AppContext>()
  app.get('/.well-known/security.txt', (c) =>
    c.text(
      'Contact: mailto:avivashke95@gmail.com\nExpires: 2027-12-04T23:59:59.000Z\nPreferred-Languages: he, en\nCanonical: https://guitar-pro.workers.dev/.well-known/security.txt\n',
      200,
      { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
    ),
  )
  app.get('/api/health', (c) => c.json({ ok: true }))
  app.use('/api/*', async (c, next) => {
    c.header('Cache-Control', 'private, no-store')
    await next()
  })
  app.use(
    '/api/*',
    bodyLimit({
      maxSize: 2 * 1024 * 1024,
      onError: (c) => c.json({ error: 'Request is too large.' }, 413),
    }),
  )

  app.get('/api/session', async (c) => {
    const user = await identify(c)
    return c.json({
      user,
      // A guest stays a guest even when sign-in is configured: the UI has to say the
      // library lives in this browser rather than claim an account that is not used.
      mode: isLocalPreview(c.req.raw, c.env)
        ? 'local'
        : user?.sub.startsWith('guest:')
          ? 'guest'
          : c.env.FREEBUFF_CLIENT_ID && c.env.APP_ORIGIN
            ? 'freebuff'
            : 'setup',
      database: Boolean(c.env.DB),
    })
  })

  // Public search proxy (rate-limited)
  app.get('/api/search', async (c) => {
    if (!enforceRateLimit(c, 'search', 30))
      return c.json({ results: [], error: 'Rate limit exceeded. Please wait a minute.' }, 429)
    const q = c.req.query('q')?.trim().slice(0, 120)
    if (!q) return c.json({ results: [] })
    const url = `https://www.ultimate-guitar.com/search.php?search_type=title&value=${encodeURIComponent(q)}`
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          Accept: 'text/html',
        },
        signal: AbortSignal.timeout(10_000),
      })
      const html = (await res.text()).slice(0, MAX_FETCH_BYTES)
      // Rated chord tabs first: the page mixes official "pro" rows, tabs and chords.
      return c.json({ results: parseUgResults(html) })
    } catch {
      return c.json({ results: [], error: 'Search service is temporarily unavailable.' }, 502)
    }
  })

  app.get('/api/fetch-page', async (c) => {
    if (!enforceRateLimit(c, 'fetch-page', 20))
      return c.json({ error: 'Rate limit exceeded. Please wait a minute.' }, 429)
    const url = c.req.query('url') || ''
    const safeUrl = isAllowedChordUrl(url)
    if (!safeUrl) {
      return c.json({ error: 'URL host is not permitted for chord import.' }, 400)
    }
    try {
      let currentTarget: URL = safeUrl
      let res: Response | null = null
      for (let hop = 0; hop < 3; hop++) {
        res = await fetch(currentTarget.toString(), {
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; GuitarPro/1.0)',
            Accept: 'text/html,text/plain',
          },
          redirect: 'manual',
          signal: AbortSignal.timeout(10_000),
        })
        if (res.status >= 300 && res.status < 400) {
          const loc = res.headers.get('location')
          if (!loc) break
          const next = isAllowedChordUrl(new URL(loc, currentTarget).toString())
          if (!next) return c.json({ error: 'Redirect target host is not permitted.' }, 400)
          currentTarget = next
          continue
        }
        break
      }
      if (!res || !res.ok) return c.json({ error: 'Could not fetch chord page.' }, 502)
      const len = Number(res.headers.get('content-length') || '0')
      if (len > MAX_FETCH_BYTES) return c.json({ error: 'Remote page exceeds size limit.' }, 413)
      const html = (await res.text()).slice(0, MAX_FETCH_BYTES)
      const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
      const title = titleMatch?.[1]?.trim() || ''
      // Try to extract embedded chord content (e.g. Ultimate Guitar wiki_tab)
      let extracted = ''
      const contentRe = /&quot;content&quot;:\s*&quot;([\s\S]*?)&quot;/g
      for (const m of html.matchAll(contentRe)) {
        const val = m[1]
        if (val.includes('[ch]') && val.length > extracted.length) extracted = val
      }
      // fallback: any content field containing [ch]
      if (!extracted) {
        const re2 = /"content"\s*:\s*"([\s\S]*?)"/g
        for (const m of html.matchAll(re2)) {
          const val = m[1]
          if (val.includes('[ch]') && val.length > extracted.length) extracted = val
        }
      }
      let text: string
      if (extracted) {
        text = extracted
          .replace(/\\r\\n/g, '\n')
          .replace(/\\n/g, '\n')
          .replace(/\\r/g, '\n')
          .replace(/\\t/g, '\t')
          .replace(/\\"/g, '"')
          .replace(/\\\\/g, '\\')
          .replace(/&quot;/g, '"')
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&nbsp;/g, ' ')
      } else {
        text = html
          .replace(/<script[\s\S]*?<\/script>/gi, '')
          .replace(/<style[\s\S]*?<\/style>/gi, '')
          .replace(/<[^>]+>/g, '\n')
          .replace(/&nbsp;/g, ' ')
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/\n{3,}/g, '\n\n')
      }
      return c.json({
        title: decodeEntities(title)
          .replace(/\s*@\s*Ultimate-Guitar\.Com\s*$/i, '')
          .trim(),
        text: decodeEntities(text).trim().slice(0, 200000),
      })
    } catch {
      return c.json({ error: 'Failed to fetch chord page.' }, 502)
    }
  })

  // YouTube playlist lookup: the original recording plus covers by other players.
  // The public search page is scraped (no API key), and only the fields needed to
  // build an in-app playlist are returned.
  app.get('/api/youtube', async (c) => {
    if (!enforceRateLimit(c, 'youtube', 40))
      return c.json({ videos: [], error: 'Rate limit exceeded.' }, 429)
    const q = (c.req.query('q') || '').trim().slice(0, 120)
    if (!q) return c.json({ videos: [] })
    try {
      const res = await fetch(
        `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`,
        {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept-Language': 'en-US,en;q=0.9',
          },
          signal: AbortSignal.timeout(10_000),
        },
      )
      const html = (await res.text()).slice(0, MAX_FETCH_BYTES)
      const decode = (raw: string) => {
        try {
          return JSON.parse(`"${raw}"`) as string
        } catch {
          return raw
        }
      }
      const videos: { id: string; title: string; channel: string; thumbnail: string }[] = []
      const seen = new Set<string>()
      const re =
        /"videoRenderer":\{"videoId":"([A-Za-z0-9_-]{11})"[\s\S]*?"title":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"\}\][\s\S]*?"ownerText":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/g
      for (const m of html.matchAll(re)) {
        const id = m[1]
        if (seen.has(id)) continue
        seen.add(id)
        videos.push({
          id,
          title: decode(m[2]),
          channel: decode(m[3]),
          thumbnail: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
        })
        if (videos.length >= 8) break
      }
      return c.json({ videos })
    } catch {
      return c.json({ videos: [], error: 'YouTube lookup temporarily unavailable.' }, 502)
    }
  })

  // Lyrics lookup: public proxy so a song can pair its chords with the words.
  // lyrics.ovh is free and needs no key; when only a title is known its suggest
  // endpoint supplies the artist.
  app.get('/api/lyrics', async (c) => {
    if (!enforceRateLimit(c, 'lyrics', 40))
      return c.json({ lyrics: null, error: 'Rate limit exceeded.' }, 429)
    const title = (c.req.query('title') || '').trim().slice(0, 120)
    const artist = (c.req.query('artist') || '').trim().slice(0, 120)
    if (!title) return c.json({ lyrics: null }, 400)
    const db = c.env.DB
    const key = lyricsCacheKey(title, artist)
    if (db) {
      await ensureSchema(db).catch(() => {})
      const cached = await readLyricsCache(db, key)
      if (cached) {
        return c.json({
          versions: cached.versions,
          lyrics: cached.versions[0] ?? null,
          artist,
          title,
          source: cached.source,
          cached: true,
        })
      }
    }
    const found = await findLyrics(title, artist)
    if (db) await writeLyricsCache(db, key, title, artist, found)
    // `lyrics` stays the first version so older clients keep working; `versions` is
    // what the panel switches between.
    return c.json(
      found
        ? {
            versions: found.versions,
            lyrics: found.versions[0] ?? null,
            artist: found.artist,
            title,
            source: found.source,
          }
        : { versions: [], lyrics: null },
    )
  })

  // Fill the lyrics cache for the same-origin app: the built-in catalogue sends its
  // titles here once, so every song's words are already in D1 before anyone opens
  // them. Existing cache rows are skipped so a re-run costs nothing.
  app.post('/api/lyrics/warm', async (c) => {
    if (!enforceRateLimit(c, 'lyrics-warm', 6))
      return c.json({ error: 'Rate limit exceeded.' }, 429)
    const origin = appOrigin(c.req.raw, c.env)
    if (!isSameOriginRequest(c.req.raw, origin))
      return c.json({ error: 'Cross-origin request refused.' }, 403)
    const db = c.env.DB
    if (!db) return c.json({ error: 'This app is still being set up.' }, 503)
    await ensureSchema(db)
    const body = (await c.req.json().catch(() => null)) as { songs?: unknown } | null
    const entries = Array.isArray(body?.songs) ? body!.songs.slice(0, 40) : []
    const songs = entries
      .map((entry) => {
        const item = entry as Record<string, unknown>
        const title = typeof item?.title === 'string' ? item.title.trim().slice(0, 120) : ''
        const artist = typeof item?.artist === 'string' ? item.artist.trim().slice(0, 120) : ''
        return { title, artist }
      })
      .filter((song) => song.title)
    let alreadyCached = 0
    let fetched = 0
    let missing = 0
    // A handful in flight at once: the whole catalogue finishes in seconds instead
    // of waiting out one provider round-trip per song.
    const queue = [...songs]
    await Promise.all(
      Array.from({ length: Math.min(3, queue.length) }, async () => {
        for (let song = queue.shift(); song; song = queue.shift()) {
          const key = lyricsCacheKey(song.title, song.artist)
          if (await readLyricsCache(db, key)) {
            alreadyCached++
            continue
          }
          let found = await findLyrics(song.title, song.artist)
          // Providers throttle a burst of lookups; one patient retry turns a
          // transient miss into a cached lyric instead of a gap in the catalogue.
          if (!found) {
            await new Promise((resolve) => setTimeout(resolve, 700))
            found = await findLyrics(song.title, song.artist)
          }
          if (found) {
            await writeLyricsCache(db, key, song.title, song.artist, found)
            fetched++
          } else {
            missing++
          }
        }
      }),
    )
    return c.json({ ok: true, total: songs.length, alreadyCached, fetched, missing })
  })

  // Authenticated song routes
  app.use('/api/songs/*', async (c, next) => {
    const user = await identify(c)
    if (!user) return c.json({ error: 'Sign in required.' }, 401)
    if (!['GET', 'HEAD'].includes(c.req.method)) {
      const origin = appOrigin(c.req.raw, c.env)
      if (!isSameOriginRequest(c.req.raw, origin))
        return c.json({ error: 'Cross-origin request refused.' }, 403)
    }
    if (!c.env.DB)
      return c.json({ error: 'This app is still being set up.' }, 503)
    await ensureSchema(c.env.DB)
    c.set('user', user)
    c.set('db', c.env.DB)
    await next()
  })

  // Auth for folder routes is handled in each handler

  app.use('/api/onenote/*', async (c, next) => {
    const user = await identify(c)
    if (!user) return c.json({ error: 'Sign in required.' }, 401)
    if (!['GET', 'HEAD'].includes(c.req.method)) {
      const origin = appOrigin(c.req.raw, c.env)
      if (!isSameOriginRequest(c.req.raw, origin))
        return c.json({ error: 'Cross-origin request refused.' }, 403)
    }
    if (!c.env.DB)
      return c.json({ error: 'This app is still being set up.' }, 503)
    await ensureSchema(c.env.DB)
    c.set('user', user)
    c.set('db', c.env.DB)
    await next()
  })

  app.use('/api/onedrive/*', async (c, next) => {
    const user = await identify(c)
    if (!user) return c.json({ error: 'Sign in required.' }, 401)
    if (!['GET', 'HEAD'].includes(c.req.method)) {
      const origin = appOrigin(c.req.raw, c.env)
      if (!isSameOriginRequest(c.req.raw, origin))
        return c.json({ error: 'Cross-origin request refused.' }, 403)
    }
    if (!c.env.DB)
      return c.json({ error: 'This app is still being set up.' }, 503)
    await ensureSchema(c.env.DB)
    c.set('user', user)
    c.set('db', c.env.DB)
    await next()
  })

  app.get('/api/songs', async (c) => {
    const result = await c
      .get('db')
      .prepare(
        'SELECT * FROM songs WHERE owner_sub = ? ORDER BY updated_at DESC, id DESC LIMIT 200',
      )
      .bind(c.get('user').sub)
      .all<SongRow>()
    return c.json({ songs: result.results.map(mapSong) })
  })

  app.post('/api/songs', async (c) => {
    const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null
    if (!body || typeof body !== 'object' || Array.isArray(body))
      return c.json({ error: 'Invalid body.' }, 400)
    const allowed = new Set(['title','artist','key','capo','bpm','timeSignature','body','lyrics','source','sourceUrl','audioUrl','youtubeId','folderId'])
    if (Object.keys(body).some((k) => !allowed.has(k)))
      return c.json({ error: 'Invalid field.' }, 400)
    if (typeof body.title !== 'string') return c.json({ error: 'Invalid title.' }, 400)
    if (typeof body.body !== 'string') return c.json({ error: 'Invalid body.' }, 400)
    const title = body.title.trim()
    const songBody = body.body.trim()
    if (!title) return c.json({ error: 'Title required.' }, 400)
    if (!songBody) return c.json({ error: 'Body required.' }, 400)
    if (title.length > 200) return c.json({ error: 'Title too long.' }, 400)
    if (songBody.length > 200000) return c.json({ error: 'Body too long.' }, 400)
    const lyrics = Array.isArray(body.lyrics)
      ? body.lyrics.filter(
          (l) =>
            l &&
            typeof l === 'object' &&
            typeof (l as { lang?: unknown }).lang === 'string' &&
            typeof (l as { text?: unknown }).text === 'string',
        )
      : body.lyrics === undefined
        ? (deriveLyricsFromBody(songBody)
            ? [deriveLyricsFromBody(songBody)!].map((d) => ({ lang: d.lang, text: d.text, source: 'sheet' }))
            : undefined)
        : undefined
    const now = Date.now()
    const song = {
      id: crypto.randomUUID(),
      ownerSub: c.get('user').sub,
      title,
      artist: body.artist ? String(body.artist).trim().slice(0, 200) : undefined,
      key: body.key ? String(body.key).trim().slice(0, 20) : undefined,
      capo: typeof body.capo === 'number' ? body.capo : undefined,
      bpm: typeof body.bpm === 'number' ? body.bpm : undefined,
      timeSignature: body.timeSignature ? String(body.timeSignature).trim().slice(0, 20) : undefined,
      body: songBody,
      source: body.source ? String(body.source).trim().slice(0, 100) : undefined,
      sourceUrl: body.sourceUrl ? String(body.sourceUrl).trim().slice(0, 500) : undefined,
      audioUrl: body.audioUrl ? String(body.audioUrl).trim().slice(0, 500) : undefined,
      youtubeId: body.youtubeId ? String(body.youtubeId).trim().slice(0, 50) : undefined,
      lyrics: lyrics ? JSON.stringify(lyrics) : undefined,
      folderId: body.folderId !== undefined ? body.folderId : undefined,
      createdAt: now,
      updatedAt: now,
    }
    await c
      .get('db')
      .prepare(
        `INSERT INTO songs (id, owner_sub, title, artist, key, capo, bpm, time_signature, body, lyrics, source, source_url, audio_url, youtube_id, folder_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        song.id,
        song.ownerSub,
        song.title,
        song.artist ?? null,
        song.key ?? null,
        song.capo ?? null,
        song.bpm ?? null,
        song.timeSignature ?? null,
        song.body,
        song.lyrics ?? null,
        song.source ?? null,
        song.sourceUrl ?? null,
        song.audioUrl ?? null,
        song.youtubeId ?? null,
        song.folderId ?? null,
        now,
        now,
      )
      .run()
    return c.json({ song: { ...song, lyrics } }, 201)
  })

  // Multipart document upload endpoint
  app.post('/api/upload', async (c) => {
    const user = await identify(c)
    if (!user) return c.json({ error: 'Sign in required.' }, 401)
    if (!c.env.DB) return c.json({ error: 'This app is still being set up.' }, 503)
    await ensureSchema(c.env.DB)
    c.set('user', user)
    c.set('db', c.env.DB)

    // Origin check for mutations
    const origin = appOrigin(c.req.raw, c.env)
    if (!isSameOriginRequest(c.req.raw, origin))
      return c.json({ error: 'Cross-origin request refused.' }, 403)

    try {
      const body = await c.req.parseBody()
      const file = body.file as File | undefined
      if (!file || !(file instanceof File))
        return c.json({ error: 'No file provided.' }, 400)
      if (!enforceRateLimit(c, 'upload', 20))
        return c.json({ error: 'Too many uploads. Please wait a minute.' }, 429)
      if (file.size > 15 * 1024 * 1024)
        return c.json({ error: 'File exceeds the 15 MB maximum upload size.' }, 413)

      const name = file.name.toLowerCase()
      let text = ''

      if (name.endsWith('.txt') || name.endsWith('.md') || name.endsWith('.chordpro') || name.endsWith('.cho') || name.endsWith('.crd') || name.endsWith('.pro')) {
        text = await file.text()
      } else if (name.endsWith('.html') || name.endsWith('.htm')) {
        const html = await file.text()
        text = html
          .replace(/<script[\s\S]*?<\/script>/gi, '')
          .replace(/<style[\s\S]*?<\/style>/gi, '')
          .replace(/<[^>]+>/g, '\n')
          .replace(/&nbsp;/g, ' ')
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/\n{3,}/g, '\n\n')
          .trim()
      } else if (name.endsWith('.pdf')) {
        return c.json({ error: 'PDF parsing requires client-side processing. Please use the upload page in the browser.' }, 400)
      } else if (name.endsWith('.docx')) {
        return c.json({ error: 'DOCX parsing requires client-side processing. Please use the upload page in the browser.' }, 400)
      } else {
        return c.json({ error: 'Unsupported file format.' }, 400)
      }

      if (!text.trim())
        return c.json({ error: 'File is empty or could not be read.' }, 400)

      // Normalize: trim and limit size
      text = text.trim().slice(0, 200000)

      // Derive title from filename or first non-chord line
      const fromFile = file.name
        .replace(/\.[^.]+$/, '')
        .replace(/[_-]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim() || 'Uploaded song'
      const firstLine = text
        .split('\n')
        .map((l) => l.trim())
        .find((l) => l && !l.includes('['))
      const looksLikeTitle =
        firstLine &&
        firstLine.length <= 70 &&
        !/^\[/.test(firstLine) &&
        !/^[|\d\s]+$/.test(firstLine)
      const title = (looksLikeTitle ? firstLine : fromFile).slice(0, 200)

      // Attach the words when they exist online, so the saved song pairs its
      // chords with the lyrics.
      let lyrics: { lang: string; text: string; source?: string }[] | null = null
      try {
        const found = await findLyrics(title)
        if (found) lyrics = found.versions
      } catch {
        // keep the import when the lyrics service is unreachable
      }
      // If no online words were found but the sheet itself carries lyrics, save
      // those so they are displayed by default.
      if (!lyrics) {
        const derived = deriveLyricsFromBody(text)
        if (derived) lyrics = [{ lang: derived.lang, text: derived.text, source: 'sheet' }]
      }

      const now = Date.now()
      const song = {
        id: crypto.randomUUID(),
        ownerSub: c.get('user').sub,
        title,
        body: text,
        lyrics: lyrics ? JSON.stringify(lyrics) : null,
        source: 'upload',
        createdAt: now,
        updatedAt: now,
      }

      await c
        .get('db')
        .prepare(
          `INSERT INTO songs (id, owner_sub, title, artist, key, capo, bpm, time_signature, body, lyrics, source, source_url, audio_url, youtube_id, folder_id, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          song.id,
          song.ownerSub,
          song.title,
          null,
          null,
          null,
          null,
          null,
          song.body,
          song.lyrics,
          song.source,
          null,
          null,
          null,
          null,
          now,
          now,
        )
        .run()

      return c.json({ song: { ...song, lyrics: lyrics ?? undefined } }, 201)
    } catch {
      return c.json({ error: 'Upload failed. Please check the file format and try again.' }, 500)
    }
  })

  app.get('/api/songs/:id', async (c) => {
    const row = await c
      .get('db')
      .prepare('SELECT * FROM songs WHERE id = ? AND owner_sub = ?')
      .bind(c.req.param('id'), c.get('user').sub)
      .first<SongRow>()
    return row ? c.json({ song: mapSong(row) }) : c.json({ error: 'Not found.' }, 404)
  })

  const updateSong: Handler<AppContext> = async (c) => {
    const id = c.req.param('id')
    const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null
    if (!body || typeof body !== 'object' || Array.isArray(body))
      return c.json({ error: 'Invalid body.' }, 400)
    const existing = await c
      .get('db')
      .prepare('SELECT * FROM songs WHERE id = ? AND owner_sub = ?')
      .bind(id, c.get('user').sub)
      .first<SongRow>()
    if (!existing) return c.json({ error: 'Not found.' }, 404)
    const title = body.title !== undefined ? String(body.title).trim() : existing.title
    const songBody = body.body !== undefined ? String(body.body).trim() : existing.body
    if (!title) return c.json({ error: 'Title required.' }, 400)
    if (!songBody) return c.json({ error: 'Body required.' }, 400)
    const derivedForUpdate =
      body.lyrics === undefined && existing.lyrics === null ? deriveLyricsFromBody(songBody) : null
    const now = Date.now()
    const row = await c
      .get('db')
      .prepare(
        `UPDATE songs SET title=?, artist=?, key=?, capo=?, bpm=?, time_signature=?, body=?, lyrics=?, source=?, source_url=?, audio_url=?, youtube_id=?, folder_id=?, updated_at=? WHERE id=? AND owner_sub=? RETURNING *`,
      )
      .bind(
        title,
        body.artist !== undefined ? (body.artist ? String(body.artist).trim().slice(0, 200) : null) : existing.artist,
        body.key !== undefined ? (body.key ? String(body.key).trim().slice(0, 20) : null) : existing.key,
        body.capo !== undefined ? (typeof body.capo === 'number' ? body.capo : null) : existing.capo,
        body.bpm !== undefined ? (typeof body.bpm === 'number' ? body.bpm : null) : existing.bpm,
        body.timeSignature !== undefined ? (body.timeSignature ? String(body.timeSignature).trim().slice(0, 20) : null) : existing.time_signature,
        songBody,
        body.lyrics !== undefined
          ? JSON.stringify(body.lyrics)
          : derivedForUpdate
            ? JSON.stringify([{ lang: derivedForUpdate.lang, text: derivedForUpdate.text, source: 'sheet' }])
            : existing.lyrics,
        body.source !== undefined ? (body.source ? String(body.source).trim().slice(0, 100) : null) : existing.source,
        body.sourceUrl !== undefined ? (body.sourceUrl ? String(body.sourceUrl).trim().slice(0, 500) : null) : existing.source_url,
        body.audioUrl !== undefined ? (body.audioUrl ? String(body.audioUrl).trim().slice(0, 500) : null) : existing.audio_url,
        body.youtubeId !== undefined ? (body.youtubeId ? String(body.youtubeId).trim().slice(0, 50) : null) : existing.youtube_id,
        body.folderId !== undefined ? body.folderId : existing.folder_id,
        now,
        id,
        c.get('user').sub,
      )
      .first<SongRow>()
    return row ? c.json({ song: mapSong(row) }) : c.json({ error: 'Not found.' }, 404)
  }
  app.patch('/api/songs/:id', updateSong)

  app.delete('/api/songs/:id', async (c) => {
    const removed = await c
      .get('db')
      .prepare('DELETE FROM songs WHERE id = ? AND owner_sub = ? RETURNING id')
      .bind(c.req.param('id'), c.get('user').sub)
      .first()
    return removed ? c.json({ ok: true }) : c.json({ error: 'Not found.' }, 404)
  })

  // Onedrive token routes
  app.post('/api/onedrive/token', async (c) => {
    const user = await identify(c)
    if (!user) return c.json({ error: 'Sign in required.' }, 401)
    if (!c.env.DB) return c.json({ error: 'This app is still being set up.' }, 503)
    await ensureSchema(c.env.DB)
    c.set('user', user)
    c.set('db', c.env.DB)
    const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null
    if (!body || typeof body !== 'object' || Array.isArray(body))
      return c.json({ error: 'Invalid body.' }, 400)
    if (typeof body.access_token !== 'string') return c.json({ error: 'access_token required.' }, 400)
    const now = Date.now()
    const expiresAt = body.expires_in != null ? now + Number(body.expires_in) * 1000 : now + 3600 * 1000
    await c
      .get('db')
      .prepare(
        `INSERT OR REPLACE INTO onedrive_tokens (owner_sub, access_token, refresh_token, expires_at, scope, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind(c.get('user').sub, body.access_token, body.refresh_token || null, expiresAt, body.scope || null, now)
      .run()
    return c.json({ ok: true })
  })

  app.get('/api/onedrive/token', async (c) => {
    const user = await identify(c)
    if (!user) return c.json({ error: 'Sign in required.' }, 401)
    if (!c.env.DB) return c.json({ error: 'This app is still being set up.' }, 503)
    await ensureSchema(c.env.DB)
    c.set('user', user)
    c.set('db', c.env.DB)
    const row = await c
      .get('db')
      .prepare('SELECT owner_sub, expires_at, scope FROM onedrive_tokens WHERE owner_sub = ?')
      .bind(c.get('user').sub)
      .first<{ owner_sub: string; expires_at: number; scope: string | null }>()
    return row ? c.json({ ok: true, connected: true, expires_at: row.expires_at, scope: row.scope }) : c.json({ ok: false, connected: false })
  })

  app.delete('/api/onedrive/token', async (c) => {
    const user = await identify(c)
    if (!user) return c.json({ error: 'Sign in required.' }, 401)
    if (!isSameOriginRequest(c.req.raw, appOrigin(c.req.raw, c.env)))
      return c.json({ error: 'Cross-origin request refused.' }, 403)
    if (!c.env.DB) return c.json({ error: 'This app is still being set up.' }, 503)
    await ensureSchema(c.env.DB)
    c.set('user', user)
    c.set('db', c.env.DB)
    const removed = await c
      .get('db')
      .prepare('DELETE FROM onedrive_tokens WHERE owner_sub = ? RETURNING owner_sub')
      .bind(c.get('user').sub)
      .first()
    return removed ? c.json({ ok: true }) : c.json({ ok: false })
  })

  // Amendment 13 (Israel Privacy Law): full data export and erasure for the signed-in user or guest session.
  app.get('/api/account/export', async (c) => {
    if (!enforceRateLimit(c, 'account-export', 15))
      return c.json({ error: 'Too many requests.' }, 429)
    const user = await identify(c)
    if (!user) return c.json({ error: 'Sign in required.' }, 401)
    if (!c.env.DB) return c.json({ error: 'This app is still being set up.' }, 503)
    await ensureSchema(c.env.DB)
    const db = c.env.DB
    const songsRows = await db.prepare('SELECT * FROM songs WHERE owner_sub = ? ORDER BY updated_at DESC').bind(user.sub).all<SongRow>()
    const folderRows = await db.prepare('SELECT id, name, parent_id, created_at, updated_at FROM folders WHERE owner_sub = ?').bind(user.sub).all()
    const tokenRow = await db.prepare('SELECT expires_at, scope, updated_at FROM onedrive_tokens WHERE owner_sub = ?').bind(user.sub).first()
    return c.json({
      exportedAt: new Date().toISOString(),
      controller: 'Aviv Ashkenazi (avivashke95@gmail.com)',
      subject: user.sub,
      songs: songsRows.results.map(mapSong),
      folders: folderRows.results,
      onedriveConnection: tokenRow ?? null,
    })
  })

  app.delete('/api/account/data', async (c) => {
    if (!enforceRateLimit(c, 'account-delete', 10))
      return c.json({ error: 'Too many requests.' }, 429)
    const user = await identify(c)
    if (!user) return c.json({ error: 'Sign in required.' }, 401)
    if (!isSameOriginRequest(c.req.raw, appOrigin(c.req.raw, c.env)))
      return c.json({ error: 'Cross-origin request refused.' }, 403)
    if (!c.env.DB) return c.json({ error: 'This app is still being set up.' }, 503)
    await ensureSchema(c.env.DB)
    const db = c.env.DB
    await db.prepare('DELETE FROM songs WHERE owner_sub = ?').bind(user.sub).run()
    await db.prepare('DELETE FROM folders WHERE owner_sub = ?').bind(user.sub).run()
    await db.prepare('DELETE FROM onedrive_tokens WHERE owner_sub = ?').bind(user.sub).run()
    if (user.sub.startsWith('guest:')) {
      setCookie(c, GUEST_COOKIE, '', { path: '/', maxAge: 0, httpOnly: true, sameSite: 'Lax', secure: new URL(c.req.url).protocol === 'https:' })
    }
    return c.json({ ok: true, deleted: true })
  })

  // Folder routes
  app.get('/api/folders', async (c) => {
    try {
      const user = await identify(c)
      if (!user) return c.json({ error: 'Sign in required.' }, 401)
      if (!c.env.DB) return c.json({ error: 'This app is still being set up.' }, 503)
      await ensureSchema(c.env.DB)
      c.set('user', user)
      c.set('db', c.env.DB)
      const rows = await c
        .get('db')
        .prepare('SELECT * FROM folders WHERE owner_sub = ? ORDER BY created_at DESC')
        .bind(c.get('user').sub)
        .all<{ id: string; name: string; parent_id: string | null; created_at: number; updated_at: number }>()
      return c.json({ folders: rows.results.map((r) => ({ id: r.id, name: r.name, parentId: r.parent_id, createdAt: r.created_at, updatedAt: r.updated_at })) })
    } catch {
      return c.json({ error: 'Failed to load folders.' }, 500)
    }
  })

  app.post('/api/folders', async (c) => {
    const user = await identify(c)
    if (!user) return c.json({ error: 'Sign in required.' }, 401)
    if (!isSameOriginRequest(c.req.raw, appOrigin(c.req.raw, c.env)))
      return c.json({ error: 'Cross-origin request refused.' }, 403)
    if (!c.env.DB) return c.json({ error: 'This app is still being set up.' }, 503)
    await ensureSchema(c.env.DB)
    c.set('user', user)
    c.set('db', c.env.DB)
    const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null
    if (!body || typeof body !== 'object' || Array.isArray(body))
      return c.json({ error: 'Invalid body.' }, 400)
    if (typeof body.name !== 'string') return c.json({ error: 'Name required.' }, 400)
    const name = body.name.trim().slice(0, 100)
    if (!name) return c.json({ error: 'Name required.' }, 400)
    const now = Date.now()
    const folder = {
      id: crypto.randomUUID(),
      ownerSub: c.get('user').sub,
      name,
      parentId: body.parentId || null,
      createdAt: now,
      updatedAt: now,
    }
    await c
      .get('db')
      .prepare(
        `INSERT INTO folders (id, owner_sub, name, parent_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind(folder.id, folder.ownerSub, folder.name, folder.parentId, folder.createdAt, folder.updatedAt)
      .run()
    return c.json({ ok: true, folder }, 201)
  })

  app.delete('/api/folders/:id', async (c) => {
    const user = await identify(c)
    if (!user) return c.json({ error: 'Sign in required.' }, 401)
    if (!isSameOriginRequest(c.req.raw, appOrigin(c.req.raw, c.env)))
      return c.json({ error: 'Cross-origin request refused.' }, 403)
    if (!c.env.DB) return c.json({ error: 'This app is still being set up.' }, 503)
    await ensureSchema(c.env.DB)
    c.set('user', user)
    c.set('db', c.env.DB)
    const id = c.req.param('id')
    const existing = await c
      .get('db')
      .prepare('SELECT * FROM folders WHERE id = ? AND owner_sub = ?')
      .bind(id, c.get('user').sub)
      .first()
    if (!existing) return c.json({ error: 'Not found.' }, 404)
    // Check for child folders
    const childCount = await c
      .get('db')
      .prepare('SELECT COUNT(*) as cnt FROM folders WHERE parent_id = ?')
      .bind(id)
      .first<{ cnt: number }>()
    if ((childCount?.cnt ?? 0) > 0) return c.json({ error: 'Cannot delete folder with child folders.' }, 400)
    // Check for songs in this folder
    const songCount = await c
      .get('db')
      .prepare('SELECT COUNT(*) as cnt FROM songs WHERE folder_id = ? AND owner_sub = ?')
      .bind(id, c.get('user').sub)
      .first<{ cnt: number }>()
    if ((songCount?.cnt ?? 0) > 0) return c.json({ error: 'Cannot delete folder with songs.' }, 400)
    await c
      .get('db')
      .prepare('DELETE FROM folders WHERE id = ? AND owner_sub = ?')
      .bind(id, c.get('user').sub)
      .run()
    return c.json({ ok: true })
  })

  app.patch('/api/folders/:id', async (c) => {
    const user = await identify(c)
    if (!user) return c.json({ error: 'Sign in required.' }, 401)
    if (!isSameOriginRequest(c.req.raw, appOrigin(c.req.raw, c.env)))
      return c.json({ error: 'Cross-origin request refused.' }, 403)
    if (!c.env.DB) return c.json({ error: 'This app is still being set up.' }, 503)
    await ensureSchema(c.env.DB)
    c.set('user', user)
    c.set('db', c.env.DB)
    const id = c.req.param('id')
    const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null
    if (!body || typeof body !== 'object' || Array.isArray(body))
      return c.json({ error: 'Invalid body.' }, 400)
    const existing = await c
      .get('db')
      .prepare('SELECT * FROM folders WHERE id = ? AND owner_sub = ?')
      .bind(id, c.get('user').sub)
      .first()
    if (!existing) return c.json({ error: 'Not found.' }, 404)
    const name = body.name !== undefined ? String(body.name).trim().slice(0, 100) : existing.name
    if (!name) return c.json({ error: 'Name required.' }, 400)
    const now = Date.now()
    await c
      .get('db')
      .prepare(`UPDATE folders SET name=?, updated_at=? WHERE id=? AND owner_sub=?`)
      .bind(name, now, id, c.get('user').sub)
      .run()
    return c.json({ ok: true, folder: { id, name, updatedAt: now } })
  })

  app.get('/api/folders/:id/songs', async (c) => {
    const user = await identify(c)
    if (!user) return c.json({ error: 'Sign in required.' }, 401)
    if (!c.env.DB) return c.json({ error: 'This app is still being set up.' }, 503)
    await ensureSchema(c.env.DB)
    c.set('user', user)
    c.set('db', c.env.DB)
    const id = c.req.param('id')
    const rows = await c
      .get('db')
      .prepare(`SELECT * FROM songs WHERE folder_id = ? AND owner_sub = ? ORDER BY updated_at DESC, id DESC`)
      .bind(id, c.get('user').sub)
      .all<SongRow>()
    return c.json({ songs: rows.results.map(mapSong) })
  })

  // Onedrive import endpoint - fetch songs from OneDrive
  app.post('/api/onedrive/import', async (c) => {
    const user = await identify(c)
    if (!user) return c.json({ error: 'Sign in required.' }, 401)
    if (!c.env.DB) return c.json({ error: 'This app is still being set up.' }, 503)
    await ensureSchema(c.env.DB)
    c.set('user', user)
    c.set('db', c.env.DB)
    const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null
    if (!body || typeof body !== 'object' || Array.isArray(body))
      return c.json({ error: 'Invalid body.' }, 400)
    if (typeof body.folderId !== 'string') return c.json({ error: 'folderId required.' }, 400)
    // Verify folder ownership
    const folder = await c
      .get('db')
      .prepare('SELECT * FROM folders WHERE id = ? AND owner_sub = ?')
      .bind(body.folderId, c.get('user').sub)
      .first()
    if (!folder) return c.json({ error: 'Folder not found or access denied.' }, 403)

    // Get stored OneDrive token
    const tokenRow = await c
      .get('db')
      .prepare('SELECT * FROM onedrive_tokens WHERE owner_sub = ?')
      .bind(c.get('user').sub)
      .first<{ access_token: string; expires_at: number }>()
    if (!tokenRow) return c.json({ error: 'OneDrive not connected. Please connect first.' }, 400)
    if (Date.now() > tokenRow.expires_at) return c.json({ error: 'OneDrive token expired. Please reconnect.' }, 400)

    const accessToken = tokenRow.access_token
    const importedSongs: string[] = []
    const errors: string[] = []

    try {
      // List files in the OneDrive root (or a validated child folder path)
      const drivePath = isValidOneDrivePath(body.path)
      if (!drivePath) return c.json({ error: 'Invalid OneDrive path.' }, 400)
      const listUrl = `https://graph.microsoft.com/v1.0${drivePath}`
      const listRes = await fetch(listUrl, {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(10_000),
      })
      if (!listRes.ok) {
        return c.json({ error: `OneDrive API error (${listRes.status}).` }, 502)
      }
      const listData = await listRes.json() as { value?: { id: string; name: string; file?: { mimeType: string }; size?: number }[] }
      const files = listData.value || []

      // Supported file types for song import
      const supportedExtensions = ['.txt', '.md', '.chordpro', '.cho', '.crd', '.pro', '.docx', '.pdf']

      for (const file of files) {
        const ext = '.' + file.name.split('.').pop()?.toLowerCase()
        if (!supportedExtensions.includes(ext)) continue
        if (!file.file) continue

        try {
          // Get file content download URL
          const contentRes = await fetch(`https://graph.microsoft.com/v1.0/me/drive/items/${file.id}/content`, {
            headers: { Authorization: `Bearer ${accessToken}` },
          })
          if (!contentRes.ok) {
            errors.push(`${file.name}: Failed to download (${contentRes.status})`)
            continue
          }

          let text = ''
          const contentType = contentRes.headers.get('content-type') || ''

          if (ext === '.docx') {
            // For DOCX, we'd need to parse it server-side
            // For now, skip binary files that need special parsing
            errors.push(`${file.name}: DOCX parsing requires client-side processing`)
            continue
          } else if (ext === '.pdf') {
            errors.push(`${file.name}: PDF parsing requires client-side processing`)
            continue
          } else {
            text = await contentRes.text()
          }

          if (!text.trim()) {
            errors.push(`${file.name}: Empty file`)
            continue
          }

          // Create song from file content
          const now = Date.now()
          const title = file.name.replace(/\.[^.]+$/, '').trim().slice(0, 200)
          // Attach the words when the file name identifies a song with lyrics online.
          let lyrics: string | null = null
          try {
            const found = await findLyrics(title)
            if (found) lyrics = JSON.stringify(found.versions)
          } catch {
            // ignore lookup failures
          }
          const song = {
            id: crypto.randomUUID(),
            ownerSub: c.get('user').sub,
            title,
            body: text.slice(0, 200000),
            lyrics,
            source: 'onedrive',
            sourceUrl: `onedrive://${file.id}`,
            folderId: body.folderId,
            createdAt: now,
            updatedAt: now,
          }

          await c
            .get('db')
            .prepare(
              `INSERT INTO songs (id, owner_sub, title, artist, key, capo, bpm, time_signature, body, lyrics, source, source_url, audio_url, youtube_id, folder_id, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            )
            .bind(
              song.id,
              song.ownerSub,
              song.title,
              null,
              null,
              null,
              null,
              null,
              song.body,
              song.lyrics,
              song.source,
              song.sourceUrl,
              null,
              null,
              song.folderId,
              now,
              now,
            )
            .run()

          importedSongs.push(file.name)
        } catch {
          errors.push(`${file.name}: Failed to import file.`)
        }
      }

      return c.json({
        ok: true,
        imported: importedSongs.length,
        importedFiles: importedSongs,
        errors: errors.length > 0 ? errors : undefined,
        totalFiles: files.length,
      })
    } catch {
      return c.json({ error: 'OneDrive import failed.' }, 500)
    }
  })

  // OneNote import: reads the signed-in user's notebooks through Microsoft Graph and
  // turns each page into a song. A page is the natural unit because people keep one
  // song per page; pages without lyrics or chords are skipped and reported, never
  // saved as empty songs.
  app.post('/api/onenote/import', async (c) => {
    const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null
    if (!body || typeof body !== 'object' || Array.isArray(body))
      return c.json({ error: 'Invalid body.' }, 400)
    const folderId = typeof body.folderId === 'string' && body.folderId ? body.folderId : null
    if (folderId) {
      const folder = await c
        .get('db')
        .prepare('SELECT id FROM folders WHERE id = ? AND owner_sub = ?')
        .bind(folderId, c.get('user').sub)
        .first()
      if (!folder) return c.json({ error: 'Folder not found or access denied.' }, 403)
    }

    const tokenRow = await c
      .get('db')
      .prepare('SELECT * FROM onedrive_tokens WHERE owner_sub = ?')
      .bind(c.get('user').sub)
      .first<{ access_token: string; expires_at: number }>()
    if (!tokenRow)
      return c.json(
        { error: 'Microsoft 365 is not connected. Paste a Graph token with Notes.Read first.' },
        400,
      )
    if (Date.now() > tokenRow.expires_at)
      return c.json({ error: 'Microsoft token expired. Connect again.' }, 400)

    const accessToken = tokenRow.access_token
    const maxPages = Math.min(Math.max(Number(body.maxPages) || 25, 1), 25)
    const started = Date.now()
    const importedTitles: string[] = []
    const skipped: string[] = []
    const errors: string[] = []
    let seenPages = 0

    type GraphPage = {
      id: string
      title?: string
      contentUrl?: string
      parentNotebook?: { displayName?: string }
      parentSection?: { displayName?: string }
    }

    try {
      let listUrl: string | undefined =
        `https://graph.microsoft.com/v1.0/me/onenote/pages?$top=100&$select=id,title,contentUrl&$expand=parentNotebook,parentSection`
      const pages: GraphPage[] = []
      while (listUrl && pages.length < maxPages) {
        const listRes = await fetch(listUrl, {
          headers: { Authorization: `Bearer ${accessToken}` },
        })
        if (!listRes.ok) {
          const detail = (await listRes.text()).slice(0, 300)
          return c.json(
            {
              error:
                listRes.status === 401 || listRes.status === 403
                  ? 'This token cannot read OneNote. Reconnect with the Notes.Read scope.'
                  : `OneNote API error: ${listRes.status}`,
              detail,
            },
            listRes.status === 401 || listRes.status === 403 ? 403 : 500,
          )
        }
        const data = (await listRes.json()) as {
          value?: GraphPage[]
          '@odata.nextLink'?: string
        }
        pages.push(...(data.value || []))
        const nextLink = data['@odata.nextLink']
        if (nextLink) {
          try {
            const parsedNext = new URL(nextLink)
            listUrl = parsedNext.origin === 'https://graph.microsoft.com' ? parsedNext.toString() : undefined
          } catch {
            listUrl = undefined
          }
        } else {
          listUrl = undefined
        }
      }

      for (const page of pages.slice(0, maxPages)) {
        seenPages++
        const rawTitle = page.title || 'OneNote page'
        const title = cleanOneNoteTitle(rawTitle)
        try {
          const fallbackUrl = `https://graph.microsoft.com/v1.0/me/onenote/pages/${encodeURIComponent(page.id)}/content`
          let contentUrl = fallbackUrl
          if (page.contentUrl) {
            try {
              const parsedContent = new URL(page.contentUrl)
              if (parsedContent.origin === 'https://graph.microsoft.com') contentUrl = parsedContent.toString()
            } catch {}
          }
          const contentRes = await fetch(contentUrl, {
            headers: { Authorization: `Bearer ${accessToken}`, Accept: 'text/html' },
            signal: AbortSignal.timeout(10_000),
          })
          if (!contentRes.ok) {
            errors.push(`${title}: page download failed (${contentRes.status})`)
            continue
          }
          const text = oneNoteHtmlToText(await contentRes.text()).slice(0, 200000)
          if (!looksLikeSongPage(text)) {
            skipped.push(title)
            continue
          }
          const sourceUrl = `onenote://${page.id}`
          const existing = await c
            .get('db')
            .prepare('SELECT id FROM songs WHERE owner_sub = ? AND source_url = ?')
            .bind(c.get('user').sub, sourceUrl)
            .first()
          if (existing) {
            skipped.push(`${title} (already imported)`)
            continue
          }
          const now = Date.now()
          await c
            .get('db')
            .prepare(
              `INSERT INTO songs (id, owner_sub, title, artist, key, capo, bpm, time_signature, body, lyrics, source, source_url, audio_url, youtube_id, folder_id, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            )
            .bind(
              crypto.randomUUID(),
              c.get('user').sub,
              title,
              page.parentNotebook?.displayName || null,
              null,
              null,
              null,
              null,
              text,
              null,
              'onenote',
              sourceUrl,
              null,
              null,
              folderId,
              now,
              now,
            )
            .run()
          importedTitles.push(title)
        } catch {
          errors.push(`${title}: Failed to import page.`)
        }
      }

      return c.json({
        ok: true,
        imported: importedTitles.length,
        importedTitles,
        skipped: skipped.length ? skipped : undefined,
        errors: errors.length ? errors : undefined,
        totalPages: seenPages,
        elapsedMs: Date.now() - started,
      })
    } catch {
      return c.json({ error: 'OneNote import failed.' }, 500)
    }
  })

  // Pages exported from OneNote to disk (File > Export > HTML or PDF). This path
  // needs no token, no app registration and no browser session, which is what makes
  // a personal Microsoft account usable. Pages are keyed by notebook + page title,
  // so importing the same notebook again updates the songs instead of duplicating.
  app.post('/api/onenote/export', async (c) => {
    await ensureSchema(c.get('db'))
    const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null
    if (!body || typeof body !== 'object' || Array.isArray(body))
      return c.json({ error: 'Invalid body.' }, 400)
    const pages = Array.isArray(body.pages) ? body.pages : null
    if (!pages || pages.length === 0) return c.json({ error: 'No pages to import.' }, 400)
    if (pages.length > 50)
      return c.json({ error: 'Too many pages in one request (max 50).' }, 400)

    const folderId = typeof body.folderId === 'string' && body.folderId ? body.folderId : null
    if (folderId) {
      const folder = await c
        .get('db')
        .prepare('SELECT id FROM folders WHERE id = ? AND owner_sub = ?')
        .bind(folderId, c.get('user').sub)
        .first()
      if (!folder) return c.json({ error: 'Folder not found or access denied.' }, 403)
    }

    const owner = c.get('user').sub
    const now = Date.now()
    const importedTitles: string[] = []
    const updatedTitles: string[] = []
    let skipped = 0

    for (const raw of pages) {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        skipped++
        continue
      }
      const page = raw as Record<string, unknown>
      const title = typeof page.title === 'string' ? page.title.trim().slice(0, 200) : ''
      const sheet = typeof page.body === 'string' ? page.body.trim() : ''
      const sourceKey = typeof page.sourceKey === 'string' ? page.sourceKey.trim().slice(0, 300) : ''
      if (!title || !sourceKey || sheet.length < 3 || sheet.length > 200000) {
        skipped++
        continue
      }
      const artist =
        typeof page.notebook === 'string' && page.notebook.trim()
          ? page.notebook.trim().slice(0, 200)
          : null
      const sourceUrl = `onenote-export:${sourceKey}`

      const existing = await c
        .get('db')
        .prepare('SELECT id FROM songs WHERE owner_sub = ? AND source_url = ?')
        .bind(owner, sourceUrl)
        .first<{ id: string }>()

      if (existing) {
        // Same page: refresh the sheet in place and keep its folder and play-along.
        // Lyrics are re-derived from the (possibly changed) body so they stay in sync.
        const derived = deriveLyricsFromBody(sheet)
        const lyricsJson = derived ? JSON.stringify([{ lang: derived.lang, text: derived.text, source: 'sheet' }]) : null
        await c
          .get('db')
          .prepare('UPDATE songs SET title = ?, artist = ?, body = ?, lyrics = ?, updated_at = ? WHERE id = ? AND owner_sub = ?')
          .bind(title, artist, sheet, lyricsJson, now, existing.id, owner)
          .run()
        updatedTitles.push(title)
        continue
      }

      const derivedInsert = deriveLyricsFromBody(sheet)
      const lyricsJsonInsert = derivedInsert ? JSON.stringify([{ lang: derivedInsert.lang, text: derivedInsert.text, source: 'sheet' }]) : null
      await c
        .get('db')
        .prepare(
          `INSERT INTO songs (id, owner_sub, title, artist, body, lyrics, source, source_url, folder_id, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          crypto.randomUUID(),
          owner,
          title,
          artist,
          sheet,
          lyricsJsonInsert,
          'onenote-export',
          sourceUrl,
          folderId,
          now,
          now,
        )
        .run()
      importedTitles.push(title)
    }

    return c.json({
      ok: true,
      imported: importedTitles.length,
      updated: updatedTitles.length,
      skipped,
      importedTitles,
      updatedTitles,
      total: pages.length,
    })
  })

  app.notFound((c) =>
    c.req.path === '/api' || c.req.path.startsWith('/api/')
      ? c.json({ error: 'Endpoint not found.' }, 404)
      : c.env.ASSETS.fetch(c.req.raw),
  )
  app.onError((error, c) => {
    // Keep the message out of the response, but make the failure findable in logs:
    // a 500 nobody can diagnose is a bug that never gets fixed.
    console.error(
      `[guitar-pro] ${c.req.method} ${new URL(c.req.url).pathname} failed:`,
      error instanceof Error ? error.stack || error.message : String(error),
    )
    return c.json({ error: 'Something went wrong. Please try again.' }, 500)
  })
  return app
}