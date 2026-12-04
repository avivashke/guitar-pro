import { expect, test } from 'bun:test'
import { parseUgResults } from '../src/shared/search'

const chunk = (opts: {
  song: string
  artist: string
  type: string
  votes: number
  rating: number
  url: string
}) =>
  `&quot;song_name&quot;:&quot;${opts.song}&quot;,&quot;artist_name&quot;:&quot;${opts.artist}&quot;,&quot;type&quot;:&quot;${opts.type}&quot;,&quot;votes&quot;:${opts.votes},&quot;rating&quot;:${opts.rating},&quot;tab_url&quot;:&quot;${opts.url}&quot;`

const HTML = `["results",${chunk({
  song: 'Let It Be',
  artist: 'The Beatles',
  type: 'Chords',
  votes: 14297,
  rating: 4.81,
  url: 'https://tabs.ultimate-guitar.com/tab/the-beatles/let-it-be-chords-1890073',
})},{${chunk({
  song: 'Let It Be',
  artist: 'The Beatles',
  type: 'Chords',
  votes: 20,
  rating: 3,
  url: 'https://tabs.ultimate-guitar.com/tab/the-beatles/let-it-be-chords-2',
})},{${chunk({
  song: 'Let It Be',
  artist: 'The Beatles',
  type: 'Tab',
  votes: 999,
  rating: 5,
  url: 'https://tabs.ultimate-guitar.com/tab/the-beatles/let-it-be-tabs-3',
})},${chunk({
  song: 'Imagine',
  artist: 'John Lennon',
  type: 'Chords',
  votes: 500,
  rating: 4.9,
  url: 'https://tabs.ultimate-guitar.com/tab/john-lennon/imagine-chords-4',
})},{${chunk({
  song: 'Let It Be',
  artist: 'The Beatles',
  type: 'Ukulele Chords',
  votes: 300,
  rating: 4.95,
  url: 'https://tabs.ultimate-guitar.com/tab/the-beatles/let-it-be-ukulele-5',
})}]`

test('only chord sheets are returned', () => {
  const results = parseUgResults(HTML)
  expect(results.map((r) => r.title)).toContain('Imagine - John Lennon')
  expect(results.some((r) => r.url.includes('tabs-3'))).toBe(false)
  expect(results.some((r) => r.url.includes('ukulele'))).toBe(false)
})

test('the best versions of a song come first', () => {
  const results = parseUgResults(HTML)
  const letItBe = results.filter((r) => r.title === 'Let It Be - The Beatles')
  expect(letItBe).toHaveLength(2)
  expect(letItBe[0].url).toContain('1890073')
  expect(letItBe[0].votes).toBe(14297)
})

test('the list is ranked by rating and votes', () => {
  const results = parseUgResults(HTML)
  expect(results).toHaveLength(3)
  expect(results[0].title).toBe('Let It Be - The Beatles')
  expect(results[0].snippet).toContain('★4.8')
  expect(results[1].title).toBe('Imagine - John Lennon')
})

test('a page without results returns nothing', () => {
  expect(parseUgResults('<html></html>')).toEqual([])
})
