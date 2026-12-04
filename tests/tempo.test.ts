import { expect, test } from 'bun:test'
import { pianoComping, pianoStyleFor } from '../src/shared/tempo'

test('slow songs get the ballad roll', () => {
  expect(pianoStyleFor(60)).toBe('ballad')
  expect(pianoStyleFor(75)).toBe('ballad')
})

test('mid tempo songs get a light pulse', () => {
  expect(pianoStyleFor(76)).toBe('pop')
  expect(pianoStyleFor(120)).toBe('pop')
  expect(pianoStyleFor(132)).toBe('pop')
})

test('fast songs get the off-beat jazz touch', () => {
  expect(pianoStyleFor(133)).toBe('jazz')
  expect(pianoStyleFor(180)).toBe('jazz')
})

test('4/4 comps the change and the middle of the bar', () => {
  const { beatsPerBar, hits } = pianoComping(120, '4/4')
  expect(beatsPerBar).toBe(4)
  expect(hits.map((hit) => hit.at)).toEqual([0, 2])
  expect(hits[0]!.level).toBeGreaterThan(hits[1]!.level)
})

test('a jazz tempo comps the Charleston, with the off-beat pushed late', () => {
  const straight = pianoComping(140, '4/4')
  expect(straight.hits.map((hit) => hit.at)).toEqual([0, 1.5, 3])
  const swung = pianoComping(140, '4/4', 'swing')
  expect(swung.hits[1]!.at).toBeGreaterThan(1.5)
  expect(swung.hits[1]!.at).toBeLessThan(1.7)
})

test('the meter changes the shape: waltz on 1 and 3, 6/8 on its two groups', () => {
  expect(pianoComping(120, '3/4').hits.map((hit) => hit.at)).toEqual([0, 2])
  const sixEight = pianoComping(120, '6/8')
  expect(sixEight.beatsPerBar).toBe(6)
  expect(sixEight.hits.map((hit) => hit.at)).toEqual([0, 3])
})

test('a slow song lets the chord ring instead of re-attacking it', () => {
  const { hits } = pianoComping(60, '4/4')
  expect(hits).toHaveLength(2)
  expect(hits[1]!.level).toBeLessThan(0.6)
})

test('a missing tempo falls back to a normal pulse', () => {
  expect(pianoStyleFor(0)).toBe('pop')
  expect(pianoStyleFor(Number.NaN)).toBe('pop')
})
