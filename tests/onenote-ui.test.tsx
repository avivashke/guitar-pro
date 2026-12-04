// The OneNote import buttons, driven the way a user drives them: real File objects
// dropped on the real <input>, the real change event, the real parser, and the real
// POST /api/onenote/export (fetch is stubbed so the test can inspect the request).
//
// The panel is mounted in happy-dom; only the network is faked.

import { afterAll, beforeEach, describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { GlobalRegistrator } from '@happy-dom/global-registrator'

GlobalRegistrator.register({ url: 'http://localhost:5173/' })
;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const React = await import('react')
const { createRoot } = await import('react-dom/client')
const { OneNoteImportPanel } = await import('../src/client/OneNoteImport')

const act = React.act as (callback: () => Promise<void> | void) => Promise<void>

afterAll(() => GlobalRegistrator.unregister())

const fixtureDir = join(import.meta.dir, 'fixtures/onenote')
const songsHtml = readFileSync(join(fixtureDir, 'songs.html'), 'utf8')
const pdfBytes = readFileSync(join(fixtureDir, 'song-page.pdf'))
const oneBytes = readFileSync(join(fixtureDir, 'notebook.one'))

type ExportPost = {
  folderId?: string
  pages: { title: string; notebook: string | null; body: string; sourceKey: string }[]
}

let posts: ExportPost[] = []
let requested: string[] = []
let exportReply: { imported: number; updated: number; skipped: number } = {
  imported: 0,
  updated: 0,
  skipped: 0,
}
const realFetch = globalThis.fetch
const previousFetch = realFetch

beforeEach(() => {
  posts = []
  requested = []
  exportReply = { imported: 0, updated: 0, skipped: 0 }
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    const target = String(url)
    requested.push(target)
    if (target.includes('/api/onenote/export')) {
      posts.push(JSON.parse(String(init?.body ?? '{}')) as ExportPost)
      return new Response(JSON.stringify({ ok: true, total: 0, ...exportReply }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    }
    if (target.includes('/api/songs')) {
      return new Response(JSON.stringify({ songs: [] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    }
    return new Response(JSON.stringify({ error: 'unexpected ' + target }), { status: 500 })
  }) as typeof fetch
})

afterAll(() => {
  globalThis.fetch = previousFetch
})

async function mount(props: { folderId?: string | null; onImported?: (songs: unknown[]) => void }) {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  await act(async () => {
    root.render(React.createElement(OneNoteImportPanel, props as never))
  })
  return { container, root }
}

function fileInput(container: HTMLElement, label: string): HTMLInputElement {
  const input = container.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)
  if (!input) throw new Error(`no input labelled ${label}`)
  return input
}

/** Hand the input the files a picker would hand it, then let the change handler run. */
async function choose(container: HTMLElement, label: string, files: File[]) {
  const input = fileInput(container, label)
  Object.defineProperty(input, 'files', { value: files, configurable: true })
  await act(async () => {
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

async function statusText(container: HTMLElement): Promise<string> {
  for (let attempt = 0; attempt < 200; attempt++) {
    const text = container.querySelector('[role="status"]')?.textContent ?? ''
    if (text) return text
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20))
    })
  }
  return ''
}

/** Wait until the panel says something specific, so a test never reads a stale note. */
async function waitForStatus(container: HTMLElement, includes: string): Promise<string> {
  let last = ''
  for (let attempt = 0; attempt < 300; attempt++) {
    last = container.querySelector('[role="status"]')?.textContent ?? ''
    if (last.includes(includes)) return last
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20))
    })
  }
  return last
}

function htmlFile(name = 'songs.html', relative?: string): File {
  const file = new File([songsHtml], name, { type: 'text/html' })
  if (relative) Object.defineProperty(file, 'webkitRelativePath', { value: relative })
  return file
}

