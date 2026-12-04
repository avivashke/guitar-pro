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

/** The fullest sheet of the candidates, with every candidate scored for display. */
export function pickBestSheets(
  candidates: SheetCandidate[],
): { best: SheetCandidate; ranked: (SheetCandidate & { score: SheetScore })[] } | null {
  const scored = candidates
    .filter((candidate) => candidate.text.trim().length > 10)
    .map((candidate) => ({ ...candidate, score: scoreSheet(candidate.text) }))
    .sort((a, b) => b.score.total - a.score.total)
  if (!scored.length) return null
  return { best: scored[0], ranked: scored }
}
