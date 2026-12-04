// The play-along timeline: every chord in the sheet, in the order the sheet draws it,
// with the word it sits over and the moment it should sound.
//
// The sheet is the source of truth for the order (the renderer and this module walk
// the same lines the same way), so occurrence 7 in the timeline is the seventh chord
// drawn on screen. That is what lets playback highlight the exact chord and word.
//
// Sheets come in two shapes: chords inline above the words ("[G]When you were here"),
// and a chord row on its own line above a lyric row. The second shape is linked by
// looking ahead from the chord row to the next line of words and spreading its chords
// over that line's words.

import {
  chordLineTokens,
  chordSegments,
  hasLyricText,
  isChordLine,
  isChordToken,
  isSectionLabel,
  isTabMeta,
} from './import'

export type TimelineChord = {
  chord: string
  occurrence: number
  line: number
  /** Line of the word this chord belongs to, when there is one. */
  wordLine: number | null
  /** Position of that word inside its line, zero based. */
  wordIndex: number | null
  word: string
  startMs: number
  durationMs: number
}

export function wordsOf(line: string): string[] {
  return line.trim().split(/\s+/).filter(Boolean)
}

/** The first line at or after `from` that carries words and is not a chord row. */
function nextLyricLine(lines: string[], from: number): number | null {
  for (let i = from; i < lines.length; i++) {
    const line = lines[i]
    if (!line.trim()) continue
    if (isSectionLabel(line) || isTabMeta(line)) continue
    const bareLabel = line.trim().match(/^\[([^\]]+)\]$/)
    if (bareLabel && !isChordToken(bareLabel[1])) continue
    if (line.includes('[') ? !hasLyricText(chordSegments(line)) : isChordLine(line)) continue
    if (wordsOf(line.replace(/\[[^\]]*\]/g, ' ')).length) return i
  }
  return null
}

/**
 * Walk a chord sheet and give every drawn chord a start time. A chord holds for
 * `beatsPerChord` beats at the song's tempo, so the whole song lines up with the
 * metronome and with a recording of the same tempo.
 */
export function buildTimeline(text: string, bpm = 120, beatsPerChord = 2): TimelineChord[] {
  const lines = text.split('\n')
  const beatMs = 60000 / (bpm > 0 ? bpm : 120)
  const durationMs = Math.max(200, beatMs * beatsPerChord)
  const chords: TimelineChord[] = []

  const push = (chord: string, line: number, wordLine: number | null, wordIndex: number | null) => {
    // ChordPro markers are not words: strip them before counting.
    const words = wordLine == null ? [] : wordsOf(lines[wordLine].replace(/\[[^\]]*\]/g, ' '))
    const word = wordLine == null || wordIndex == null ? '' : (words[wordIndex] ?? '')
    chords.push({
      chord,
      occurrence: chords.length,
      line,
      wordLine,
      wordIndex,
      word,
      startMs: chords.length * durationMs,
      durationMs,
    })
  }

  // Everything after an "Alternates:" heading is another fingering of the same
  // progression, printed for reference — it is never sung, so it gets no clock.
  const ALTERNATES = /^\*+\s*alternates\b/i
  const stopAt = lines.findIndex((line) => ALTERNATES.test(line.trim()))
  lines.forEach((line, lineIndex) => {
    if (stopAt >= 0 && lineIndex >= stopAt) return
    if (!line.trim() || isSectionLabel(line)) return
    const bareLabel = line.trim().match(/^\[([^\]]+)\]$/)
    if (bareLabel && !isChordToken(bareLabel[1])) return
    if (line.includes('[')) {
      const segments = chordSegments(line)
      const sung = hasLyricText(segments)
      const nextLyric = sung ? null : nextLyricLine(lines, lineIndex + 1)
      const nextWords = nextLyric == null ? [] : wordsOf(lines[nextLyric].replace(/\[[^\]]*\]/g, ' '))
      let wordsBefore = 0
      const lineChords = segments.filter((segment) => segment.chord)
      lineChords.forEach((segment, chordIndex) => {
        if (sung) {
          push(segment.chord!, lineIndex, lineIndex, wordsBefore)
          wordsBefore += wordsOf(segment.text.replace(/\[[^\]]*\]/g, ' ')).length
        } else if (nextLyric != null && nextWords.length) {
          // Spread this row's chords over the words below it.
          const target = Math.min(
            nextWords.length - 1,
            Math.round((chordIndex * nextWords.length) / lineChords.length),
          )
          push(segment.chord!, lineIndex, nextLyric, target)
        } else {
          push(segment.chord!, lineIndex, null, null)
        }
      })
      return
    }
    if (isChordLine(line)) {
      const tokens = chordLineTokens(line)
      const nextLyric = nextLyricLine(lines, lineIndex + 1)
      const nextWords = nextLyric == null ? [] : wordsOf(lines[nextLyric].replace(/\[[^\]]*\]/g, ' '))
      tokens.forEach((token, chordIndex) => {
        if (nextLyric != null && nextWords.length) {
          const target = Math.min(
            nextWords.length - 1,
            Math.round((chordIndex * nextWords.length) / tokens.length),
          )
          push(token, lineIndex, nextLyric, target)
        } else {
          push(token, lineIndex, null, null)
        }
      })
    }
  })
  return chords
}

export function totalDuration(timeline: TimelineChord[]): number {
  if (!timeline.length) return 0
  const last = timeline[timeline.length - 1]
  return last.startMs + last.durationMs
}

/** The chord sounding at `ms`, or -1 before the first one. */
export function activeOccurrence(timeline: TimelineChord[], ms: number): number {
  if (!timeline.length) return -1
  if (ms < timeline[0].startMs) return -1
  let low = 0
  let high = timeline.length - 1
  while (low <= high) {
    const mid = (low + high) >> 1
    if (timeline[mid].startMs <= ms) low = mid + 1
    else high = mid - 1
  }
  return high
}