describe('OneNote import through the library UI', () => {
  test('the two buttons are there and the export hint is shown', async () => {
    const { container, root } = await mount({})
    const labels = [...container.querySelectorAll('button')].map((b) => b.textContent?.trim())
    expect(labels).toContain('📄 Import OneNote export files')
    expect(labels).toContain('📂 Import a OneNote export folder')
    expect(container.textContent).toContain('File > Export')
    expect(fileInput(container, 'OneNote export files').getAttribute('accept')).toContain('.one')
    await act(async () => root.unmount())
  })

  test('a single HTML export becomes two songs with chords above the words', async () => {
    exportReply = { imported: 2, updated: 0, skipped: 0 }
    let imported: unknown[] = []
    const { container, root } = await mount({
      onImported: (songs) => {
        imported = songs
      },
    })

    await choose(container, 'OneNote export files', [htmlFile()])
    const status = await statusText(container)

    expect(requested.filter((url) => url.includes('/api/onenote/export'))).toHaveLength(1)
    expect(posts).toHaveLength(1)
    const posted = posts[0]
    expect(posted.pages.map((page) => page.title)).toEqual(['Wonderwall', 'בלוז כנעני'])
    expect(posted.pages.every((page) => page.notebook === 'גיטרה שלי')).toBe(true)

    const wonderwall = posted.pages[0]
    expect(wonderwall.body).toContain('[Em7]Today is [G]gonna be the')
    expect(wonderwall.body).toContain('[C/G]')
    expect(wonderwall.body).toContain('[N.C.]')
    expect(wonderwall.body).not.toContain('<p')
    expect(posted.pages[1].body).toContain('[Am]אני')
    expect(wonderwall.sourceKey).toBe('גיטרה שלי::wonderwall')

    expect(status).toContain('נוספו 2 שירים')
    expect(imported).toHaveLength(0) // the stub returns an empty library
    await act(async () => root.unmount())
  })

  test('a folder of exports imports every page once, inside the open folder', async () => {
    exportReply = { imported: 2, updated: 0, skipped: 0 }
    const { container, root } = await mount({ folderId: 'folder-1' })

    await choose(container, 'OneNote export folder', [
      htmlFile('songs.html', 'גיטרה שלי/songs.html'),
      htmlFile('.hidden.html', 'גיטרה שלי/.hidden.html'),
      new File([oneBytes], 'notebook.one'),
    ])
    const status = await statusText(container)

    expect(posts).toHaveLength(1)
    expect(posts[0].folderId).toBe('folder-1')
    // The hidden file is skipped, the .one file cannot be read, the section HTML
    // still yields its two song pages.
    expect(posts[0].pages.map((page) => page.title)).toEqual(['Wonderwall', 'בלוז כנעני'])
    expect(status).toContain('נוספו 2 שירים')
    expect(status).toContain('File > Export')
    expect(status).toContain('notebook.one')
    await act(async () => root.unmount())
  })

  test('a PDF export is read and its chords land in the page text', async () => {
    exportReply = { imported: 1, updated: 0, skipped: 0 }
    const { container, root } = await mount({})

    await choose(container, 'OneNote export files', [
      new File([pdfBytes], 'song-page.pdf', { type: 'application/pdf' }),
    ])
    const status = await waitForStatus(container, 'נוספו')

    expect(status).toContain('נוספו 1 שירים')
    expect(posts).toHaveLength(1)
    expect(posts[0].pages).toHaveLength(1)
    expect(posts[0].pages[0].title).toBe('Wonderwall')
    expect(posts[0].pages[0].body).toContain('[Em7]Today is [G]gonna be the [Dsus4]day')
    await act(async () => root.unmount())
  })

  test('a .one file posts nothing and explains how to export instead', async () => {
    const { container, root } = await mount({})

    await choose(container, 'OneNote export files', [
      new File([oneBytes], 'notebook.one', { type: 'application/octet-stream' }),
    ])
    const status = await statusText(container)

    expect(requested.some((url) => url.includes('/api/onenote/export'))).toBe(false)
    expect(status).toContain('.one')
    expect(status).toContain('File > Export')
    expect(status).toContain('HTML')
    await act(async () => root.unmount())
  })

  test('importing the same page again updates it instead of adding a copy', async () => {
    exportReply = { imported: 2, updated: 0, skipped: 0 }
    const { container, root } = await mount({})

    await choose(container, 'OneNote export files', [htmlFile()])
    expect(await waitForStatus(container, 'נוספו 2')).toContain('נוספו 2')

    exportReply = { imported: 0, updated: 2, skipped: 0 }
    await choose(container, 'OneNote export files', [htmlFile()])
    const second = await waitForStatus(container, 'עודכנו 2')

    expect(posts).toHaveLength(2)
    // The very same page identity both times, which is what stops a duplicate.
    expect(posts[1].pages.map((page) => page.sourceKey)).toEqual(
      posts[0].pages.map((page) => page.sourceKey),
    )
    expect(posts[1].pages.map((page) => page.body)).toEqual(
      posts[0].pages.map((page) => page.body),
    )
    expect(second).toContain('נוספו 0 שירים')
    expect(second).toContain('עודכנו 2')
    await act(async () => root.unmount())
  })

  test('a failing request surfaces the reason in Hebrew, not only in the console', async () => {
    globalThis.fetch = (async (url: string | URL) => {
      if (String(url).includes('/api/onenote/export'))
        return new Response(JSON.stringify({ error: 'Too many pages in one request (max 50).' }), {
          status: 400,
          headers: { 'content-type': 'application/json' },
        })
      return new Response(JSON.stringify({ songs: [] }), { status: 200 })
    }) as typeof fetch
    const { container, root } = await mount({})

    await choose(container, 'OneNote export files', [htmlFile()])
    const status = await statusText(container)
    expect(status).toContain('הייבוא נכשל')
    expect(status).toContain('Too many pages')
    await act(async () => root.unmount())
  })
})
