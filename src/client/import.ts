// Turning whatever the user uploaded into a chord sheet the app can render:
// PDF text items become aligned lines again, "chord above lyric" pages become
// inline ChordPro, and page noise is dropped. Every chord that ends up inside
// brackets is clickable in the chord sheet.

export type PdfTextItem = {
  str?: string
  width?: number
  transform?: number[]
  hasEOL?: boolean
}

// Extensions are limited to real chord numbers, so a section label like "A1" or
// "A2" is not mistaken for a chord.
const CHORD_TOKEN =
  /^[A-G](?:#|b)?(?:(?:maj|min|m|M|dim|aug|add|°|ø)|sus(?:2|4)?)?(?:5|6|7|9|11|13)?(?:sus(?:2|4))?(?:\d*(?:#|b)\d+)?(?:\/[A-G](?:#|b)?)?$/

/** A line made only of chord symbols (and optional bar lines). */
export function isChordLine(line: string): boolean {
  const trimmed = line.trim()
  if (!trimmed || trimmed.includes('[')) return false
  const tokens = trimmed
    .split(/\s+/)
    .map((t) => t.replace(/^[|:]+|[|:]+$/g, ''))
    .filter((t) => t.length > 0 && t !== '|')
  if (tokens.length === 0) return false
  return tokens.every((t) => CHORD_TOKEN.test(t) || t === '%')
}

const SECTION =
  /^(intro|verse|chorus|pre[- ]?chorus|bridge|outro|solo|interlude|instrumental|tag|hook|refrain|coda|riff|breakdown)\b[\s\S]{0,28}$/i

export function isSectionLabel(line: string): boolean {
  const trimmed = line.trim()
  if (!trimmed || trimmed.length > 34 || trimmed.includes('[')) return false
  return SECTION.test(trimmed) || /^[A-D]\d?(\s*\([^)]{0,24}\))?$/.test(trimmed)
}

function decodeEntities(input: string): string {
  const named: Record<string, string> = {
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
  return input
    .replace(/&#(\d+);/g, (_m, dec: string) => String.fromCodePoint(Number(dec)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex: string) =>
      String.fromCodePoint(parseInt(hex, 16)),
    )
    .replace(/&([a-z]+);/gi, (m, name: string) => named[name.toLowerCase()] ?? m)
}

/** Drop page numbers, "Page 3 of 12" and running footers made only of digits. */
function isPageNoise(line: string): boolean {
  const trimmed = line.trim()
  if (!trimmed) return false
  return (
    /^\d{1,3}$/.test(trimmed) ||
    /^[-–—]?\s*\d{1,3}\s*[-–—]?$/.test(trimmed) ||
    /^page\s+\d+(\s*(of|\/)\s*\d+)?$/i.test(trimmed) ||
    /^\d+\s*\/\s*\d+$/.test(trimmed)
  )
}

/**
 * A chord printed at a column that lands inside a word is moved back to the
 * start of that word, so the chord always sits above a syllable and never
 * splits the lyric text.
 */
export function snapToWordStart(line: string, col: number): number {
  if (col <= 0) return 0
  if (line[col] === ' ' || line[col] === undefined) return col
  let index = col
  while (index > 0 && line[index - 1] !== ' ') index--
  return index
}

function alignChords(chordLine: string, lyricLine: string): string {
  const chords: { text: string; col: number }[] = []
  for (const match of chordLine.matchAll(/\S+/g)) {
    const text = match[0].replace(/^[|:]+|[|:]+$/g, '')
    if (!text) continue
    chords.push({ text, col: snapToWordStart(lyricLine, match.index ?? 0) })
  }
  if (chords.length === 0) return lyricLine
  if (!lyricLine.trim()) {
    return chords.map((c) => `[${c.text}]`).join(' ')
  }
  let out = ''
  let cursor = 0
  for (const chord of chords) {
    const col = Math.min(chord.col, lyricLine.length)
    if (col > cursor) {
      out += lyricLine.slice(cursor, col)
      cursor = col
    }
    out += `[${chord.text}]`
  }
  out += lyricLine.slice(cursor)
  return out
}

/**
 * Normalise pasted or extracted text into a sheet the app can render:
 * ChordPro chords inline in the lyric line, sections kept as labels, page noise
 * removed, whitespace trimmed.
 */
export function normalizeChordSheet(raw: string): string {
  if (!raw) return ''
  let text = decodeEntities(raw)
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[\u200b\u200e\u200f\ufeff]/g, '')
    .replace(/\t/g, '    ')
    .replace(/\[ch\]([^\]]+)\[\/ch\]/gi, '[$1]')
    .replace(/\[\/?tab\]/gi, '')
    .replace(
      /\[((?:intro|verse|chorus|pre[- ]?chorus|bridge|outro|solo|interlude|instrumental|tag|hook|coda|riff)(?:\s*\d+)?)\]/gi,
      '$1',
    )

  // Page noise is dropped first, so a chord line still finds the lyric line that
  // belongs to it even when a page number sat between them.
  const lines = text
    .split('\n')
    .map((l) => l.replace(/\s+$/, ''))
    .filter((l) => !isPageNoise(l))
  const merged: string[] = []

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const next = lines[i + 1]
    if (
      isChordLine(line) &&
      next !== undefined &&
      next.trim().length > 0 &&
      !next.includes('[') &&
      !isChordLine(next) &&
      !isSectionLabel(next)
    ) {
      merged.push(alignChords(line, next))
      i++ // the lyric line is now part of the chord line
      continue
    }

    merged.push(line)
  }

  // Collapse runs of blank lines, trim the ends, and squeeze the double spaces
  // that PDF extraction leaves behind in lyrics (chord lines keep their columns).
  const cleaned: string[] = []
  for (const raw of merged) {
    const line = isChordLine(raw) ? raw : raw.replace(/ {2,}/g, ' ').trimEnd()
    if (!line.trim()) {
      if (cleaned.length === 0) continue
      if (cleaned[cleaned.length - 1] === '') continue
      cleaned.push('')
      continue
    }
    cleaned.push(line)
  }
  while (cleaned.length > 0 && cleaned[cleaned.length - 1] === '') cleaned.pop()

  return cleaned.join('\n')
}

