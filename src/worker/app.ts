import { isSameOriginRequest } from '@freebuff/auth'
import type { FreebuffUser } from '@freebuff/auth'
import { Hono, type Handler } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { appOrigin, currentUser, isLocalPreview, type Env } from './auth'
import { ensureSchema, mapSong, type SongRow } from './db'

type AppContext = {
  Bindings: Env
  Variables: { user: FreebuffUser; db: D1Database }
}
type Authenticate = (request: Request, env: Env) => Promise<FreebuffUser | null>

export function createApp(authenticate: Authenticate = currentUser) {
  const app = new Hono<AppContext>()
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

  app.get('/api/session', async (c) =>
    c.json({
      user: await authenticate(c.req.raw, c.env),
      mode: isLocalPreview(c.req.raw, c.env)
        ? 'local'
        : c.env.FREEBUFF_CLIENT_ID && c.env.APP_ORIGIN
          ? 'freebuff'
          : 'setup',
      database: Boolean(c.env.DB),
    }),
  )

  // Public search proxy (no auth required, but origin-checked on mutations only)
  app.get('/api/search', async (c) => {
    const q = c.req.query('q')?.trim()
    if (!q) return c.json({ results: [] })
    const url = `https://www.ultimate-guitar.com/search.php?search_type=title&value=${encodeURIComponent(q)}`
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          Accept: 'text/html',
        },
      })
      const html = await res.text()
      const results: { title: string; url: string; snippet: string }[] = []
      const seen = new Set<string>()
      const re = /&quot;song_name&quot;:&quot;([^&]+)&quot;[\s\S]*?&quot;artist_name&quot;:&quot;([^&]+)&quot;[\s\S]*?&quot;tab_url&quot;:&quot;(https:\/\/tabs\.ultimate-guitar\.com\/tab\/[^&]+)&quot;/g
      for (const m of html.matchAll(re)) {
        const song = m[1].trim()
        const artist = m[2].trim()
        const tabUrl = m[3].trim()
        if (seen.has(tabUrl)) continue
        seen.add(tabUrl)
        // prefer chord tabs
        if (!/chords/i.test(tabUrl)) continue
        results.push({ title: `${song} - ${artist}`, url: tabUrl, snippet: '' })
        if (results.length >= 20) break
      }
      return c.json({ results })
    } catch (e) {
      return c.json({ results: [], error: String(e) })
    }
  })

  app.get('/api/fetch-page', async (c) => {
    const url = c.req.query('url')
    if (!url || !/^https?:\/\//.test(url)) return c.json({ error: 'bad url' }, 400)
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (compatible; GuitarPro/1.0)',
          Accept: 'text/html,text/plain',
        },
      })
      const html = await res.text()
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
      return c.json({ title, text: text.trim().slice(0, 200000) })
    } catch (e) {
      return c.json({ error: String(e) }, 500)
    }
  })

  // Authenticated song routes
  app.use('/api/songs/*', async (c, next) => {
    const user = await authenticate(c.req.raw, c.env)
    if (!user) return c.json({ error: 'Sign in required.' }, 401)
    if (!['GET', 'HEAD'].includes(c.req.method)) {
      const origin = appOrigin(c.req.raw, c.env)
      if (!origin || !isSameOriginRequest(c.req.raw, origin))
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
    const allowed = new Set(['title','artist','key','capo','bpm','timeSignature','body','source','sourceUrl','audioUrl','youtubeId'])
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
      createdAt: now,
      updatedAt: now,
    }
    await c
      .get('db')
      .prepare(
        `INSERT INTO songs (id, owner_sub, title, artist, key, capo, bpm, time_signature, body, source, source_url, audio_url, youtube_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
        song.source ?? null,
        song.sourceUrl ?? null,
        song.audioUrl ?? null,
        song.youtubeId ?? null,
        now,
        now,
      )
      .run()
    return c.json({ song }, 201)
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
    const now = Date.now()
    const row = await c
      .get('db')
      .prepare(
        `UPDATE songs SET title=?, artist=?, key=?, capo=?, bpm=?, time_signature=?, body=?, source=?, source_url=?, audio_url=?, youtube_id=?, updated_at=? WHERE id=? AND owner_sub=? RETURNING *`,
      )
      .bind(
        title,
        body.artist !== undefined ? (body.artist ? String(body.artist).trim().slice(0, 200) : null) : existing.artist,
        body.key !== undefined ? (body.key ? String(body.key).trim().slice(0, 20) : null) : existing.key,
        body.capo !== undefined ? (typeof body.capo === 'number' ? body.capo : null) : existing.capo,
        body.bpm !== undefined ? (typeof body.bpm === 'number' ? body.bpm : null) : existing.bpm,
        body.timeSignature !== undefined ? (body.timeSignature ? String(body.timeSignature).trim().slice(0, 20) : null) : existing.time_signature,
        songBody,
        body.source !== undefined ? (body.source ? String(body.source).trim().slice(0, 100) : null) : existing.source,
        body.sourceUrl !== undefined ? (body.sourceUrl ? String(body.sourceUrl).trim().slice(0, 500) : null) : existing.source_url,
        body.audioUrl !== undefined ? (body.audioUrl ? String(body.audioUrl).trim().slice(0, 500) : null) : existing.audio_url,
        body.youtubeId !== undefined ? (body.youtubeId ? String(body.youtubeId).trim().slice(0, 50) : null) : existing.youtube_id,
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

  app.notFound((c) =>
    c.req.path === '/api' || c.req.path.startsWith('/api/')
      ? c.json({ error: 'Endpoint not found.' }, 404)
      : c.env.ASSETS.fetch(c.req.raw),
  )
  app.onError((_error, c) =>
    c.json({ error: 'Something went wrong. Please try again.' }, 500),
  )
  return app
}