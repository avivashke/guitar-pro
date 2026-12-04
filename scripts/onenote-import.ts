#!/usr/bin/env bun
// Import a OneNote export that is already on disk — no Microsoft sign-in, no token.
//
//   bun scripts/onenote-import.ts ~/Desktop/MyNotebook            # import a folder
//   bun scripts/onenote-import.ts song.html --dry-run             # preview only
//   bun scripts/onenote-import.ts export/ --url https://guitar-pro.avivashke95.workers.dev --cookie "gp_guest=..."
//
// HTML (a page or a whole section) and PDF are read page by page; a .one file is
// binary OneNote and is refused with instructions instead of failing quietly.

import { readdir, readFile, stat } from 'node:fs/promises'
import { extname, join, resolve } from 'node:path'
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs'

import { pdfItemsToText } from '../src/client/import'
import {
  songsFromOneNoteHtml,
  songsFromPdfPages,
  type ImportableSong,
} from '../src/client/onenote-import'
import { isOneNotePackage, oneNotePackageMessage } from '../src/shared/onenote-export'

const EXTS = new Set(['.html', '.htm', '.pdf', '.one'])
const MAX_PDF_PAGES = 60

type Options = {
  paths: string[]
  dryRun: boolean
  url: string
  cookie: string | null
  notebook: string | null
}

function parseArgs(argv: string[]): Options {
  const options: Options = {
    paths: [],
    dryRun: false,
    url: process.env.GUITAR_PRO_URL ?? 'http://127.0.0.1:8787',
    cookie: process.env.GUITAR_PRO_COOKIE ?? null,
    notebook: null,
  }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--dry-run' || arg === '-n') options.dryRun = true
    else if (arg === '--url') options.url = argv[++i] ?? options.url
    else if (arg === '--cookie') options.cookie = argv[++i] ?? options.cookie
    else if (arg === '--notebook') options.notebook = argv[++i] ?? options.notebook
    else if (arg.startsWith('--')) throw new Error(`Unknown flag: ${arg}`)
    else options.paths.push(arg)
  }
  return options
}

/** Every export file under a path, so a whole notebook folder works. */
async function collectFiles(target: string, out: string[] = [], depth = 0): Promise<string[]> {
  const info = await stat(target).catch(() => null)
  if (!info) throw new Error(`Not found: ${target}`)
  if (info.isFile()) {
    if (EXTS.has(extname(target).toLowerCase())) out.push(target)
    return out
  }
  if (!info.isDirectory() || depth > 8) return out
  const entries = await readdir(target, { withFileTypes: true })
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue
    await collectFiles(join(target, entry.name), out, depth + 1)
  }
  return out
}

async function readPdfPages(path: string): Promise<string[]> {
  const data = new Uint8Array(await readFile(path))
  const pdf = await pdfjsLib.getDocument({ data, useSystemFonts: false, isEvalSupported: false })
    .promise
  const total = Math.min(pdf.numPages, MAX_PDF_PAGES)
  const pages: string[] = []
  for (let index = 1; index <= total; index++) {
    const page = await pdf.getPage(index)
    const content = await page.getTextContent()
    pages.push(pdfItemsToText(content.items as any))
  }
  return pages
}

/**
 * A sub-folder under the path we were given is the notebook, as OneNote writes
 * `<Notebook>/<Section>.html`. Otherwise the export's own title names the notebook,
 * so leave it empty and let the parser read it.
 */
function notebookFor(file: string, root: string | null, fallback: string | null): string | null {
  if (fallback) return fallback
  if (!root) return (file.split(/[\\/]/).pop() ?? '').replace(/\.[^.]+$/, '') || null
  const relative = resolve(file).slice(resolve(root).length + 1)
  const parts = relative.split(/[\\/]/).filter(Boolean)
  return parts.length > 1 ? parts[0] : null
}

