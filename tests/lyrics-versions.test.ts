import { expect, test } from 'bun:test'
import { detectLyricLang, lyricLangLabel, mergeLyricVersions, sheetLyrics } from '../src/client/lyrics'

const ENGLISH_SHEET = `Capo 2

[Verse 1]
[C]Today is [G]gonna be the [Am]day
[F]That they're gonna [C]throw it back to you

[C] [G] [Am] [F]
| C | G | Am | F |
`

test('a chord sheet keeps its words and loses the chords', () => {
  const words = sheetLyrics(ENGLISH_SHEET)!
  expect(words.lang).toBe('en')
  expect(words.text).toBe("Today is gonna be the day\nThat they're gonna throw it back to you")
  expect(words.text).not.toContain('Capo')
  expect(words.text).not.toContain('Verse')
})

test('a chord-only sheet has no words of its own', () => {
  expect(sheetLyrics('| C | G | Am | F |\nC G Am F')).toBeNull()
})

test('a Hebrew sheet is recognised as Hebrew', () => {
  const words = sheetLyrics('[Am]מאז שעזבת [G]הרבה השתנה כאן\n[F]זהו זמן שיגעון')!
  expect(words.lang).toBe('he')
  expect(words.text).toContain('מאז שעזבת')
  expect(detectLyricLang(words.text)).toBe('he')
})

test('the sheet adds a button only when it is a different language', () => {
  const english = { lang: 'en', text: 'Today is gonna be the day' }
  const hebrew = { lang: 'he', text: 'מאז שעזבת הרבה השתנה כאן' }

  // Same language: the online text wins, no duplicate button.
  expect(mergeLyricVersions([english], { ...english, text: 'Today is gonna be the day!' })).toEqual([
    { lang: 'en', text: 'Today is gonna be the day', source: 'web' },
  ])

  // Different language: the sheet's words come first, then the words found online.
  expect(mergeLyricVersions([hebrew], english)).toEqual([
    { lang: 'en', text: english.text, source: 'sheet' },
    { lang: 'he', text: hebrew.text, source: 'web' },
  ])

  // Nothing online: the sheet's own words are still shown.
  expect(mergeLyricVersions([], english)).toEqual([
    { lang: 'en', text: english.text, source: 'sheet' },
  ])
})

test('language buttons are labelled for people, not with codes', () => {
  expect(lyricLangLabel('he')).toBe('עברית')
  expect(lyricLangLabel('en')).toBe('English')
})
