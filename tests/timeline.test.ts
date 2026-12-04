import { expect, test } from 'bun:test'
import { activeOccurrence, buildTimeline, totalDuration } from '../src/client/timeline'

test('every chord gets a word, a start time and a slot', () => {
  const timeline = buildTimeline('[C]Is this the [G]real life\n[Am]Is this just [F]fantasy', 120)
  expect(timeline.map((t) => t.chord)).toEqual(['C', 'G', 'Am', 'F'])
  expect(timeline.map((t) => t.startMs)).toEqual([0, 1000, 2000, 3000])
  expect(timeline.map((t) => t.word)).toEqual(['Is', 'real', 'Is', 'fantasy'])
  expect(totalDuration(timeline)).toBe(4000)
})

test('the tempo stretches the whole song', () => {
  const timeline = buildTimeline('[C]one [G]two', 60)
  expect(timeline[1].startMs).toBe(2000)
})

test('chord-only bars are timed too, in drawing order', () => {
  const timeline = buildTimeline('C  G\nAm  F', 120)
  expect(timeline.map((t) => t.chord)).toEqual(['C', 'G', 'Am', 'F'])
  expect(timeline.map((t) => t.line)).toEqual([0, 0, 1, 1])
})

test('a chord row is linked to the words on the line below it', () => {
  const timeline = buildTimeline(
    'G\nWhen you were here before\nC  Cm\nCouldn\'t look you in the eye',
    120,
  )
  expect(timeline[0]).toMatchObject({ chord: 'G', wordLine: 1, wordIndex: 0, word: 'When' })
  expect(timeline[1]).toMatchObject({ chord: 'C', wordLine: 3, wordIndex: 0 })
  expect(timeline[2]).toMatchObject({ chord: 'Cm', wordLine: 3, word: 'in' })
})

test('inline chords point at the word each one sits over', () => {
  const timeline = buildTimeline('[G]When you were [B]here before', 120)
  expect(timeline[0]).toMatchObject({ wordLine: 0, wordIndex: 0, word: 'When' })
  expect(timeline[1]).toMatchObject({ wordLine: 0, wordIndex: 3, word: 'here' })
})

test('the active chord follows the clock and starts before the song', () => {
  const timeline = buildTimeline('[C]one [G]two [Am]three', 120)
  expect(activeOccurrence(timeline, -50)).toBe(-1)
  expect(activeOccurrence(timeline, 0)).toBe(0)
  expect(activeOccurrence(timeline, 999)).toBe(0)
  expect(activeOccurrence(timeline, 1000)).toBe(1)
  expect(activeOccurrence(timeline, 99999)).toBe(2)
})

test('a bracketed section label adds no chord to the timeline', () => {
  const timeline = buildTimeline('[Verse1]\nG\nWhen you were here before\n[Chorus]\nG  B', 120)
  expect(timeline.map((t) => t.chord)).toEqual(['G', 'G', 'B'])
  expect(timeline[0].wordLine).toBe(2)
})

test('tab metadata (Capo lines, Set numbers, notes, source URLs) is never a lyric line', () => {
  const sheet = [
    'G',
    'When you were here before',
    'B',
    "couldn't look you in the eye",
    'Capo II',
    'C  G',
    'I wish I was special',
  ].join('\n')
  const timeline = buildTimeline(sheet, 120)
  expect(timeline.map((t) => t.chord)).toEqual(['G', 'B', 'C', 'G'])
  // The row after "Capo II" sings over the lyric below it, not over the capo note.
  expect(timeline[2]).toMatchObject({ wordLine: 6, word: 'I' })
  expect(timeline.every((t) => !/^capo$/i.test(t.word) && t.word !== 'Set8')).toBe(true)
  // A playing instruction in the body of the tab is not a lyric either.
  const instructed = buildTimeline(
    ['G', 'When you were here before', 'Capo 7 or transpose -5 for original key.', 'C', 'I wish I was special'].join('\n'),
    120,
  )
  expect(instructed[1]).toMatchObject({ wordLine: 4, word: 'I' })
})

test('an "Alternates" block is reference fingering, not part of the song', () => {
  const sheet = ['G', 'When you were here before', 'B', "couldn't look you in the eye", '** Alternates:', 'Capo II', 'G  F', 'G  D'].join('\n')
  const timeline = buildTimeline(sheet, 120)
  expect(timeline.map((t) => t.chord)).toEqual(['G', 'B'])
  expect(totalDuration(timeline)).toBe(2000)
})

test('a row holding a single A-D chord is a chord, not a section heading', () => {
  const timeline = buildTimeline(['C', 'When you were here', 'D', 'I wish I was special'].join('\n'), 120)
  expect(timeline.map((t) => t.chord)).toEqual(['C', 'D'])
  expect(timeline[1]).toMatchObject({ wordLine: 3, word: 'I' })
})
