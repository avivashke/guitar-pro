import { createApp } from './app'
import { getAuth, type Env } from './auth'

const app = createApp()

const CSP_POLICY =
  "default-src 'self'; script-src 'self' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://i.ytimg.com; media-src 'self' blob: https:; frame-src https://www.youtube-nocookie.com; connect-src 'self' https://api.lyrics.ovh https://cdn.jsdelivr.net https://tessdata.projectnaptha.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests"

// The dev server injects its React refresh preamble as an inline script and serves
// over plain http, so the production policy would leave `bun run dev` with a blank
// page ("can't detect preamble"). Relaxed only for loopback hosts; never served.
const CSP_DEV_POLICY = CSP_POLICY.replace(
  "script-src 'self'",
  "script-src 'self' 'unsafe-inline'",
).replace('; upgrade-insecure-requests', '')

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1', '0.0.0.0'])

function isLoopbackRequest(request: Request): boolean {
  try {
    return LOOPBACK_HOSTS.has(new URL(request.url).hostname)
  } catch {
    return false
  }
}

function applySecurityHeaders(response: Response, request?: Request): Response {
  const headers = new Headers(response.headers)
  headers.set('X-Content-Type-Options', 'nosniff')
  headers.set('X-Frame-Options', 'DENY')
  // Only the origin is shared cross-site (no paths); YouTube rejects embeds that
  // arrive with no referrer at all (player error 153).
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  headers.set(
    'Strict-Transport-Security',
    'max-age=31536000; includeSubDomains; preload',
  )
  headers.set(
    'Permissions-Policy',
    'camera=(), geolocation=(), payment=(), usb=(), microphone=(self)',
  )
  headers.set('Cross-Origin-Opener-Policy', 'same-origin')
  headers.set('Cross-Origin-Resource-Policy', 'same-origin')
  if (!headers.has('Content-Security-Policy')) {
    headers.set(
      'Content-Security-Policy',
      request && isLoopbackRequest(request) ? CSP_DEV_POLICY : CSP_POLICY,
    )
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}

export default {
  async fetch(
    request: Request,
    env: Env,
    ctx: ExecutionContext,
  ): Promise<Response> {
    try {
      const handler = (req: Request) =>
        Promise.resolve(app.fetch(req, env, ctx))
      const auth = getAuth(env)
      // SDK auth routes and refreshed cookies run before static assets.
      const res = await (auth ? auth.wrap(handler)(request) : handler(request))
      return applySecurityHeaders(res, request)
    } catch {
      return applySecurityHeaders(
        Response.json(
          { error: 'Sign-in setup is unavailable. Please try again later.' },
          {
            status: 503,
            headers: { 'Cache-Control': 'private, no-store' },
          },
        ),
        request,
      )
    }
  },
}
