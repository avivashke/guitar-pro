import { expect, test } from 'bun:test'
import {
  cleanOneNoteTitle,
  looksLikeSongPage,
  oneNoteHtmlToText,
} from '../src/shared/onenote'

test('OneNote XHTML becomes one line per note line', () => {
  const html =
    '<html><head><style>p{color:red}</style></head><body>' +
    '<div><p>Am   G</p><p>Here comes the sun &amp; it&#39;s alright</p>' +
    '<p>line one<br>line two</p><script>bad()</script></div></body></html>'
  expect(oneNoteHtmlToText(html)).toBe(
    "Am   G\nHere comes the sun & it's alright\nline one\nline two",
  )
})

test('empty notes reduce to an empty string', () => {
  expect(oneNoteHtmlToText('<div><p><br></p></div>')).toBe('')
})

test('page titles lose the app suffix and keep a fallback', () => {
  expect(cleanOneNoteTitle('Wonderwall - My notebook - OneNote')).toBe('Wonderwall')
  expect(cleanOneNoteTitle('   ')).toBe('OneNote page')
})

test('only pages with chords or sections count as songs', () => {
  expect(looksLikeSongPage('Am G F C\nsome words here that are long enough to count')).toBe(true)
  expect(looksLikeSongPage('Chorus\nla la la la la la la la la la la la la la')).toBe(true)
  expect(looksLikeSongPage('shopping list\nmilk, eggs, bread')).toBe(false)
  expect(looksLikeSongPage('short')).toBe(false)
})
