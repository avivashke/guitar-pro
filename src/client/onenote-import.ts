// OneNote export → songs. The same function feeds the in-app importer and the
// command-line one, so a page imported from the UI and a page imported from a
// script end up identical.
//
// The hard part is the chord row. OneNote keeps chords in their own paragraph,
// usually padded with spaces so they sit above a syllable — but a page typed
// without that padding keeps the chords bunched together at the left. Giving the
// bunched case even columns before the sheet is normalised is what stops every
// chord from landing on the first word.

import { chordTokensIn, isChordLine, normalizeChordSheet } from './import'
import { extractChords } from './chords'
import { looksLikeSongPage } from '../shared/onenote'
import {
  oneNoteExportPages,
  oneNoteSourceKey,
  type OneNoteExportPage,
} from '../shared/onenote-export'

export type ImportableSong = {
  title: string
  /** Notebook, album or artist the page came from — stored as the song's artist. */
  notebook: string | null
  body: string
  sourceKey: string
  chords: number
}

/** A chord row typed as "C G Am F" has no columns; spread it over the words below. */
export function spreadBunchedChordRows(lines: string[]): string[] {
  const out = lines.slice()
  for (let index = 0; index < out.length - 1; index++) {
    const chordLine = out[index]
    if (!chordLine.trim() || !isChordLine(chordLine)) continue
    const lyric = out[index + 1]
    if (!lyric?.trim() || lyric.includes('[') || isChordLine(lyric)) continue
    const chords = chordTokensIn(chordLine)
    if (chords.length < 2) continue
    const spread = chords[chords.length - 1].col - chords[0].col
    // Already drawn above the words: those columns are the author's, keep them.
    if (spread >= chords.length * 2) continue

    const words = lyric.trimStart().split(/\s+/).filter(Boolean)
    if (words.length < 2) continue
    const starts: number[] = []
    let cursor = 0
    for (const word of words) {
      const at = lyric.indexOf(word, cursor)
      starts.push(at < 0 ? cursor : at)
      cursor = (at < 0 ? cursor : at) + word.length
    }

    const width = Math.max(lyric.length, chordLine.length, 12)
    const row = new Array<string>(width + 12).fill(' ')
    let lastEnd = 0
    chords.forEach((chord, position) => {
      const wordIndex = Math.min(
        starts.length - 1,
        Math.round((position * starts.length) / chords.length),
      )
      const target = Math.max(starts[wordIndex] ?? 0, lastEnd)
      for (let offset = 0; offset < chord.text.length; offset++) {
        row[target + offset] = chord.text[offset] ?? ' '
      }
      lastEnd = target + chord.text.length + 1
    })
    out[index] = row.join('').replace(/\s+$/, '')
  }
  return out
}

/** One page's raw lines → a sheet the app renders, chords anchored in the words. */
export function oneNotePageToSheet(text: string): string {
  const spread = spreadBunchedChordRows(text.split('\n')).join('\n')
  return normalizeChordSheet(spread)
}

function toSong(page: OneNoteExportPage): ImportableSong | null {
  const body = oneNotePageToSheet(page.text)
  if (!body.trim()) return null
  if (!looksLikeSongPage(body)) return null
  return {
    title: page.title,
    notebook: page.notebook,
    body,
    sourceKey: page.sourceKey,
    chords: extractChords(body).length,
  }
}

/** Every song found in one exported HTML file (a page or a whole section). */
export function songsFromOneNoteHtml(
  html: string,
  options: { filePath?: string; notebook?: string } = {},
): ImportableSong[] {
  return oneNoteExportPages(html, options)
    .map(toSong)
    .filter((song): song is ImportableSong => song !== null)
}

/**
 * A PDF of pages exported from OneNote: each page is a note page, and its first
 * line is the page title. Text is treated exactly like the HTML path from here.
 */
export function songsFromPdfPages(pages: string[], fileName: string): ImportableSong[] {
  const notebook = fileName.replace(/\.[^.]+$/, '') || null
  const seen = new Set<string>()
  const songs: ImportableSong[] = []
  pages.forEach((raw, index) => {
    const body = oneNotePageToSheet(raw)
    if (!body.trim() || !looksLikeSongPage(body)) return
    const lines = body.split('\n')
    const titleIndex = lines.findIndex((line) => {
      const words = line.replace(/\[[^\]]*\]/g, '').trim()
      return words.length > 0 && !isChordLine(line)
    })
    const firstLine = titleIndex >= 0 ? lines[titleIndex].replace(/\[[^\]]*\]/g, '').trim() : ''
    const title =
      firstLine && firstLine.length <= 70
        ? firstLine
        : `${notebook ?? 'OneNote'} — page ${index + 1}`
    // The page's own heading became the song title; drop the duplicate line.
    const sheetBody = title === firstLine ? lines.filter((_, at) => at !== titleIndex).join('\n') : body
    // Re-exporting a notebook may shift page numbers; the title keeps the identity.
    const key = oneNoteSourceKey(notebook, title)
    if (seen.has(key)) return
    seen.add(key)
    songs.push({
      title,
      notebook,
      body: sheetBody,
      sourceKey: key,
      chords: extractChords(sheetBody).length,
    })
  })
  return songs
}
