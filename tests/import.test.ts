import { expect, test } from 'bun:test'
import {
  chordSegments,
  fileExtension,
  hasLyricText,
  isChordLine,
  isSectionLabel,
  isSupportedFile,
  normalizeChordSheet,
  pdfItemsToText,
  snapToWordStart,
  unsupportedFileMessage,
} from '../src/client/import'

test('a chord line is folded into the lyric line under it', () => {
  const raw = 'G    D    Am\nMama take this badge'
  expect(normalizeChordSheet(raw)).toBe('[G]Mama [D]take [Am]this badge')
})

test('chordpro and ultimate-guitar markup both become inline chords', () => {
  const raw = '[ch]C[/ch]Hello [ch]G[/ch]world\n[tab]Am   F\nmore lyrics here[/tab]'
  expect(normalizeChordSheet(raw)).toBe('[C]Hello [G]world\n[Am]more [F]lyrics here')
})

test('page noise, CRLF and non-breaking spaces are removed', () => {
  const raw = 'Intro\r\nC\u00a0\u00a0\u00a0\u00a0G\r\nPage 2 of 9\r\n12\r\nMama take\r\n\r\n\r\n\r\nEnd'
  expect(normalizeChordSheet(raw)).toBe('Intro\n[C]Mama [G]take\n\nEnd')
})

test('section labels survive and are not swallowed by a chord line', () => {
  expect(isSectionLabel('Verse 2')).toBe(true)
  expect(isSectionLabel('B')).toBe(true)
  expect(isSectionLabel('Mama take this')).toBe(false)
  const raw = 'Am\nVerse 1\nC\nMama'
  expect(normalizeChordSheet(raw)).toBe('Am\nVerse 1\n[C]Mama')
})

test('chord detection accepts real jazz symbols and rejects lyric lines', () => {
  for (const line of [
    'Cmaj7  A7b9',
    'Bm7b5 | E7',
    'Dm7/C#',
    'F#dim7 G/B',
    'Csus4',
    'Em7 G Dsus4 A7sus4',
    'Csus2',
  ]) {
    expect(isChordLine(line)).toBe(true)
  }
  for (const line of [
    'Mama take this badge',
    'I can not use it anymore',
    'A1',
    'A2',
    '',
  ]) {
    expect(isChordLine(line)).toBe(false)
  }
})

test('numbered section labels in brackets become plain labels', () => {
  const raw = '[Verse 1]\n[ch]C[/ch]Hello\n[Chorus 2]\n[ch]G[/ch]Bye'
  expect(normalizeChordSheet(raw)).toBe('Verse 1\n[C]Hello\nChorus 2\n[G]Bye')
})

test('a sus chord line is folded into the lyric under it', () => {
  const raw = 'Em7   G    Dsus4   A7sus4\nAnd after all you are my wonderwall'
  const out = normalizeChordSheet(raw)
  expect(out.startsWith('[Em7]')).toBe(true)
  expect(out).toContain('[Dsus4]')
  expect(out).toContain('[A7sus4]')
  expect(out).toContain('wonderwall')
})

test('a chord is anchored to the text that follows it', () => {
  expect(chordSegments('[G]Mama, take [D]this badge')).toEqual([
    { chord: 'G', text: 'Mama, take ' },
    { chord: 'D', text: 'this badge' },
  ])
})

test('double spaces inside a lyric are squeezed so the anchor still matches', () => {
  expect(chordSegments('[G]Mama,  take  [D]this')[0]).toEqual({
    chord: 'G',
    text: 'Mama, take ',
  })
})

test('bar lines and intro riffs are not treated as lyrics', () => {
  expect(hasLyricText(chordSegments('| [C] | [G] |'))).toBe(false)
  expect(hasLyricText(chordSegments('[C]Mama [G]take'))).toBe(true)
})

test('a chord column inside a word moves back to the word start', () => {
  expect(snapToWordStart('Mama take', 7)).toBe(5)
  expect(snapToWordStart('Mama take', 5)).toBe(5)
  expect(snapToWordStart('Mama take', 0)).toBe(0)
  expect(normalizeChordSheet('G      D\nMama take')).toBe('[G]Mama [D]take')
})

test('only formats the parser understands are offered', () => {
  for (const name of ['a.pdf', 'a.docx', 'a.txt', 'a.md', 'a.html', 'a.chordpro']) {
    expect(isSupportedFile(name)).toBe(true)
  }
  for (const name of ['a.doc', 'a.rtf', 'a.png', 'a.xlsx']) {
    expect(isSupportedFile(name)).toBe(false)
  }
  expect(fileExtension('Song.Final.PDF')).toBe('pdf')
  expect(unsupportedFileMessage('old.doc')).toContain('.docx')
  expect(unsupportedFileMessage('scan.png')).toContain('אינו נתמך')
  expect(unsupportedFileMessage('scan.png')).toContain('png')
})

test('pdf items are regrouped into lines by baseline and column gap', () => {
  const items = [
    { str: 'G', width: 7, transform: [1, 0, 0, 1, 72, 700] },
    { str: 'D', width: 7, transform: [1, 0, 0, 1, 200, 700] },
    { str: 'Mama', width: 28, transform: [1, 0, 0, 1, 72, 688] },
    { str: 'take', width: 21, transform: [1, 0, 0, 1, 112, 688] },
  ]
  const text = pdfItemsToText(items)
  const [chordLine, lyricLine] = text.split('\n')
  expect(chordLine!.startsWith('G')).toBe(true)
  expect(chordLine!).toContain('D')
  expect(chordLine!.indexOf('D')).toBeGreaterThan(10)
  expect(lyricLine).toBe('Mama  take')
})

test('normalising an already clean sheet changes nothing', () => {
  const sheet = 'A1\n| [Fmaj7] | [Fm6] |\n\nVerse 1\n[C]Mama [G]take this'
  expect(normalizeChordSheet(sheet)).toBe(sheet)
  expect(normalizeChordSheet(normalizeChordSheet(sheet))).toBe(sheet)
})
