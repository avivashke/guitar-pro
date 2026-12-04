import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import {
  isOneNoteExportHtml,
  isOneNotePackage,
  oneNoteExportPages,
  oneNotePackageMessage,
} from '../src/shared/onenote-export'
import {
  oneNotePageToSheet,
  songsFromOneNoteHtml,
  spreadBunchedChordRows,
} from '../src/client/onenote-import'

const fixture = readFileSync(join(import.meta.dir, 'fixtures/onenote/songs.html'), 'utf8')

describe('OneNote HTML export', () => {
  test('one section file splits into its pages, one note line per line', () => {
    const pages = oneNoteExportPages(fixture, { filePath: 'songs.html' })
    expect(pages.map((page) => page.title)).toEqual([
      'Wonderwall',
      'בלוז כנעני',
      'Practice plan',
    ])
    // The notebook comes from the export's own title, in Hebrew.
    expect(pages.every((page) => page.notebook === 'גיטרה שלי')).toBe(true)

    const wonderwall = pages[0]
    const lines = wonderwall.text.split('\n')
    // Chords keep their padded row, each lyric its own line, nothing flattened.
    expect(lines[0]).toBe('Artist: Oasis — capo 2')
    expect(lines.some((line) => /^Em7\s+G\s+Dsus4\s+A7sus4$/.test(line))).toBe(true)
    expect(lines).toContain(
      "Today is gonna be the day that they're gonna throw it back to you",
    )
    // Table cells are lines of their own and the link keeps its words, not its href.
    expect(lines).toContain('Bridge chords')
    expect(lines.some((line) => line.includes('Strum D-DU-UDU, see strumming guide'))).toBe(
      true,
    )
    expect(wonderwall.text).not.toMatch(/<\/?(p|div|td|a)\b/i)
    expect(wonderwall.text).not.toMatch(/&(nbsp|mdash|amp);/)
  })

  test('the export is recognised, and a .one file is refused with instructions', () => {
    expect(isOneNoteExportHtml(fixture)).toBe(true)
    const onestore = new Uint8Array([
      0xe4, 0x52, 0x5c, 0x7b, 0x8c, 0xd8, 0xa7, 0x4d, 0xae, 0xb2, 0x93, 0x52, 0x6f, 0xdf, 0x39,
      0x93,
    ])
    expect(isOneNotePackage(onestore)).toBe(true)
    expect(isOneNotePackage(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]))).toBe(false)
    expect(oneNotePackageMessage('שירים.one')).toContain('File > Export')
    expect(oneNotePackageMessage('שירים.one')).toContain('שירים.one')
  })
})

describe('OneNote page → song', () => {
  test('chords land above their words, including F#m7, C/G, Bb and N.C.', () => {
    const songs = songsFromOneNoteHtml(fixture, { filePath: 'songs.html' })
    // The practice plan has no chords, so it is not a song.
    expect(songs.map((song) => song.title)).toEqual(['Wonderwall', 'בלוז כנעני'])

    const wonderwall = songs[0]
    expect(wonderwall.chords).toBeGreaterThan(4)
    // Each chord sits inside the lyric line, right before the word it belongs to.
    expect(wonderwall.body).toMatch(/\[Em7\]Today is \[G\]gonna be the/)
    expect(wonderwall.body).not.toMatch(/\nEm7 +G +Dsus4/)
    expect(wonderwall.body).toContain('[F#m7]')
    expect(wonderwall.body).toContain('[C/G]')
    expect(wonderwall.body).toContain('[Bb]')
    expect(wonderwall.body).toContain('[N.C.]')
    // A chord is anchored before a word, never stranded on a line of its own.
    expect(wonderwall.body).not.toMatch(/^\[[^\]]+\]$/m)
    expect(wonderwall.body).not.toMatch(/<|&nbsp;/)
  })

  test('a chord row typed without padding is spread over the words below it', () => {
    const spread = spreadBunchedChordRows(['Am E7 Am E7', 'אני הולך בדרך ארוכה ושותק'])
    const columns = [...spread[0].matchAll(/[A-G][#b]?[a-z0-9]*/g)].map((match) => match.index!)
    expect(columns.length).toBe(4)
    expect(columns[3]).toBeGreaterThan(columns[0])

    const sheet = oneNotePageToSheet('Am E7 Am E7\nאני הולך בדרך ארוכה ושותק')
    expect(sheet).toMatch(/\[Am\]אני/)
    expect(sheet).toMatch(/[^\]]\[E7\]/) // a word comes before the second chord
  })

  test('the same page imported twice is the same song, not a copy', () => {
    const first = songsFromOneNoteHtml(fixture, { filePath: 'songs.html' })
    const second = songsFromOneNoteHtml(fixture, { filePath: 'songs.html' })
    expect(second.map((song) => song.sourceKey)).toEqual(first.map((song) => song.sourceKey))
    expect(second.map((song) => song.body)).toEqual(first.map((song) => song.body))
    // Notebook + page title is the identity, so it survives a different file name.
    expect(first[0].sourceKey).toBe('גיטרה שלי::wonderwall')
  })
})
