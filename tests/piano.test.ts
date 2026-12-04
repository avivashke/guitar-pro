import { expect, test } from 'bun:test'
import { pianoVoicing } from '../src/client/audio'
import { noteIndex } from '../src/client/chords'

test('a block chord stacks its root lowest and the rest above it', () => {
  expect(pianoVoicing('C')).toEqual([48, 52, 55])
  expect(pianoVoicing('Am')).toEqual([57, 60, 64])
  expect(pianoVoicing('Bb')).toEqual([58, 62, 65])

  for (const chord of ['C', 'Am', 'Bb', 'F#m7', 'G7', 'E7b9', 'Dm7b5']) {
    const notes = pianoVoicing(chord)
    expect(notes.length).toBeGreaterThanOrEqual(3)
    // Ascending, so nothing lands above the note that follows it.
    expect([...notes].sort((a, b) => a - b)).toEqual(notes)
    const root = noteIndex(chord.replace(/^([A-G][#b]?).*$/, '$1'))
    expect(notes[0]! % 12).toBe(root % 12)
  }
})

test('jazz colour adds the ninth and drops the fifth', () => {
  // G7: G B D F -> G B F (fifth removed) + A on top.
  expect(pianoVoicing('G7', true)).toEqual([55, 59, 65, 69])
  // A triad has no seventh to colour, so it stays exactly as written.
  expect(pianoVoicing('C', true)).toEqual([48, 52, 55])
  // A chord that already names its extension keeps it and gains nothing extra.
  expect(pianoVoicing('G9', true)).toEqual([55, 59, 65, 69])
})
