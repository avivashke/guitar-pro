import { expect, test } from 'bun:test'
import {
  chordSegments,
  fileExtension,
  hasLyricText,
  isChordLine,
  isSectionLabel,
  isChordToken,
  isSupportedFile,
  mergePages,
  normalizeChordSheet,
  normalizeChordSymbol,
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

test('dot leaders and slash repeats are read as chord lines', () => {
  expect(isChordLine('G . . . . D . . . .')).toBe(true)
  expect(isChordLine('G/// D/// Am///')).toBe(true)
  expect(normalizeChordSheet('G . . . . D . . . .\nMama take this')).toBe(
    '[G]Mama take [D]this',
  )
})

test('chords in parentheses next to the lyric become inline chords', () => {
  expect(normalizeChordSheet('(G)Mama (D)take')).toBe('[G]Mama [D]take')
  // A row of parenthesised chords above a lyric is anchored like any chord row.
  expect(normalizeChordSheet('(G)   (D)\nMama take')).toBe('[G]Mama [D]take')
})

test('jazz shorthand, unicode accidentals and degrees are canonicalised', () => {
  expect(normalizeChordSymbol('C-7')).toBe('Cm7')
  expect(normalizeChordSymbol('Cmin7')).toBe('Cm7')
  expect(normalizeChordSymbol('CΔ7')).toBe('Cmaj7')
  expect(normalizeChordSymbol('Bø7')).toBe('Bm7b5')
  expect(normalizeChordSymbol('C°7')).toBe('Cdim7')
  expect(normalizeChordSymbol('A7(♭9)')).toBe('A7b9')
  expect(normalizeChordSymbol('C(add9)')).toBe('Cadd9')
  expect(normalizeChordSymbol('G♯m7')).toBe('G#m7')
  expect(isChordToken('B♭7')).toBe(true)
  expect(isChordToken('G6/9')).toBe(true)
  expect(normalizeChordSheet('C-7   F7\nMama take')).toBe('[Cm7]Mama [F7]take')
})

test('repeat markers do not stop a chord line from being recognised', () => {
  expect(isChordLine('G D Em x2')).toBe(true)
  expect(isChordLine('Am  F  (4x)')).toBe(true)
  expect(normalizeChordSheet('G   D  x2\nMama take')).toContain('[G]Mama')
})

test('tablature staves are never mistaken for chord lines', () => {
  expect(isChordLine('e|--3--2--0--')).toBe(false)
  expect(isChordLine('|--0--2--3--')).toBe(false)
})

test('a header repeated on every page is dropped, a real chord line is kept', () => {
  const pages = [
    'Wonderwall - Oasis\nVerse 1\nG   D\nToday is gonna be\nPage 1',
    'Wonderwall - Oasis\nVerse 2\nEm  C\nAnd after all\nPage 2',
  ]
  const merged = mergePages(pages)
  expect(merged.match(/Wonderwall - Oasis/g)).toBeNull()
  const sheet = normalizeChordSheet(merged)
  expect(sheet).toContain('Verse 1')
  expect(sheet).toContain('Today is gonna be')
  expect(sheet).toContain('[Em]And')
  expect(sheet).not.toContain('Oasis')
})

test('a chorus repeated in the middle of pages is not treated as a header', () => {
  const page = (n: number) =>
    `Song header\nFiller ${n}a\nAnd after all\nYou're my wonderwall\nFiller ${n}b\n`
  const merged = mergePages([page(1), page(2), page(3)])
  expect(merged.match(/And after all/gm)).toHaveLength(3)
  expect(merged).not.toContain('Song header')
})

test('a two-column PDF page is read one column at a time', () => {
  const items = []
  for (let i = 0; i < 9; i++) {
    items.push({ str: 'left' + i, width: 30, transform: [1, 0, 0, 1, 50, 700 - i * 12] })
    items.push({ str: 'right' + i, width: 34, transform: [1, 0, 0, 1, 330, 700 - i * 12] })
  }
  const lines = pdfItemsToText(items).split('\n')
  expect(lines).toHaveLength(18)
  expect(lines.slice(0, 9).every((line) => line.startsWith('left'))).toBe(true)
  expect(lines.slice(9).every((line) => line.startsWith('right'))).toBe(true)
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
