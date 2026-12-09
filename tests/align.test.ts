import { expect, test } from 'bun:test'
import { lyricsWithChords } from '../src/client/align'

const CHORDS_ONLY = `C  G
Am  F
C  G
F  C`

const LYRICS = `Is this the real life
Is this just fantasy
Caught in a landslide
No escape from reality`

test('a chord-only sheet gains the words with chords above them', () => {
  const merged = lyricsWithChords(CHORDS_ONLY, LYRICS)!
  expect(merged).not.toBeNull()
  const lines = merged.split('\n')
  expect(lines).toHaveLength(4)
  // Words survive in order; chords are inline ChordPro markers.
  expect(lines.map((line) => line.replace(/\[[^\]]+\]/g, '').trim())).toEqual(
    LYRICS.split('\n'),
  )
  expect(lines[0]).toMatch(/\[C\][^[]*\[G\]/)
  expect(lines[1]).toMatch(/\[Am\][^[]*\[F\]/)
})

test('chords are placed on distinct words, not stacked in one spot', () => {
  const merged = lyricsWithChords('C G Am F', 'one two three four five six seven eight')!
  const positions = [...merged.matchAll(/\[[^\]]+\]/g)].map((m) => m.index!)
  expect(new Set(positions).size).toBe(4)
  expect(positions).toEqual([...positions].sort((a, b) => a - b))
})

test('a sheet that already contains lyrics is left alone', () => {
  const sheet = `C        G
Is this the real life
Am       F
Is this just fantasy`
  expect(lyricsWithChords(sheet, LYRICS)).toBeNull()
})

test('a bar chart keeps its bars instead of taking outside words', () => {
  const barChart = `A1
| [Dm] | [D7] | [Gm] | [Gm] |
| [C7] | [F] | [Dm] | [A7] |`
  expect(lyricsWithChords(barChart, LYRICS)).toBeNull()
})

test('nothing is merged without chords or without words', () => {
  expect(lyricsWithChords('no chords here', LYRICS)).toBeNull()
  expect(lyricsWithChords(CHORDS_ONLY, '   ')).toBeNull()
})

test('section labels in the lyrics stay as headings', () => {
  const merged = lyricsWithChords('[C] [G]', '[Verse 1]\nhello there friend')!
  const lines = merged.split('\n')
  expect(lines[0]).toBe('Verse 1')
  expect(lines[1]).toMatch(/^\[C\].*\[G\]/)
})
