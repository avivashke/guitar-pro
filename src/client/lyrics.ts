// A song can exist in more than one language: the words a chord sheet already carries,
// the words a lyrics source returns, and sometimes both. These helpers turn those
// sources into the small, ordered list the sheet shows as language buttons.

import { isChordLine, isSectionLabel } from './import'
import type { LyricVersion } from '../shared/types'

const HEBREW = /[\u0590-\u05FF]/g

/** Hebrew when most of the letters are Hebrew, English for everything else. */
export function detectLyricLang(text: string): string {
  const letters = text.replace(/[^\p{L}]/gu, '')
  if (!letters) return 'en'
  const hebrew = (text.match(HEBREW) ?? []).length
  return hebrew / letters.length >= 0.3 ? 'he' : 'en'
}

export function lyricLangLabel(lang: string): string {
  if (lang === 'he') return 'עברית'
  if (lang === 'en') return 'English'
  return lang.toUpperCase()
}

// Sheet metadata that sits on its own line and is not part of the words.
const SHEET_META = /^(capo|tuning|key|tempo|bpm|set|note|source|from|album|year|strumming|chords?)\b/i

/**
 * The words a chord sheet already has, with the chord symbols taken off. Returns null
 * for a chord-only sheet (no words of its own), which is the common case the online
 * lyrics lookup fills in.
 */
export function sheetLyrics(body: string): { text: string; lang: string } | null {
  const lines: string[] = []
  for (const raw of body.split('\n')) {
    const line = raw.trim()
    if (!line) {
      lines.push('')
      continue
    }
    if (isSectionLabel(line) || isChordLine(line)) continue
    if (/^\[[^\]]+\]$/.test(line) || SHEET_META.test(line)) continue
    const words = line
      .replace(/\[[^\]]*\]/g, '') // ChordPro inline chords: "[C]Hel[G]lo"
      .replace(/\([A-G][#b]?[^)]*\)/g, '') // a chord hint written in brackets
      .replace(/\s+/g, ' ')
      .trim()
    if (!words) continue
    if (isChordLine(words)) continue
    if ((words.match(/\p{L}{2,}/gu) ?? []).length === 0) continue
    lines.push(words)
  }
  const text = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim()
  return /[\p{L}]{3,}/u.test(text) ? { text, lang: detectLyricLang(text) } : null
}

/**
 * The versions the lyrics panel can switch between. The sheet's own words join only
 * when they add a language the lookup did not return - otherwise they are the same
 * words with the chords removed and would just be a duplicate button.
 */
export function mergeLyricVersions(
  online: LyricVersion[],
  sheet: { text: string; lang: string } | null,
): LyricVersion[] {
  const cleaned = online
    .map((version) => ({ ...version, text: version.text.trim() }))
    .filter((version) => version.text.length > 0)
  const out: LyricVersion[] = []
  const add = (version: LyricVersion) => {
    if (!version.text) return
    if (out.some((x) => x.lang === version.lang || x.text === version.text)) return
    out.push(version)
  }
  const onlineLangs = new Set(cleaned.map((version) => version.lang))
  if (sheet && (!cleaned.length || !onlineLangs.has(sheet.lang))) {
    add({ lang: sheet.lang, text: sheet.text, source: 'sheet' })
  }
  for (const version of cleaned) add({ ...version, source: version.source ?? 'web' })
  return out
}
