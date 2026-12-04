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

test('the active chord follows the clock and starts before the song', () => {
  const timeline = buildTimeline('[C]one [G]two [Am]three', 120)
  expect(activeOccurrence(timeline, -50)).toBe(-1)
  expect(activeOccurrence(timeline, 0)).toBe(0)
  expect(activeOccurrence(timeline, 999)).toBe(0)
  expect(activeOccurrence(timeline, 1000)).toBe(1)
  expect(activeOccurrence(timeline, 99999)).toBe(2)
})
