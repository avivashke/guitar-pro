import { expect, test } from 'bun:test'
import {
  chordSegments,
  fileExtension,
  hasLyricText,
  isChordLine,
  isSectionLabel,
  FILE_ACCEPT,
  hasReadableText,
  isChordToken,
  isImageFile,
  isSupportedFile,
  mergePages,
  normalizeChordSheet,
  normalizeChordSymbol,
  pdfItemsToText,
  snapToWordStart,
  unsupportedFileMessage,
  cleanOcrText,
  composeOcrLines,
  ocrLinesToPdfItems,
  repairChordToken,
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
  // A bare letter is a chord on a chord sheet, not a section; only annotated ones are headings.
  expect(isSectionLabel('B')).toBe(false)
  expect(isSectionLabel('B (chorus)')).toBe(true)
  expect(isSectionLabel('B2')).toBe(true)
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
  for (const name of [
    'a.pdf',
    'a.docx',
    'a.txt',
    'a.md',
    'a.html',
    'a.chordpro',
    'scan.png',
    'photo.jpg',
    'photo.jpeg',
    'shot.webp',
  ]) {
    expect(isSupportedFile(name)).toBe(true)
  }
  for (const name of ['a.doc', 'a.rtf', 'a.xlsx', 'a.gif', 'a.heic']) {
    expect(isSupportedFile(name)).toBe(false)
  }
  expect(fileExtension('Song.Final.PDF')).toBe('pdf')
  expect(isImageFile('Chord Sheet.JPG')).toBe(true)
  expect(isImageFile('sheet.pdf')).toBe(false)
  expect(FILE_ACCEPT).toContain('.png')
  expect(unsupportedFileMessage('old.doc')).toContain('.docx')
  expect(unsupportedFileMessage('scan.heic')).toContain('אינו נתמך')
  expect(unsupportedFileMessage('scan.heic')).toContain('PNG')
})

test('a page only counts as text when it carries real words', () => {
  expect(hasReadableText('[C]Mama [G]take this badge')).toBe(true)
  expect(hasReadableText('')).toBe(false)
  expect(hasReadableText('  \n 7 \n')).toBe(false)
  expect(hasReadableText('\n— 3 —\n')).toBe(false)
})

test('OCR lines become pdf items with a shared baseline', () => {
  const items = ocrLinesToPdfItems([
    {
      bbox: { x0: 40, y0: 100, x1: 260, y1: 130 },
      words: [
        { text: 'G', bbox: { x0: 40, y0: 100, x1: 60, y1: 130 }, confidence: 92 },
        { text: 'D', bbox: { x0: 240, y0: 102, x1: 260, y1: 132 }, confidence: 88 },
      ],
    },
    {
      bbox: { x0: 40, y0: 150, x1: 320, y1: 180 },
      words: [
        { text: 'Mama', bbox: { x0: 40, y0: 150, x1: 120, y1: 180 }, confidence: 90 },
        { text: 'take', bbox: { x0: 200, y0: 150, x1: 260, y1: 180 }, confidence: 90 },
      ],
    },
  ])
  expect(items).toHaveLength(4)
  // Same line, same y, so the normaliser groups them exactly.
  expect(items[0]!.transform![5]).toBe(items[1]!.transform![5])
  const text = pdfItemsToText(items)
  expect(normalizeChordSheet(text)).toBe('[G]Mama [D]take')
})

test('OCR misreadings of chord symbols are repaired, lyrics are not', () => {
  // A digit 7 is the classic OCR casualty in a chord symbol.
  expect(repairChordToken('Amy')).toBe('Am7')
  expect(repairChordToken('Gy')).toBe('G7')
  expect(repairChordToken('Cmajy,')).toBe('Cmaj7')
  expect(repairChordToken('Cmaj;')).toBe('Cmaj')
  expect(repairChordToken('F#mybs')).toBe('F#m7b5')
  expect(repairChordToken('Bb7]')).toBe('Bb7')
  // One wrong letter is enough for the symbol to be lost.
  expect(repairChordToken('Bbmgj7')).toBe('Bbmaj7')
  expect(repairChordToken('Amz')).toBe('Am7')
  expect(repairChordToken('gy')).toBe('G7')
  // ... but a word is never turned into a chord.
  expect(repairChordToken('Green')).toBe('Green')
  expect(repairChordToken('David')).toBe('David')
  // Words that happen to start with a letter are left alone.
  expect(repairChordToken('yoy')).toBe('yoy')
  expect(repairChordToken('feel')).toBe('feel')
  expect(repairChordToken('Hey')).toBe('Hey')
  expect(normalizeChordSheet('Amy   Dy\nThere is no greater love')).toBe(
    '[Am7]There [D7]is no greater love',
  )
})

test('OCR word noise is cleaned in lyrics but not on chord rows', () => {
  expect(cleanOcrText('Than what | feel for you')).toBe('Than what I feel for you')
  expect(cleanOcrText('And I wi]] always be the same')).toBe('And I will always be the same')
  expect(cleanOcrText('There is no 8reater love')).toBe('There is no greater love')
  expect(cleanOcrText('| 1 |')).toBe('| 1 |')
})

test('an OCR chord row is placed above the lyric word it was printed over', () => {
  const box = (x0: number, x1: number, y0: number, y1: number) => ({ x0, y0, x1, y1 })
  const words = (pairs: [string, number][], y: number) => ({
    bbox: box(pairs[0]![1], pairs[pairs.length - 1]![1] + 40, y, y + 30),
    words: pairs.map(([text, x]) => ({ text, confidence: 80, bbox: box(x, x + 40, y, y + 30) })),
  })
  const items = composeOcrLines([
    words([['Am7', 100], ['D7', 420]], 100),
    words([['There', 100], ['is', 200], ['no', 260], ['greater', 420], ['love', 520]], 150),
  ])
  // One item per line, the chord row padded to the lyric column.
  expect(items).toHaveLength(2)
  expect(items[0]!.str).toBe('Am7' + ' '.repeat(9) + 'D7')
  expect(items[1]!.str).toBe('There is no greater love')
  expect(normalizeChordSheet(pdfItemsToText(items))).toBe('[Am7]There is no [D7]greater love')
})

test('low-confidence OCR noise is dropped', () => {
  const items = ocrLinesToPdfItems([
    {
      bbox: { x0: 0, y0: 10, x1: 100, y1: 20 },
      words: [
        { text: 'Am', bbox: { x0: 0, y0: 10, x1: 20, y1: 20 }, confidence: 91 },
        { text: '~', bbox: { x0: 30, y0: 10, x1: 34, y1: 20 }, confidence: 5 },
      ],
    },
  ])
  expect(items.map((item) => item.str)).toEqual(['Am'])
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
  // ø and ° are kept as the chart wrote them, so a transpose shows Aø7, not Am7b5.
  expect(normalizeChordSymbol('Bø7')).toBe('Bø7')
  expect(normalizeChordSymbol('C°7')).toBe('C°7')
  expect(isChordToken('Bø7')).toBe(true)
  expect(isChordToken('C°7')).toBe(true)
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

test('bracketed section labels are never turned into chords', () => {
  expect(isSectionLabel('Verse1')).toBe(true)
  expect(isSectionLabel('Chorus 2')).toBe(true)
  expect(isSectionLabel('Pre-Chorus')).toBe(true)
  expect(chordSegments('[Verse1]').every((segment) => !segment.chord)).toBe(true)
  expect(chordSegments('[G]When you were [B]here before').map((s) => s.chord)).toEqual([
    'G',
    'B',
  ])
})
