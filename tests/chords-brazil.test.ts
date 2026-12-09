import { describe, expect, test } from 'bun:test'
import { JAZZ_SONGS } from '../src/client/jazz'
import {
  chordIntervals,
  chordNotes,
  generateVoicings,
  isChordToken,
  parseChord,
  transposeChord,
} from '../src/client/chords'

// The older bossa charts are written in Brazilian spelling. Every one of these has to
// read as a chord, keep its written suffix when it moves, and give a shape to show.
const BRAZILIAN: [written: string, up: number, moved: string][] = [
  ['E7(9-)', 1, 'F7(9-)'],
  ['E7(b9)', 1, 'F7(b9)'],
  ['Gø7', 2, 'Aø7'],
  ['F7M', -1, 'E7M'],
  ['Bb6/9', 2, 'C6/9'],
  ['C7(4/9)', 2, 'D7(4/9)'],
  ['F/5-', 2, 'G/5-'],
  ['Eb7/9', 2, 'F7/9'],
  ['A7alt', -1, 'Ab7alt'],
  ['C7#11', 2, 'D7#11'],
  ['G°7', 2, 'A°7'],
  ['Bb07', 2, 'C07'],
  ['Fm7M', 2, 'Gm7M'],
]

describe('Brazilian chord spelling', () => {
  for (const [written, up, moved] of BRAZILIAN) {
    test(`${written} reads as a chord and keeps its suffix`, () => {
      expect(isChordToken(written)).toBe(true)
      expect(parseChord(written)).not.toBeNull()
      expect(chordNotes(written).length).toBeGreaterThanOrEqual(3)
      expect(chordIntervals(written).length).toBeGreaterThanOrEqual(3)
      expect(generateVoicings(written).length).toBeGreaterThan(0)
      expect(transposeChord(written, up)).toBe(moved)
      expect(transposeChord(written, 12)).toBe(written)
    })
  }

  test('Fm7M keeps its minor third and takes a major seventh', () => {
    expect(chordNotes('Fm7M')).toEqual(['F', 'G#', 'C', 'E'])
    expect(chordIntervals('Fm7M')).toEqual(['R', 'b3', '5', '7'])
    expect(chordNotes('Dm(maj7)')).toEqual(['D', 'F', 'A', 'C#'])
    expect(chordNotes('Dmmaj7')).toEqual(['D', 'F', 'A', 'C#'])
  })

  test('a lyric word is still not a chord', () => {
    for (const word of ['All', 'Capo', 'Easy', 'The', 'Sun', 'Adiós']) {
      expect(isChordToken(word)).toBe(false)
    }
  })

  test(
    'every chord token in the built-in library parses, moves and has a shape',
    () => {
      // One pass over the distinct symbols: the same chord repeats across dozens of
      // charts, and shapes are the slow part to build.
      const tokens = new Set<string>()
      for (const song of JAZZ_SONGS) {
        for (const m of song.body.matchAll(/\[([^\]]+)\]/g)) tokens.add(m[1].trim())
      }
      const bad: string[] = []
      for (const token of tokens) {
        if (!isChordToken(token)) bad.push(`${token} not a chord`)
        else if (chordNotes(token).length < 2) bad.push(`${token} no notes`)
        else if (transposeChord(token, 1) === token) bad.push(`${token} no move`)
        else if (generateVoicings(token).length === 0) bad.push(`${token} no shape`)
      }
      expect(tokens.size).toBeGreaterThan(100)
      expect(bad).toEqual([])
    },
    30000,
  )

  test('the jarocho charts carry words or say why they do not', () => {
    const jarocho = JAZZ_SONGS.filter((s) => s.category === 'jarocho')
    expect(jarocho.length).toBeGreaterThanOrEqual(12)
    for (const song of jarocho) {
      if (!song.lyrics) expect(song.note ?? '').not.toBe('')
    }
    const chuchumbe = jarocho.find((s) => s.slug === 'el-chuchumbe')!
    expect(chuchumbe.lyrics).toContain('En la esquina está parado')
    expect(chuchumbe.lyrics).toContain('enseñando el chuchumbé')
  })
})
