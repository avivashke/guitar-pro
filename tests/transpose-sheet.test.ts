import { expect, test } from 'bun:test'
import { transposeChord, transposeSheet } from '../src/client/chords'

test('a plain-text chord line is transposed', () => {
  expect(transposeSheet('Gm7  C7  Fmaj7', 2)).toBe('Am7  D7  Gmaj7')
})

test('bar lines and repeat marks keep their place', () => {
  // Up a semitone from G is Ab, the way a chart writes it, not G#.
  expect(transposeSheet('| G7 | C7 | (4x)', 1)).toBe('| Ab7 | Db7 | (4x)')
  expect(transposeSheet('Dm7 | G7 | Cmaj7 | Cmaj7', -2)).toBe('Cm7 | F7 | Bbmaj7 | Bbmaj7')
})

test('slashes and flats survive the move', () => {
  expect(transposeChord('Bb', 2)).toBe('C')
  expect(transposeSheet('Bb/D  Eb  F', -2)).toBe('Ab/C  Db  Eb')
})

test('chordpro brackets move and the words stay', () => {
  expect(transposeSheet('[Am]Hello [C]world', 2)).toBe('[Bm]Hello [D]world')
  expect(transposeSheet('[Verse 1]', 2)).toBe('[Verse 1]')
})

test('lyrics, headings and tab metadata are never touched', () => {
  const body = [
    'Verse 1',
    'A man is born and the words stay',
    'Capo II',
    'G                       D',
    'I am the eggman',
  ].join('\n')
  expect(transposeSheet(body, 3)).toBe(
    ['Verse 1', 'A man is born and the words stay', 'Capo II', 'Bb                       F', 'I am the eggman'].join(
      '\n',
    ),
  )
})

test('a capo shift is the same transpose in the other direction', () => {
  // Capo 2 on a song written in C: the shapes are fingered two semitones lower.
  expect(transposeSheet('C  G  Am  F', -2)).toBe('Bb  F  Gm  Eb')
})

test('zero semitones changes nothing at all', () => {
  const body = '[Am]one\nG  D\ntext'
  expect(transposeSheet(body, 0)).toBe(body)
})
