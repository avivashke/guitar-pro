// OneNote pages come from Microsoft Graph as XHTML: every line of a note is a
// block element (<p>, <div>, <li>) and manual line breaks are <br>. Turning that
// back into plain text is what lets a notebook page become a chord sheet.

export function oneNoteHtmlToText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|tr|section)>/gi, '\n')
    .replace(/<img[^>]*alt="([^"]*)"[^>]*>/gi, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

// Graph page titles sometimes carry a "Title - Notebook - OneNote" suffix.
export function cleanOneNoteTitle(title: string, fallback = 'OneNote page'): string {
  // "Song - Notebook - OneNote": everything after the first separator is app chrome.
  const base = /OneNote/i.test(title) ? title.split(/\s+[-–—]\s+/)[0] : title
  const cleaned = base.replace(/\s+/g, ' ').trim().slice(0, 200)
  return cleaned || fallback
}

// One chord symbol, e.g. C, F#m7, Bb, C/G, Asus4. Used per token so prose that
// merely starts a sentence with "A" is not mistaken for a chord sheet.
const CHORD_TOKEN =
  /^[A-G](#|b)?(maj9|maj7|m7b5|m7|m6|m|dim7|dim|aug|sus2|sus4|add9|6|7|9|5)?(\/[A-G](#|b)?)?$/

// A page is worth importing when it actually carries lyrics or chords, not just a
// heading or a shopping list. Short pages count: a two-line chord sheet is still a
// sheet, so length alone never rejects a page.
export function looksLikeSongPage(text: string): boolean {
  const trimmed = text.trim()
  if (trimmed.length < 3) return false
  // ChordPro pages carry the chord in brackets above/inside the lyric.
  if (/\[[A-G](#|b)?[^\]]*\]/.test(trimmed)) return true
  if (/^(intro|verse|chorus|bridge|outro|pre[- ]?chorus|solo)\b/im.test(trimmed)) return true
  return trimmed.split('\n').some((line) => {
    const tokens = line
      .replace(/[|:,\[\]()]/g, ' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
    if (!tokens.length) return false
    const chords = tokens.filter((token) => CHORD_TOKEN.test(token)).length
    // Two chords on one line, or a line that is just one chord (an intro bar).
    return chords >= 2 || (tokens.length === 1 && chords === 1)
  })
}
