import { expect, test } from 'bun:test'
import { pianoStyleFor } from '../src/shared/tempo'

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

test('a missing tempo falls back to a normal pulse', () => {
  expect(pianoStyleFor(0)).toBe('pop')
  expect(pianoStyleFor(Number.NaN)).toBe('pop')
})