async function main() {
  const options = parseArgs(process.argv.slice(2))
  if (options.paths.length === 0) {
    console.error(
      'Usage: bun scripts/onenote-import.ts <file-or-folder ...> [--dry-run] [--url URL] [--cookie "gp_guest=..."] [--notebook NAME]',
    )
    process.exitCode = 1
    return
  }

  const files: string[] = []
  const roots: string[] = []
  for (const path of options.paths) {
    const info = await stat(path).catch(() => null)
    if (info?.isDirectory()) roots.push(resolve(path))
    await collectFiles(path, files)
  }

  const songs: ImportableSong[] = []
  const problems: string[] = []

  for (const file of files) {
    const extension = extname(file).toLowerCase()
    const root = roots
      .filter((candidate) => resolve(file).startsWith(`${candidate}/`))
      .sort((a, b) => b.length - a.length)[0]
    const notebook = notebookFor(file, root ?? null, options.notebook)

    if (extension === '.one') {
      const bytes = new Uint8Array(await readFile(file))
      problems.push(
        isOneNotePackage(bytes)
          ? oneNotePackageMessage(file)
          : `${file}: סיומת .one אבל התוכן אינו קובץ OneNote תקין — ייצאו ל-HTML או PDF ונסו שוב.`,
      )
      continue
    }

    try {
      if (extension === '.pdf') {
        songs.push(...songsFromPdfPages(await readPdfPages(file), file.split(/[\\/]/).pop() ?? file))
      } else {
        const html = await readFile(file, 'utf8')
        songs.push(...songsFromOneNoteHtml(html, { filePath: file, notebook: notebook ?? undefined }))
      }
    } catch (error) {
      problems.push(`${file}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  // A page exported twice under two names must not become two songs.
  const unique = new Map<string, ImportableSong>()
  for (const song of songs) unique.set(song.sourceKey, song)
  const pages = [...unique.values()]

  for (const problem of problems) console.error(`⚠️  ${problem}`)

  if (pages.length === 0) {
    console.error(
      files.length === 0
        ? 'לא נמצאו קבצי HTML/PDF/.one בנתיב שצוין.'
        : 'לא זוהה עמוד שיר עם אקורדים בקבצים האלה.',
    )
    if (problems.length) process.exitCode = 1
    return
  }

  console.log(`נמצאו ${pages.length} עמודי שיר ב-${files.length} קבצים:`)
  for (const page of pages) {
    const preview = page.body
      .split('\n')
      .filter((line) => line.trim())
      .slice(0, 3)
      .join(' / ')
    console.log(`  • ${page.title}  [${page.notebook ?? '—'}]  ${page.chords} אקורדים`)
    console.log(`      ${preview}`)
  }

  if (options.dryRun) {
    console.log('\n--dry-run: לא נשלח דבר לשרת.')
    return
  }

  const response = await fetch(`${options.url.replace(/\/$/, '')}/api/onenote/export`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      // The app refuses cross-origin writes, and a script has no browser origin.
      origin: options.url.replace(/\/$/, ''),
      referer: `${options.url.replace(/\/$/, '')}/`,
      ...(options.cookie ? { cookie: options.cookie } : {}),
    },
    body: JSON.stringify({
      pages: pages.map((page) => ({
        title: page.title,
        notebook: page.notebook,
        body: page.body,
        sourceKey: page.sourceKey,
      })),
    }),
  })

  const payload = (await response.json().catch(() => null)) as Record<string, unknown> | null
  if (response.status === 401) {
    console.error(
      '\nהשרת דורש התחברות. פתחו את האפליקציה בדפדפן, העתיקו את העוגייה gp_guest ' +
        '(DevTools > Application > Cookies) והריצו שוב עם --cookie "gp_guest=..." ' +
        'או הגדירו GUITAR_PRO_COOKIE.',
    )
    process.exitCode = 1
    return
  }
  if (!response.ok) {
    console.error(`הייבוא נכשל (${response.status}): ${JSON.stringify(payload)}`)
    process.exitCode = 1
    return
  }
  console.log(
    `\n✅ נוספו ${payload?.imported ?? 0} שירים, עודכנו ${payload?.updated ?? 0}, דולגו ${payload?.skipped ?? 0}.`,
  )
}

await main()
