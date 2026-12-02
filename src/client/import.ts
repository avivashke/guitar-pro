// Smart scanning for uploaded documents.
//
// Chord sheets come in many visual shapes: ChordPro brackets, plain lyrics with a
// chord row above them, dot/slash leaders, chords in parentheses, jazz shorthand
// (C-7, Bø7, CΔ7), unicode accidentals (♯/♭), bar lines, two-column PDFs and
// repeated page headers. Everything here works towards one output: a chord sheet
// where each chord sits in the lyric line, exactly above the syllable it belongs
// to, so every chord in the result is clickable.

export type PdfTextItem = {
  str?: string
  width?: number
  transform?: number[]
  hasEOL?: boolean
}

// ---------- Chord symbols ----------

// Canonical spelling this module produces: root, quality, extension, alterations,
// slash bass. Anything that does not reduce to this is not a chord.
const CANONICAL =
  /^[A-G](?:#|b)?(?:maj|m|dim|aug|sus2|sus4|add)?(?:5|6|7|9|11|13)?(?:sus2|sus4)?(?:(?:add|b|#)\d{1,2})*(?:\/[A-G](?:#|b)?|\/\d{1,2})?$/

/**
 * Rewrite the many ways people (and PDF generators) write one chord into a single
 * spelling: unicode accidentals, `C-7`/`Cmin7` -> `Cm7`, `CΔ7` -> `Cmaj7`,
 * `Bø7` -> `Bm7b5`, `C°7` -> `Cdim7`, `A7(♭9)` -> `A7b9`, `C(add9)` -> `Cadd9`.
 */
export function normalizeChordSymbol(raw: string): string {
  let symbol = raw
    .trim()
    .replace(/\s+/g, '')
    .replace(/♯/g, '#')
    .replace(/♭/g, 'b')
    .replace(/[Δ∆]/g, 'maj')
    .replace(/ø7?/gi, 'm7b5')
    .replace(/°/g, 'dim')
  // Inline extensions in brackets: C(add9), A7(b9), C(no3)
  symbol = symbol
    .replace(/\((?:no|omit)\d{1,2}\)/gi, '')
    .replace(/\((?:add|b|#|\+|-)?\d{1,2}\)/gi, (group) =>
      group.replace(/[()]/g, '').replace(/^\+/, ''),
    )
    .replace(/[()]/g, '')
  if (/^[a-h]/.test(symbol) && !/^(add|b|no)/i.test(symbol)) {
    symbol = symbol.charAt(0).toUpperCase() + symbol.slice(1)
  }
  return symbol
    .replace(/^([A-G][#b]?)min/i, '$1m')
    .replace(/^([A-G][#b]?)mi(?=\d|$)/i, '$1m')
    .replace(/^([A-G][#b]?)MAJ/, '$1maj')
    .replace(/^([A-G][#b]?)-(?=\d|$)/, '$1m')
    .replace(/^([A-G][#b]?)M(?=\d|$)/, '$1maj')
}

export function isChordToken(raw: string): boolean {
  const symbol = normalizeChordSymbol(raw)
  if (!symbol) return false
  return CANONICAL.test(symbol)
}

/** Strip bars, dots and repeat slashes glued to a chord token. */
function cleanToken(raw: string): string {
  return raw
    .replace(/^[|:;,·]+/, '')
    .replace(/[|:;,·]+$/, '')
    .replace(/^\/{2,}|\/{2,}$/g, '')
    .replace(/^\.+|\.+$/g, '')
}

/** Every chord in a line with the column it starts at; separators are skipped. */
export function chordTokensIn(line: string): { text: string; col: number }[] {
  const tokens: { text: string; col: number }[] = []
  for (const match of line.matchAll(/\S+/g)) {
    const raw = cleanToken(match[0])
    if (!raw || /^[-–—./\\|]+$/.test(raw) || raw === '%') continue
    const symbol = normalizeChordSymbol(raw)
    if (!isChordToken(symbol)) continue
    tokens.push({ text: symbol, col: match.index ?? 0 })
  }
  return tokens
}

// Tablature staves ("e|--3--", "|---0---") are layout, never chords.
const TAB_STAFF = /^(?:[eEaAdDgGbB]\s*[|:]|[|:]\s*-{2,}|-{3,})/

/** A line made only of chord symbols (bar lines, dots and slashes allowed). */
export function isChordLine(line: string): boolean {
  const trimmed = line.trim()
  if (!trimmed || trimmed.includes('[') || TAB_STAFF.test(trimmed)) return false
  const chords = chordTokensIn(line)
  if (chords.length === 0) return false
  // Repeat markers such as "x2" or "(4x)" are part of a chord line, not lyrics.
  const REPEAT = /^\(?\d+\s*x\)?$|^x\d+$/i
  const words = trimmed
    .split(/\s+/)
    .filter((word) => word && !/^[|:;,·.%\-–—/\\]+$/.test(word) && !REPEAT.test(word))
  // Every word must be a chord: one stray word means this is a lyric line.
  return words.length === 0 || words.every((word) => isChordToken(cleanToken(word)))
}

const SECTION =
  /^(intro|verse|chorus|pre[- ]?chorus|bridge|outro|solo|interlude|instrumental|tag|hook|refrain|coda|riff|breakdown|couplet|strophe|refrain|part)\b[\s\S]{0,28}$/i

export function isSectionLabel(line: string): boolean {
  const trimmed = line.trim()
  if (!trimmed || trimmed.length > 34 || trimmed.includes('[')) return false
  return SECTION.test(trimmed) || /^[A-D]\d?(\s*\([^)]{0,24}\))?$/.test(trimmed)
}

// ---------- Text clean-up ----------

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
  const chords = chordTokensIn(chordLine).map((chord) => ({
    text: chord.text,
    col: snapToWordStart(lyricLine, chord.col),
  }))
  if (chords.length === 0) return lyricLine
  if (!lyricLine.trim()) {
    return chords.map((chord) => `[${chord.text}]`).join(' ')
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

const PAREN_CHORD =
  /\(\s*([A-G][#b]?(?:m|maj|min|dim|aug|sus|add|°|ø)?\d*(?:[#b]\d+)?(?:\/[A-G][#b]?)?)\s*\)/g

/**
 * `(G) Mama` becomes `[G]Mama`, but a row that is only `(G)  (D)` keeps its
 * columns so the caller can put those chords above the lyric line below it.
 */
export function convertParenthesisedChords(line: string): string {
  if (!/\(\s*[A-G]/.test(line)) return line
  const wordsOnly = line
    .replace(new RegExp(PAREN_CHORD.source, 'g'), ' ')
    .replace(/[|\s.,;:()\-]+/g, ' ')
    .trim()
  const hasWords = /[\p{L}\p{N}]/u.test(wordsOnly) && !isChordLine(line)
  if (!hasWords) return line
  return line.replace(new RegExp(PAREN_CHORD.source, 'g'), (_match, chord: string) =>
    `[${normalizeChordSymbol(chord)}]`,
  )
}

/**
 * Drop running headers and footers from a multi-page document. Only the first and
 * last lines of a page are considered, so a chorus that repeats in the middle of
 * several pages is kept.
 */
export function mergePages(pages: string[]): string {
  const clean = pages.map((page) => page ?? '')
  if (clean.length < 2) return clean.join('\n\n')

  const seenIn = new Map<string, number>()
  const edgeLines = new Set<string>()
  for (const page of clean) {
    const filled = page.split('\n').filter((line) => line.trim())
    const lines = new Set(filled.map((line) => line.trim()))
    for (const line of lines) seenIn.set(line, (seenIn.get(line) ?? 0) + 1)
    for (const line of [...filled.slice(0, 2), ...filled.slice(-2)]) {
      edgeLines.add(line.trim())
    }
  }

  // "Song - Artist", a credit line or a URL is page furniture wherever it lands.
  const FURNITURE =
    /\s[-–—|·]\s|https?:\/\/|www\.|©|^song\s*[:：]|^artist\s*[:：]|^by\s+/i
  const threshold = Math.max(2, Math.ceil(clean.length / 2))

  return clean
    .map((page) =>
      page
        .split('\n')
        .filter((line) => {
          const trimmed = line.trim()
          if (!trimmed || trimmed.length > 60) return true
          if ((seenIn.get(trimmed) ?? 0) < threshold) return true
          if (!edgeLines.has(trimmed) && !FURNITURE.test(trimmed)) return true
          // A repeated chord or section line is the song, not page furniture.
          return isChordLine(trimmed) || isSectionLabel(trimmed) || trimmed.includes('[')
        })
        .join('\n'),
    )
    .join('\n\n')
}

/**
 * Normalise pasted or extracted text into a sheet the app can render: inline
 * ChordPro chords in the lyric line, sections kept as labels, page noise and
 * repeated headers removed, whitespace trimmed.
 */
export function normalizeChordSheet(raw: string): string {
  if (!raw) return ''
  let text = decodeEntities(raw)
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[\u200b\u200e\u200f\ufeff]/g, '')
    .replace(/\t/g, '    ')
    .replace(/[♯♭]/g, (match) => (match === '♯' ? '#' : 'b'))
    .replace(/\[ch\]([^\]]+)\[\/ch\]/gi, '[$1]')
    .replace(/\[\/?tab\]/gi, '')
    .replace(/\[\/?i\]/gi, '')
    .replace(
      /\[((?:intro|verse|chorus|pre[- ]?chorus|bridge|outro|solo|interlude|instrumental|tag|hook|coda|riff)(?:\s*\d+)?)\]/gi,
      '$1',
    )


  // Chords in parentheses: inline with words they become brackets, on a row of
  // their own they stay a chord row so the merge pass can anchor them.
  text = text
    .split('\n')
    .map(convertParenthesisedChords)
    .join('\n')

  // Page noise is dropped first, so a chord line still finds the lyric line that
  // belongs to it even when a page number sat between them.
  const lines = text
    .split('\n')
    .map((line) => line.replace(/\s+$/, ''))
    .filter((line) => !isPageNoise(line))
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
  // that extraction leaves behind in lyrics (chord lines keep their columns).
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
      pending = normalizeChordSymbol(match[1])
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

// ---------- PDF geometry ----------

type Cell = { x: number; str: string; width: number }
type Row = { y: number; cells: Cell[] }

function rowToText(cells: Cell[], avgCharWidth: number): string {
  const sorted = [...cells].sort((a, b) => a.x - b.x)
  let out = ''
  let cursor = 0
  for (const cell of sorted) {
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
}

/**
 * Rebuild reading order from pdf.js text items: items on the same baseline are one
 * line, the horizontal gap decides the spacing, and a page that is laid out in two
 * columns is read column by column instead of mixing the halves line by line.
 */
export function pdfItemsToText(items: PdfTextItem[]): string {
  const rows: Row[] = []
  let minX = Infinity
  let maxX = -Infinity

  for (const item of items) {
    const str = item.str ?? ''
    if (!str) continue
    const transform = item.transform ?? [1, 0, 0, 1, 0, 0]
    const x = transform[4] ?? 0
    const y = transform[5] ?? 0
    const width = item.width ?? str.length * 5
    minX = Math.min(minX, x)
    maxX = Math.max(maxX, x + width)
    const row = rows.find((candidate) => Math.abs(candidate.y - y) <= 2.5)
    if (row) row.cells.push({ x, str, width })
    else rows.push({ y, cells: [{ x, str, width }] })
  }

  if (rows.length === 0) return ''
  rows.sort((a, b) => b.y - a.y)

  // A page-wide average character width handles proportional fonts far better
  // than each item's own width, so words are not padded with extra spaces.
  const totalChars = items.reduce(
    (sum, item) => sum + Math.max(1, (item.str ?? '').length),
    0,
  )
  const totalWidth = items.reduce((sum, item) => sum + (item.width ?? 0), 0)
  const avgCharWidth = totalChars > 0 ? totalWidth / totalChars : 5

  // Two-column detection: the page middle is empty on most rows, with text on
  // both sides. Then reading order is left column first, right column second.
  const mid = (minX + maxX) / 2
  const splits: (Row & { splitAt: number })[] = []
  for (const row of rows) {
    const sorted = [...row.cells].sort((a, b) => a.x - b.x)
    for (let index = 1; index < sorted.length; index++) {
      const left = sorted[index - 1]
      const right = sorted[index]
      const leftEnd = left.x + left.width
      const rightStart = right.x
      if (leftEnd <= mid && rightStart >= mid && rightStart - leftEnd > avgCharWidth * 3) {
        splits.push({ ...row, splitAt: index })
        break
      }
    }
  }

  const twoColumn =
    rows.length >= 8 && splits.length >= Math.max(5, Math.ceil(rows.length * 0.6))

  if (!twoColumn) return rows.map((row) => rowToText(row.cells, avgCharWidth)).join('\n')

  const splitByY = new Map<number, number>(splits.map((row) => [row.y, row.splitAt]))
  const left: string[] = []
  const right: string[] = []
  for (const row of rows) {
    const sorted = [...row.cells].sort((a, b) => a.x - b.x)
    const splitAt = splitByY.get(row.y)
    if (splitAt === undefined) {
      left.push(rowToText(row.cells, avgCharWidth))
      continue
    }
    left.push(rowToText(sorted.slice(0, splitAt), avgCharWidth))
    right.push(rowToText(sorted.slice(splitAt), avgCharWidth))
  }
  return [...left, ...right].filter((line) => line.trim().length > 0).join('\n')
}
