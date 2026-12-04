// Reading a OneNote export that lives on disk.
//
// OneNote can write a page, a section or a whole notebook to HTML (File > Export),
// and that HTML keeps the shape of the page: every note line is a block element,
// <br> is a manual break, and a chord line carries leading spaces so it sits above
// the right syllable. Graph is not involved, so a personal Microsoft account works
// even when its app registration refuses to sign in.
//
// The parser here is deliberately DOM-free: the Worker and the CLI must be able to
// run it, and the browser already has the same behaviour through normalizeChordSheet.

import { cleanOneNoteTitle } from './onenote'

export type OneNoteExportPage = {
  title: string
  notebook: string | null
  section: string | null
  /** One line per note line; chords are still on their own lines. */
  text: string
  /** Stable identity for "this page was already imported". */
  sourceKey: string
}

const BLOCK_TAGS =
  'p|div|li|tr|td|th|h1|h2|h3|h4|h5|h6|section|article|blockquote|pre|ul|ol|table|tbody|thead|figure|figcaption|hr|br'

const NAMED_ENTITIES: Record<string, string> = {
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

export function decodeOneNoteEntities(input: string): string {
  return input
    .replace(/&#(\d+);/g, (_m, dec: string) => {
      const code = Number(dec)
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ''
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex: string) => {
      const code = parseInt(hex, 16)
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ''
    })
    .replace(/&([a-z]+);/gi, (match, name: string) => NAMED_ENTITIES[name.toLowerCase()] ?? match)
}

// A blank note paragraph and the newline that only formats the HTML source look the
// same once tags are gone — and the difference is everything here: a formatting
// newline must not push a chord row away from the lyric line below it.
const BLANK_PARAGRAPH = '\u0000blank-paragraph\u0000'

