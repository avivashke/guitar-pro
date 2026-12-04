import { expect, test } from 'bun:test'
import { pickBestSheets, scoreSheet } from '../src/client/pick'

const FULL_SHEET = `[Verse 1]
[C]Is this the real [G]life, is this just [Am]fantasy
[F]Caught in a land[C]slide, no escape from [G]reality

[Chorus]
[C]Any way the [G]wind blows, [Am]doesn't really [F]matter to me
[C]To me [G]`

const RIFF_PAGE = `C  G  Am  F
Tuning: E A D G B E`

test('a full sheet beats a riff page', () => {
  const full = scoreSheet(FULL_SHEET)
  const riff = scoreSheet(RIFF_PAGE)
  expect(full.total).toBeGreaterThan(riff.total)
  expect(full.lyricLines).toBeGreaterThan(0)
  expect(full.sections).toBe(2)
})

test('navigation junk lowers the score', () => {
  const clean = scoreSheet(FULL_SHEET)
  const noisy = scoreSheet(`${FULL_SHEET}\nUltimate Guitar\nTuning: E A D G B E\nPrint`)
  expect(noisy.total).toBeLessThan(clean.total)
})

test('the fullest candidate wins and every candidate is ranked', () => {
  const picked = pickBestSheets([
    { url: 'https://example.com/riff', text: RIFF_PAGE },
    { url: 'https://example.com/full', text: FULL_SHEET },
    { url: 'https://example.com/empty', text: '   ' },
  ])!
  expect(picked.best.url).toBe('https://example.com/full')
  expect(picked.ranked).toHaveLength(2)
  expect(picked.ranked[0].score.total).toBeGreaterThanOrEqual(picked.ranked[1].score.total)
})

test('a query keeps a longer mashup from outranking the real song', () => {
  const mashup = `${FULL_SHEET}\n\n[Bridge]\n[D]Hate to give the [F#]satisfaction asking how you are [G]doing now\n[Gm]How is the castle built off [D]people you pretend to [F#]care about\n[G]Just what you [Gm]wanted\n[D]Just what you [F#]wanted, [G]oh-oh [Gm]oh`
  const candidates = [
    { url: 'https://example.com/creep', title: 'Creep - Radiohead', text: FULL_SHEET },
    {
      url: 'https://example.com/mashup',
      title: 'Olivia Rodrigo - Vampire - Radiohead - Creep - Misc Mashups',
      text: mashup,
    },
  ]
  // Without a query the longest sheet wins...
  expect(pickBestSheets(candidates)!.best.url).toBe('https://example.com/mashup')
  // ...but the searched song wins when the query names it.
  expect(pickBestSheets(candidates, 'creep radiohead')!.best.url).toBe(
    'https://example.com/creep',
  )
})

test('nothing readable means no pick', () => {
  expect(pickBestSheets([])).toBeNull()
  expect(pickBestSheets([{ url: 'x', text: 'short' }])).toBeNull()
})
