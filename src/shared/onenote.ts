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

// A page is worth importing when it actually carries lyrics or chords, not just a
// heading or a shopping list.
export function looksLikeSongPage(text: string): boolean {
  const trimmed = text.trim()
  if (trimmed.length < 40) return false
  const chordLike = /(^|\s)[A-G](#|b)?(m|maj7|m7|7|sus2|sus4|dim|aug|6|9)?(\s|$)/m
  const hasSections = /^(intro|verse|chorus|bridge|outro|pre[- ]?chorus|solo)\b/im.test(trimmed)
  return chordLike.test(trimmed) || hasSections
}
