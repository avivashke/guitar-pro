// Not every "chords" page is equally useful: some are one riff, some are a bare
// progression, some are a full songbook-style sheet with sections and words. When a
// search returns several versions, score them and open the fullest one.

import { extractChords } from './chords'
import { isChordLine, isSectionLabel } from './import'

export type SheetCandidate = { url: string; title?: string; text: string }

export type SheetScore = {
  total: number
  chords: number
  uniqueChords: number
  lyricLines: number
  sections: number
  junk: number
}

const JUNK = /(ultimate[- ]guitar|tuning\s*:|capo\s*:|difficulty\s*:|author\s*:|print\s|report\s+bad|advertisement|cookie)/i

export function scoreSheet(text: string): SheetScore {
  const lines = text.split('\n')
  const chordSequence = extractChords(text)
  const unique = new Set(chordSequence)
  let lyricLines = 0
  let sections = 0
  let junk = 0
  for (const raw of lines) {
    const line = raw.trim()
    if (!line) continue
    if (isSectionLabel(line) || isSectionLabel(line.replace(/^\[|\]$/g, ''))) {
      sections++
      continue
    }
    if (JUNK.test(line)) {
      junk++
      continue
    }
    if (isChordLine(line)) continue
    const words = line.replace(/\[[^\]]*\]/g, ' ').match(/\p{L}{2,}/gu) ?? []
    if (words.length >= 3) lyricLines++
  }
  const chunks = Math.min(chordSequence.length, 160)
  const total =
    chunks * 1.5 +
    Math.min(unique.size, 40) * 3 +
    Math.min(lyricLines, 100) * 2.5 +
    Math.min(sections, 12) * 2 -
    junk * 4
  return {
    total: Math.round(total * 10) / 10,
    chords: chordSequence.length,
    uniqueChords: unique.size,
    lyricLines,
    sections,
    junk,
  }
}

function titleWords(title: string): string[] {
  return title
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length > 2)
}

/**
 * The fullest sheet of the candidates. With a query, sheets whose title matches the
 * searched song are preferred: a long mashup of two songs scores higher on length
 * alone, but it is not the song the listener asked for.
 */
export function pickBestSheets(
  candidates: SheetCandidate[],
  query?: string,
): { best: SheetCandidate; ranked: (SheetCandidate & { score: SheetScore })[] } | null {
  const scored = candidates
    .filter((candidate) => candidate.text.trim().length > 10)
    .map((candidate) => ({ ...candidate, score: scoreSheet(candidate.text) }))
    .sort((a, b) => b.score.total - a.score.total)
  if (!scored.length) return null

  const wanted = query ? titleWords(query) : []
  if (wanted.length) {
    const onTopic = scored.filter((candidate) => {
      const words = titleWords(candidate.title ?? '')
      const coverage = wanted.filter((word) => words.some((w) => w.includes(word))).length
      // Every word of the query, and not many extra ones (a mashup or a compilation).
      return coverage === wanted.length && words.length <= wanted.length + 2
    })
    if (onTopic.length) return { best: onTopic[0], ranked: scored }
  }
  return { best: scored[0], ranked: scored }
}
