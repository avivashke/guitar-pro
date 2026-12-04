// The dev server's React refresh preamble is an inline script, so the production CSP
// left `bun run dev` with a blank page. Loopback gets the relaxed policy; the
// deployed host must never see it.

import { expect, test } from 'bun:test'
import worker from '../src/worker/index'

const env = {
  ASSETS: { fetch: async () => new Response('public page') },
  APP_ORIGIN: 'https://app.example.test',
} as never
const ctx = { waitUntil() {}, passThroughOnException() {} } as never

test('loopback dev gets a script-src that allows the Vite preamble', async () => {
  const response = await worker.fetch(new Request('http://127.0.0.1:5177/'), env, ctx)
  const csp = response.headers.get('Content-Security-Policy') ?? ''
  expect(csp).toContain("script-src 'self' 'unsafe-inline'")
  expect(csp).not.toContain('upgrade-insecure-requests')
})

test('a public host keeps the strict policy', async () => {
  for (const url of ['https://guitar-pro.avivashke95.workers.dev/', 'https://app.example.test/']) {
    const response = await worker.fetch(new Request(url), env, ctx)
    const csp = response.headers.get('Content-Security-Policy') ?? ''
    expect(csp).toContain("script-src 'self' 'wasm-unsafe-eval' blob:")
    expect(csp).not.toContain("'unsafe-inline'; worker-src")
    expect(csp).toContain('upgrade-insecure-requests')
    expect(csp).toContain("frame-src https://www.youtube-nocookie.com")
  }
})
