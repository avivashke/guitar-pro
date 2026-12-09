// Smart scanning for uploaded documents.
//
// Chord sheets come in many visual shapes: ChordPro brackets, plain lyrics with a
// chord row above them, dot/slash leaders, chords in parentheses, jazz shorthand
// (C-7, Bø7, CΔ7), unicode accidentals (♯/♭), bar lines, two-column PDFs and
// repeated page headers. Everything here works towards one output: a chord sheet
// where each chord sits in the lyric line, exactly above the syllable it belongs
// to, so every chord in the result is clickable.

import { parseChord } from './chords'

export type PdfTextItem = {
  str?: string
  width?: number
  transform?: number[]
  hasEOL?: boolean
}

// ---------- Chord symbols ----------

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
  // ø and ° stay as written: the parser reads them, and a chart that says "Gø7" must
  // still say "Aø7" after it moves up two semitones.
  // Brackets that wrap the whole symbol are just a writing habit: "(G)Mama" carries
  // the chord G, not a chord called "(G)".
  symbol = symbol.replace(/^\(([^)]+)\)$/, '$1')
  // Inline extensions in brackets. A simple tension loses its brackets - "A7(b9)" is
  // "A7b9" - but a compound one keeps them, because that is how the chart writes it
  // ("E7(9-)", "C7(4/9)") and the chord parser reads it either way.
  symbol = symbol
    .replace(/\((?:no|omit)\d{1,2}\)/gi, '')
    .replace(/\((?:add|[b#]|\+|-)\d{1,2}\)/gi, (group) =>
      group.replace(/[()]/g, '').replace(/^\+/, ''),
    )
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

// "N.C." (no chord) is written where a chord would be. It is not a chord to play,
// but a chord line carrying it must still read as a chord line, not as a lyric.
export const NO_CHORD = /^N\.?C\.?$/i

export function isChordToken(raw: string): boolean {
  const symbol = normalizeChordSymbol(raw)
  if (!symbol) return false
  if (NO_CHORD.test(symbol)) return true
  // One parser decides what a chord is, in the sheet and in the fingering panel alike,
  // so every symbol the parser reads (Brazilian spellings included) becomes a button.
  return parseChord(symbol) !== null || parseChord(raw.trim()) !== null
}

/**
 * Undo the mistakes OCR makes on chord symbols: `7` read as `y`, `b5` as `bs`,
 * `B` as `8`, stray brackets around a symbol. Only tokens that start with a note
 * name are touched, so a lyric word is never turned into a chord.
 */
export function repairChordToken(raw: string): string {
  const original = normalizeChordSymbol(raw)
  if (isChordToken(original)) return original
  if (raw.length > 9) return original
  let candidate = raw
    .trim()
    .replace(/^[|()[\]{}]+/, '')
    .replace(/[|()[\]{};:,'`]+$/, '')
  // OCR sometimes loses the capital of a one- or two-letter chord ("gy").
  if (/^[a-g]/.test(candidate) && candidate.length <= 4) {
    candidate = candidate.charAt(0).toUpperCase() + candidate.slice(1)
  }
  if (!/^[A-G8]/.test(candidate)) return raw.trim()
  const repaired = candidate
    .replace(/^8/, 'B')
    .replace(/^([A-G][#b]?(?:m|maj|min|dim|aug|sus|add)?)y/i, (_match, head: string) => head + '7')
    .replace(/bs$/, 'b5')
    .replace(/s$/, '5')
    .replace(/[iz]$/i, '7')
  if (isChordToken(repaired)) return normalizeChordSymbol(repaired)
  // Last resort: one character is wrong ("Bbmgj7" for Bbmaj7). Only single-symbol
  // substitutions are tried, so a real word cannot be turned into a chord.
  for (let index = 0; candidate.length > 3 && index < candidate.length; index++) {
    for (const letter of CHORD_LETTERS) {
      if (letter === candidate[index]) continue
      // Digits and letters are not interchangeable here: "A1" is a section label,
      // not a misread "Am".
      if (/\d/.test(letter) !== /\d/.test(candidate[index]!)) continue
      const trial = candidate.slice(0, index) + letter + candidate.slice(index + 1)
      if (isChordToken(trial)) return normalizeChordSymbol(trial)
    }
  }
  return raw.trim()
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
    const bare = match[0].replace(/^[|:;,·]+|[|:;,·]+$/g, '')
    if (NO_CHORD.test(bare)) {
      tokens.push({ text: 'N.C.', col: match.index ?? 0 })
      continue
    }
    const raw = cleanToken(match[0])
    if (!raw || /^[-–—./\\|]+$/.test(raw) || raw === '%') continue
    const symbol = repairChordToken(raw)
    if (!isChordToken(symbol)) continue
    tokens.push({ text: symbol, col: match.index ?? 0 })
  }
  return tokens
}

// Tablature staves ("e|--3--", "|---0---") are layout, never chords.
const TAB_STAFF = /^(?:[eEaAdDgGbB]\s*[|:]|[|:]\s*-{2,}|-{3,})/

/** A line made only of chord symbols (bar lines, dots and slashes allowed). */
// The chords drawn for a plain (non-ChordPro) chord row. The sheet renderer and the
// play-along timeline both use this, so a chord's position in the timeline always
// matches the chord drawn on screen.
export function chordLineTokens(line: string): string[] {
  return line
    .trim()
    .split(/\s+/)
    .map((token) => token.replace(/^[|:]+|[|:]+$/g, ''))
    .filter((token) => token && token !== '|')
}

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
  // Every word must be a chord, or a chord OCR mangled beyond repair ("Famybs"):
  // one unrelated word means this is a lyric line.
  return (
    words.length === 0 ||
    words.every(
      (word) =>
        NO_CHORD.test(word.replace(/^[|:;,·]+|[|:;,·]+$/g, '')) ||
        isChordToken(repairChordToken(cleanToken(word))) ||
        looksLikeMangledChord(word),
    )
  )
}

const CHORD_LETTERS = 'maj7sbdimg#519'

/** A short token that starts like a chord but OCR garbled, e.g. "Famybs". */
function looksLikeMangledChord(word: string): boolean {
  return /^[A-G][#b]?[A-Za-z0-9#/°ø]{1,6}$/.test(word) && /[0-9#msy/°ø]/.test(word.slice(1))
}

const SECTION =
  /^(intro|verse|chorus|pre[- ]?chorus|bridge|outro|solo|interlude|instrumental|tag|hook|refrain|coda|riff|breakdown|couplet|strophe|part|copla|estribillo|coro|verso|fuga|zapateado|di[aá]logo|puente|pasaje|cierre|segunda|primera|final)\s*\d*\b[\s\S]{0,28}$/i

export function isSectionLabel(line: string): boolean {
  const trimmed = line.trim()
  if (!trimmed || trimmed.length > 34 || trimmed.includes('[')) return false
  // A bare "A"–"D" is a chord, not a section: a line holding one chord must keep
  // its button and its place in the play-along. Only annotated letters are headings.
  return SECTION.test(trimmed) || /^[A-D](\d|\s*\([^)]{0,24}\))\s*(\([^)]{0,24}\))?$/.test(trimmed)
}

// Tab metadata ("Capo II", "Set8", "Alternates:", a source URL) is printed in the
// sheet but never sung, so a chord must not be pinned to it as if it were a lyric.
export function isTabMeta(line: string): boolean {
  const trimmed = line.trim()
  if (!trimmed) return false
  if (trimmed.startsWith('*')) return true
  if (/^capo\s*:?\s*([ivxlc]+|\d+)?$/i.test(trimmed)) return true
  // "Capo 7 or transpose -5 for original key" — a playing instruction, not a lyric.
  if (/^capo\b[^.]{0,40}\b(transpose|original key|capo)\b/i.test(trimmed)) return true
  if (/^set\s*\d+$/i.test(trimmed)) return true
  if (/^https?:\/\//i.test(trimmed)) return true
  return false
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
  // Running headers/footers repeat across multiple pages, while preserving copyright notices and author attribution.
  const FURNITURE =
    /\s[-–—|·]\s|https?:\/\/|www\.|^song\s*[:：]|^artist\s*[:：]/i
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

  // Brackets are not always chords: section labels are written `[Verse1]` too, and
  // turning those into clickable chords poisons the sheet and the play-along timeline.
  let pendingText = ''
  for (const part of parts) {
    const match = part.match(/^\[([^\]]+)\]$/)
    if (match) {
      if (isChordToken(match[1])) pending = normalizeChordSymbol(match[1])
      else pendingText += match[1]
      continue
    }
    const text = (pendingText + part).replace(/ {2,}/g, ' ')
    pendingText = ''
    if (!text && pending === undefined) continue
    segments.push({ chord: pending, text })
    pending = undefined
  }
  if (pending !== undefined || pendingText) segments.push({ chord: pending, text: pendingText })
  return segments
}

/**
 * Clean up the words OCR mangles. Chord lines are left alone so their columns and
 * symbols stay exactly as recognised.
 */
export function cleanOcrText(text: string): string {
  return text
    .split('\n')
    .map((line) => {
      if (line.includes('[') || isChordLine(line)) return line
      // A line of bars and numbers (`| 1 |`) has no words to repair.
      if (!/[a-z]/i.test(line)) return line
      return line
        .replace(/\b8(?=[a-z])/g, 'g')
        .replace(/(^|\s)\|(?=\s|$)/g, '$1I')
        .replace(/([a-z])(\]+)/g, (_match, letter: string, run: string) => letter + 'l'.repeat(run.length))
        .replace(/(^|\s)1(?=\s|$)/g, '$1I')
    })
    .join('\n')
}

/** True when a line carries actual words (not just bar lines) next to its chords. */
export function hasLyricText(segments: ChordSegment[]): boolean {
  const text = segments.map((segment) => segment.text).join('')
  return /[\p{L}\p{N}]/u.test(text)
}

// ---------- Uploaded file formats ----------

export const FILE_ACCEPT =
  '.pdf,.docx,.txt,.md,.markdown,.text,.html,.htm,.chordpro,.cho,.crd,.pro,.png,.jpg,.jpeg,.webp,.one'

const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp'])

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

export function isImageFile(name: string): boolean {
  return IMAGE_EXTENSIONS.has(fileExtension(name))
}

export function isSupportedFile(name: string): boolean {
  const ext = fileExtension(name)
  return (
    ext === 'pdf' ||
    ext === 'docx' ||
    ext === 'html' ||
    ext === 'htm' ||
    isImageFile(name) ||
    TEXT_EXTENSIONS.has(ext)
  )
}

/**
 * True when a page really contains words. A scanned PDF still has a text layer of
 * nothing but page numbers (or no layer at all), which is the signal to run OCR.
 */
export function hasReadableText(text: string): boolean {
  const letters = text.match(/[\p{L}\p{N}]/gu)
  return (letters?.length ?? 0) >= 12
}

/** Hebrew message shown in the upload view for a format the app cannot read. */
export function unsupportedFileMessage(name: string): string {
  const ext = fileExtension(name)
  if (ext === 'doc')
    return 'קובצי Word ‎.doc ישנים אינם נתמכים. שמרו את המסמך כ‑.docx והעלו שוב.'
  // A .one file is OneNote's own binary store; only OneNote can open it, so say how
  // to get a readable copy instead of failing with a generic "unsupported" message.
  if (ext === 'one')
    return (
      'קובץ .one הוא הפורמט הבינארי של OneNote ואי אפשר לקרוא אותו בלי OneNote. ' +
      'ב-OneNote בחרו File > Export, בחרו HTML (או PDF), ואז ייבאו כאן את הקובץ או התיקייה שיצרו.'
    )
  return (
    'סוג הקובץ "' +
    (ext || 'לא ידוע') +
    '" אינו נתמך. אפשר להעלות PDF, DOCX, TXT, MD, HTML, ChordPro, או תמונה (PNG/JPG/WEBP).'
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

// ---------- OCR geometry ----------

export type OcrBox = { x0: number; y0: number; x1: number; y1: number }
export type OcrWord = { text: string; confidence?: number; bbox: OcrBox }
export type OcrLine = { words: OcrWord[]; bbox: OcrBox }

/**
 * Turn OCR lines into pdf.js-like text items. Every word of a line shares the
 * line's baseline, so line grouping downstream is exact instead of approximate.
 */
export function ocrLinesToPdfItems(lines: OcrLine[]): PdfTextItem[] {
  const items: PdfTextItem[] = []
  for (const line of lines) {
    const baseline = line.bbox?.y1 ?? line.words[0]?.bbox?.y1 ?? 0
    // Low-confidence words are kept: a misread chord still carries its letters, and
    // the chord repair step has a better chance of fixing it than of finding it.
    const words = line.words.filter(
      (word) => (word.text ?? '').trim() && /[\p{L}\p{N}]/u.test(word.text),
    )
    for (const word of words) {
      items.push({
        str: (word.text ?? '').replace(/\s+$/, ''),
        width: Math.max(1, (word.bbox?.x1 ?? 0) - (word.bbox?.x0 ?? 0)),
        transform: [1, 0, 0, 1, word.bbox?.x0 ?? 0, -baseline],
        hasEOL: false,
      })
    }
  }
  return items
}

/** Flatten tesseract's block tree into lines of words. */
export function ocrBlocksToLines(blocks: unknown): OcrLine[] {
  const lines: OcrLine[] = []
  for (const block of (blocks as any[]) ?? []) {
    for (const paragraph of block?.paragraphs ?? []) {
      for (const line of paragraph?.lines ?? []) {
        const words = (line?.words ?? []).filter((word: OcrWord) => word?.text?.trim())
        if (words.length > 0) lines.push({ bbox: line.bbox, words })
      }
    }
  }
  return lines
}

/**
 * Compose recognised OCR lines into one text item per line. Lyrics are joined with a
 * single space, which keeps them readable, while a chord row is padded so each chord
 * sits above the lyric word it is printed over.
 */
export function composeOcrLines(lines: OcrLine[]): PdfTextItem[] {
  const rows = lines.map((line) => {
    const words = [...line.words]
      .filter((word) => (word.text ?? '').trim())
      .sort((a, b) => a.bbox.x0 - b.bbox.x0)
      .map((word) => ({
        text: word.text.trim(),
        x: word.bbox.x0,
        chord: isChordToken(repairChordToken(word.text)),
      }))
    let start = 0
    const placed = words.map((word) => {
      const index = start
      start += word.text.length + 1
      return { ...word, index }
    })
    return {
      baseline: line.bbox?.y1 ?? 0,
      words: placed,
      text: placed.map((word) => word.text).join(' '),
      isChordLine:
        placed.length > 0 &&
        placed.filter((word) => word.chord).length >= Math.ceil(placed.length * 0.6),
    }
  })

  const items: PdfTextItem[] = []
  for (let index = 0; index < rows.length; index++) {
    const row = rows[index]!
    // A chord row belongs to the first lyric row under it.
    const lyric = row.isChordLine
      ? rows.slice(index + 1).find((candidate) => !candidate.isChordLine && candidate.words.length > 0)
      : undefined

    let text = row.text
    if (row.isChordLine && lyric) {
      let out = ''
      for (const chord of row.words) {
        let target = 0
        let nearest = Infinity
        for (const word of lyric.words) {
          const distance = Math.abs(word.x - chord.x)
          if (distance < nearest) {
            nearest = distance
            target = word.index
          }
        }
        const column = Math.max(target, out.length === 0 ? 0 : out.length + 1)
        out += ' '.repeat(Math.max(0, column - out.length)) + chord.text
      }
      text = out
    }

    items.push({
      str: text,
      width: Math.max(1, text.length),
      transform: [1, 0, 0, 1, 0, -row.baseline],
      hasEOL: false,
    })
  }
  return items
}

// ---------- PDF geometry ----------

type Cell = { x: number; str: string; width: number }
type Row = { y: number; cells: Cell[] }

/**
 * Lay a line out by character column instead of by pixel gap: each item is placed
 * at the column its x position implies, so a chord row and the lyric row under it
 * keep the same columns — which is what the chord anchoring relies on.
 */
function rowToText(cells: Cell[], charWidth: number, originX: number): string {
  const sorted = [...cells].sort((a, b) => a.x - b.x)
  let out = ''
  const width = Math.max(1, charWidth)
  for (const cell of sorted) {
    const column = Math.max(0, Math.round((cell.x - originX) / width))
    if (out.length === 0) {
      out += cell.str
      continue
    }
    if (column > out.length) out += ' '.repeat(Math.min(column - out.length, 80))
    else if (column < out.length) out += ' '
    out += cell.str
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

  if (!twoColumn)
    return rows.map((row) => rowToText(row.cells, avgCharWidth, minX)).join('\n')

  const splitByY = new Map<number, number>(splits.map((row) => [row.y, row.splitAt]))
  const left: string[] = []
  const right: string[] = []
  for (const row of rows) {
    const sorted = [...row.cells].sort((a, b) => a.x - b.x)
    const splitAt = splitByY.get(row.y)
    if (splitAt === undefined) {
      left.push(rowToText(row.cells, avgCharWidth, minX))
      continue
    }
    left.push(rowToText(sorted.slice(0, splitAt), avgCharWidth, minX))
    right.push(rowToText(sorted.slice(splitAt), avgCharWidth, minX))
  }
  return [...left, ...right].filter((line) => line.trim().length > 0).join('\n')
}
