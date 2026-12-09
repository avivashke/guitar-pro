// When a saved or imported chord sheet carries only the changes and the words come
// from the lyrics lookup, the two are shown apart. This binds them: each lyric line
// gets the next chord row above it, with the chords spread over the words so the app
// can draw them over the word they change on.
//
// It never rewrites a sheet that already has lyrics in it — those chords are already
// anchored by the source document, and re-placing them would only lose accuracy.

import { isChordLine, isChordToken, isSectionLabel } from './import'

function chordTokens(line: string): string[] {
  return line
    .replace(/[|:]/g, ' ')
    .replace(/[[\]]/g, ' ')
    .split(/\s+/)
    .map((token) => token.replace(/^[()]+|[()]+$/g, ''))
    .filter((token) => isChordToken(token))
}

function chordRows(body: string): string[][] {
  const rows: string[][] = []
  for (const raw of body.split('\n')) {
    const line = raw.trim()
    if (!line || isSectionLabel(line)) continue
    // ChordPro lines that are only chords: "[C] [G] [Am]"
    const inline = [...line.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1])
    const onlyChords =
      inline.length > 0 &&
      line.replace(/\[[^\]]*\]/g, '').replace(/[\s|:]/g, '') === ''
    const tokens = onlyChords ? inline.filter((c) => isChordToken(c)) : chordTokens(line)
    if (!tokens.length) continue
    if (onlyChords || isChordLine(line)) rows.push(tokens)
  }
  return rows
}

function hasWordsInSheet(body: string): boolean {
  return body.split('\n').some((raw) => {
    const line = raw.trim()
    if (!line || isChordLine(line) || isSectionLabel(line)) return false
    const withoutChords = line
      .replace(/\[[^\]]*\]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    return (withoutChords.match(/\p{L}+/gu) ?? []).length >= 2
  })
}

function lyricLines(lyrics: string): string[] {
  return lyrics
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line.length > 0 && /\p{L}/u.test(line))
}

// Spread n chords over the words of a line, at least one word apart where possible.
function placeChords(line: string, chords: string[]): string {
  const words = line.split(' ')
  const count = Math.min(chords.length, words.length)
  const at = new Map<number, string[]>()
  for (let i = 0; i < count; i++) {
    let index = Math.round((i * words.length) / count)
    if (index >= words.length) index = words.length - 1
    while (at.has(index) && index < words.length - 1) index++
    at.set(index, [...(at.get(index) ?? []), chords[i]])
  }
  return words
    .map((word, index) => `${(at.get(index) ?? []).map((c) => `[${c}]`).join('')}${word}`)
    .join(' ')
}

// A bar chart writes one chord per bar - "| [Dm] | [D7] | [Gm] | [A7] |" - and its
// bars are the rhythm. Spreading words from an outside lyrics lookup over those rows
// replaces the grid with rows of text and points each chord at an arbitrary word, so
// a bar chart is never merged.
function isBarChart(body: string): boolean {
  return body.split('\n').some((raw) => {
    const line = raw.trim()
    if (!line.includes('|')) return false
    const chords = [...line.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1].trim())
    if (!chords.length || !chords.every((c) => isChordToken(c))) return false
    // Nothing on the row but bars, brackets and separators: one chord per bar.
    return line.replace(/\[[^\]]*\]/g, '').replace(/[\s|:;,·]/g, '') === ''
  })
}

/**
 * Merge a chord-only sheet with a block of lyrics. Returns null when there is nothing
 * to bind (no chords, no words, or the sheet already contains its own lyrics).
 */
export function lyricsWithChords(body: string, lyrics: string): string | null {
  const rows = chordRows(body)
  if (!rows.length) return null
  if (hasWordsInSheet(body)) return null
  if (isBarChart(body)) return null
  const lines = lyricLines(lyrics)
  if (!lines.length) return null

  const out: string[] = []
  let rowIndex = 0
  for (const line of lines) {
    if (isSectionLabel(line) || /^\[.+\]$/.test(line)) {
      out.push(line.replace(/^\[|\]$/g, ''))
      continue
    }
    const chords = rows[rowIndex % rows.length]
    rowIndex++
    out.push(placeChords(line, chords))
  }
  return out.join('\n')
}