function stripDocumentNoise(html: string): string {
  return html
    .replace(/<p\b[^>]*>(?:(?:\s|&nbsp;|&#160;|&#xa0;)|<br\s*\/?>)*<\/p>/gi, `<p>${BLANK_PARAGRAPH}</p>`)
    .replace(/>\s*\n\s*</g, '><')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, '')
    .replace(/<head\b[^>]*>[\s\S]*?<\/head>/gi, '')
}

/** Every block element ends a line, so a OneNote page comes back line by line. */
export function oneNoteHtmlToLines(html: string): string[] {
  const text = decodeOneNoteEntities(
    stripDocumentNoise(html)
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(new RegExp(`<\\/?(?:${BLOCK_TAGS})\\b[^>]*>`, 'gi'), '\n')
      .replace(/<img\b[^>]*alt="([^"]*)"[^>]*>/gi, '$1')
      .replace(/<[^>]+>/g, ''),
  )
  return text
    .replace(/\r\n?/g, '\n')
    // Adjacent block tags each end a line; that boundary is one break, not a blank line.
    .replace(/\n[ \t]*\n+/g, '\n')
    .split('\n')
    .map((line) => line.replace(/\u00a0/g, ' ').replace(/[ \t]+$/, ''))
    .map((line) => (line.trim() === BLANK_PARAGRAPH ? '' : line))
}

function documentTitle(html: string): string | null {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  if (!match) return null
  const title = decodeOneNoteEntities(match[1].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim()
  return title || null
}

function textOfTags(fragment: string): string {
  return decodeOneNoteEntities(fragment.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim()
}

/**
 * A section export keeps several pages in one file, one heading per page. A single
 * page export has nothing to split, so the whole document is the page.
 */
function headingPages(html: string): { title: string; body: string }[] {
  const level = /<h1\b/i.test(html) ? 'h1' : /<h2\b/i.test(html) ? 'h2' : null
  if (!level) return [{ title: '', body: html }]
  const pattern = new RegExp(`<${level}\\b[^>]*>([\\s\\S]*?)<\\/${level}>`, 'gi')
  const matches = [...html.matchAll(pattern)]
  if (matches.length < 2) return [{ title: '', body: html }]
  return matches.map((match, index) => {
    const start = (match.index ?? 0) + match[0].length
    const end = index + 1 < matches.length ? (matches[index + 1].index ?? html.length) : html.length
    return { title: textOfTags(match[1]), body: html.slice(start, end) }
  })
}

function baseName(path: string | undefined): string {
  if (!path) return ''
  const file = path.split(/[\\/]/).pop() ?? ''
  return file.replace(/\.[^.]+$/, '')
}

/** "Wonderwall - My Notebook - OneNote" → the notebook name. */
function notebookFromTitle(title: string | null): string | null {
  if (!title || !/onenote/i.test(title)) return null
  const parts = title.split(/\s+[-–—]\s+/)
  const middle = parts.length > 2 ? parts[parts.length - 2] : ''
  return middle?.trim() || null
}

export function oneNoteSourceKey(notebook: string | null, title: string): string {
  const clean = (value: string) =>
    value
      .toLowerCase()
      .replace(/[\s\u00a0]+/g, ' ')
      .replace(/[^\p{L}\p{N} ./-]/gu, '')
      .trim()
  return `${clean(notebook ?? '')}::${clean(title)}`
}

/**
 * Pages from one HTML export. Each page keeps its lines so the chord sheet
 * normaliser can put the chords above the words they belong to.
 */
export function oneNoteExportPages(
  html: string,
  options: { filePath?: string; notebook?: string } = {},
): OneNoteExportPage[] {
  const title = documentTitle(html)
  const notebook =
    options.notebook?.trim() || notebookFromTitle(title) || baseName(options.filePath) || null
  const pages: OneNoteExportPage[] = []

  for (const part of headingPages(html)) {
    const lines = oneNoteHtmlToLines(part.body)
    // The page heading is stored as the song title, so drop the copy in the body.
    while (lines.length && !lines[0].trim()) lines.shift()
    const pageTitle = cleanOneNoteTitle(
      part.title || title || baseName(options.filePath) || 'OneNote page',
    )
    if (lines.length && lines[0].trim() === pageTitle) lines.shift()

    const kept: string[] = []
    for (const line of lines) {
      const trimmed = line.replace(/\s+$/, '')
      if (!trimmed.trim()) {
        if (kept.length && kept[kept.length - 1] !== '') kept.push('')
        continue
      }
      kept.push(trimmed)
    }
    while (kept.length && kept[kept.length - 1] === '') kept.pop()
    const text = kept.join('\n')
    if (!/[\p{L}\p{N}]/u.test(text)) continue

    pages.push({
      title: pageTitle,
      notebook,
      section: part.title && part.title !== pageTitle ? part.title : null,
      text,
      sourceKey: oneNoteSourceKey(notebook, pageTitle),
    })
  }

  return pages
}

/** True when the document looks like it came out of OneNote's HTML export. */
export function isOneNoteExportHtml(html: string): boolean {
  return /ProgId"?\s+content="?OneNote|OneNote\.File|<meta[^>]+name="?generator"?[^>]+OneNote/i.test(
    html.slice(0, 4000),
  )
}

// MS-ONESTORE: the .one file starts with the format GUID {7B5C52E4-D88C-4DA7-AEB2-93526FDF3993}.
const ONESTORE_MAGIC = [0xe4, 0x52, 0x5c, 0x7b, 0x8c, 0xd8, 0xa7, 0x4d]

export function isOneNotePackage(bytes: Uint8Array): boolean {
  if (bytes.length < ONESTORE_MAGIC.length) return false
  return ONESTORE_MAGIC.every((byte, index) => bytes[index] === byte)
}

/** Shown instead of a silent failure when someone hands us a .one file. */
export function oneNotePackageMessage(name = 'notebook.one'): string {
  return (
    `קובץ "${name}" הוא קובץ OneNote בינארי (.one) ואי אפשר לקרוא אותו בלי OneNote עצמו. ` +
    'ב-OneNote בחרו File > Export, בחרו "Notebook" או "Section" או "Page", ובפורמט בחרו HTML ' +
    '(או PDF), ואז ייבאו כאן את הקובץ או התיקייה שנוצרו.'
  )
}