export type ChordSegment = { chord?: string; text: string }

/**
 * Split an inline ChordPro line into the pieces the renderer anchors chords to:
 * every chord is followed by the lyric text it belongs to, so the chord is drawn
 * above the first character of that text instead of sitting in the text flow.
 */
export function chordSegments(line: string): ChordSegment[] {
  const parts = line.split(/(\[[^\]]+\])/g)
  const segments: ChordSegment[] = []
  let pending: string | undefined

  for (const part of parts) {
    const match = part.match(/^\[([^\]]+)\]$/)
    if (match) {
      pending = match[1].trim()
      continue
    }
    const text = part.replace(/ {2,}/g, ' ')
    if (!text && pending === undefined) continue
    segments.push({ chord: pending, text })
    pending = undefined
  }
  if (pending) segments.push({ chord: pending, text: '' })
  return segments
}

/** True when a line carries actual words (not just bar lines) next to its chords. */
export function hasLyricText(segments: ChordSegment[]): boolean {
  const text = segments.map((segment) => segment.text).join('')
  return /[\p{L}\p{N}]/u.test(text)
}

// ---------- Uploaded file formats ----------

export const FILE_ACCEPT =
  '.pdf,.docx,.txt,.md,.markdown,.text,.html,.htm,.chordpro,.cho,.crd,.pro'

const TEXT_EXTENSIONS = new Set([
  'txt',
  'md',
  'markdown',
  'text',
  'chordpro',
  'cho',
  'crd',
  'pro',
])

export function fileExtension(name: string): string {
  const index = name.lastIndexOf('.')
  return index === -1 ? '' : name.slice(index + 1).toLowerCase()
}

export function isSupportedFile(name: string): boolean {
  const ext = fileExtension(name)
  return ext === 'pdf' || ext === 'docx' || ext === 'html' || ext === 'htm' || TEXT_EXTENSIONS.has(ext)
}

/** Hebrew message shown in the upload view for a format the app cannot read. */
export function unsupportedFileMessage(name: string): string {
  const ext = fileExtension(name)
  if (ext === 'doc')
    return 'קובצי Word ‎.doc ישנים אינם נתמכים. שמרו את המסמך כ‑.docx והעלו שוב.'
  return (
    'סוג הקובץ "' +
    (ext || 'לא ידוע') +
    '" אינו נתמך. אפשר להעלות PDF, DOCX, TXT, MD, HTML או ChordPro.'
  )
}

/** Readable text from an HTML document, with block elements on their own lines. */
export function htmlToText(html: string): string {
  // A browser parser is only present in the client bundle; the Worker never calls this.
  const Parser = (globalThis as unknown as { DOMParser?: new () => any }).DOMParser
  if (!Parser) return html
  const doc: any = new Parser().parseFromString(html, 'text/html')
  doc.querySelectorAll('script, style, noscript, head').forEach((node: any) => node.remove())
  doc.querySelectorAll('br').forEach((node: any) => node.replaceWith('\n'))
  doc
    .querySelectorAll('p, div, li, tr, h1, h2, h3, h4, h5, h6, table, pre, section, article')
    .forEach((node: any) => node.append('\n'))
  return String(doc.body?.textContent ?? '').replace(/\n{3,}/g, '\n\n')
}

/**
 * Rebuild reading order from pdf.js text items: items on the same baseline are
 * one line, and the horizontal gap decides how many spaces go between them, so
 * chord columns stay roughly over the syllables they belong to.
 */
export function pdfItemsToText(items: PdfTextItem[]): string {
  type Cell = { x: number; str: string; width: number }
  const rows: { y: number; cells: Cell[] }[] = []

  for (const item of items) {
    const str = item.str ?? ''
    if (!str) continue
    const transform = item.transform ?? [1, 0, 0, 1, 0, 0]
    const x = transform[4] ?? 0
    const y = transform[5] ?? 0
    const width = item.width ?? str.length * 5
    const row = rows.find((r) => Math.abs(r.y - y) <= 2.5)
    if (row) row.cells.push({ x, str, width })
    else rows.push({ y, cells: [{ x, str, width }] })
  }

  rows.sort((a, b) => b.y - a.y)

  // A page-wide average character width handles proportional fonts far better
  // than each item's own width, so words are not padded with extra spaces.
  const totalChars = items.reduce(
    (sum, item) => sum + Math.max(1, (item.str ?? '').length),
    0,
  )
  const totalWidth = items.reduce(
    (sum, item) => sum + (item.width ?? 0),
    0,
  )
  const avgCharWidth = totalChars > 0 ? totalWidth / totalChars : 5

  return rows
    .map((row) => {
      row.cells.sort((a, b) => a.x - b.x)
      let out = ''
      let cursor = 0
      for (const cell of row.cells) {
        if (out.length > 0) {
          const gap = cell.x - cursor
          if (gap > avgCharWidth * 0.4) {
            const spaces = Math.max(1, Math.round(gap / (avgCharWidth * 1.15)))
            out += ' '.repeat(Math.min(spaces, 24))
          }
        }
        out += cell.str
        cursor = cell.x + cell.width
      }
      return out.replace(/\s+$/, '')
    })
    .join('\n')
}
