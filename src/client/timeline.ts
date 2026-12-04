// The play-along timeline: every chord in the sheet, in the order the sheet draws it,
// with the word it sits over and the moment it should sound.
//
// The sheet is the source of truth for the order (the renderer and this module walk
// the same lines the same way), so occurrence 7 in the timeline is the seventh chord
// drawn on screen. That is what lets playback highlight the exact chord and word.

import { chordLineTokens, chordSegments, hasLyricText, isChordLine, isSectionLabel } from './import'

export type TimelineChord = {
  chord: string
  occurrence: number
  line: number
  word: string
  startMs: number
  durationMs: number
}

function firstWord(text: string): string {
  return text.trim().split(/\s+/)[0] ?? ''
}

/**
 * Walk a chord sheet and give every drawn chord a start time. A chord holds for
 * `beatsPerChord` beats at the song's tempo, so the whole song lines up with the
 * metronome and with a recording of the same tempo.
 */
export function buildTimeline(text: string, bpm = 120, beatsPerChord = 2): TimelineChord[] {
  const beatMs = 60000 / (bpm > 0 ? bpm : 120)
  const durationMs = Math.max(200, beatMs * beatsPerChord)
  const chords: TimelineChord[] = []
  text.split('\n').forEach((raw, lineIndex) => {
    const line = raw
    if (!line.trim() || isSectionLabel(line)) return
    if (line.includes('[')) {
      const segments = chordSegments(line)
      const sung = hasLyricText(segments)
      for (const segment of segments) {
        if (!segment.chord) continue
        chords.push({
          chord: segment.chord,
          occurrence: chords.length,
          line: lineIndex,
          word: sung ? firstWord(segment.text) : '',
          startMs: chords.length * durationMs,
          durationMs,
        })
      }
      return
    }
    if (isChordLine(line)) {
      for (const token of chordLineTokens(line)) {
        chords.push({
          chord: token,
          occurrence: chords.length,
          line: lineIndex,
          word: '',
          startMs: chords.length * durationMs,
          durationMs,
        })
      }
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
