import {
  useEffect,
  useMemo,
  useState,
  useRef,
  type FocusEvent as ReactFocusEvent,
  type MouseEvent as ReactMouseEvent,
} from 'react'
import { AccessibilityWidget } from './AccessibilityWidget'
import {
  LegalComplianceModal,
  PrivacyStorageBanner,
  hasYoutubeConsent,
  saveYoutubeConsent,
  type LegalTab,
} from './LegalCompliance'
import { createRoot } from 'react-dom/client'
if (typeof (Uint8Array.prototype as any).toHex !== 'function') {
  (Uint8Array.prototype as any).toHex = function (this: Uint8Array): string {
    let s = ''
    for (let i = 0; i < this.length; i++) s += this[i].toString(16).padStart(2, '0')
    return s
  }
}
import * as pdfjsLib from 'pdfjs-dist'
import mammoth from 'mammoth'
import {
  parseChord, chordNotes, chordIntervals, chordTheory, generateVoicings,
  extractChords, chordSequence, transposeChord, transposeSheet, COMMON_PROGRESSIONS,
  noteAtString, noteIndex, chordToneLabels, ChordVoicing,
} from './chords'
import type { LyricVersion, Song, Session } from '../shared/types'
import { lyricLangLabel, mergeLyricVersions, sheetLyrics } from './lyrics'
import { detectPitch, noteForFrequency } from '../shared/pitch'
import { lyricsWithChords } from './align'
import { activeOccurrence, buildTimeline, totalDuration, wordsOf } from './timeline'
import { pickBestSheets } from './pick'
import { pianoStyleFor, type PianoStyle } from '../shared/tempo'
import {
  ISRAELI_CATEGORIES,
  ISRAELI_SONGS,
  type IsraeliCategory,
  type IsraeliSong,
} from './israeli'
import {
  playChord,
  playChordPattern,
  playMetronomeTick,
  playPianoPattern,
  readLiveMeter,
  recordLive,
  renderLevels,
  renderProgression,
} from './audio'
import { JAZZ_SONGS, JAZZ_CATEGORIES, type JazzCategory } from './jazz'
import {
  normalizeChordSheet,
  pdfItemsToText,
  isSectionLabel,
  isChordLine,
  isChordToken,
  chordLineTokens,
  chordSegments,
  hasLyricText,
  htmlToText,
  isSupportedFile,
  isImageFile,
  hasReadableText,
  cleanOcrText,
  unsupportedFileMessage,
  mergePages,
  FILE_ACCEPT,
} from './import'
import { OneNoteImportPanel } from './OneNoteImport'
import { request } from './api'
import './style.css'

try {
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href
} catch {}


// ---------- Lyrics lookup ----------
// Chord-sheet titles arrive in several shapes ("Song - Artist" from search,
// "SONG CHORDS by Artist" from a tab page). Pull out a title/artist pair that the
// lyrics lookup can use.
function parseLyricQuery(raw: string): { title: string; artist: string } {
  const cleanTitle = (t: string) =>
    t
      .replace(/\s*[\(\[](?:feat\.?|ft\.?|with)[^\)\]]*[\)\]]/gi, '')
      .replace(/\s*-\s*(?:remaster(?:ed)?|live|acoustic|demo|radio edit)\b.*$/i, '')
      .replace(/\s{2,}/g, ' ')
      .trim()
  const t = raw.replace(/\s*@\s*Ultimate-Guitar\.Com\s*$/i, '').trim()
  const by = t.match(/^(.*?)\s+(?:ALBUM\s+)?(?:CHORDS?|TABS?|BASS|UKULELE)\s+by\s+(.+)$/i)
  if (by) return { title: cleanTitle(by[1]), artist: by[2].trim() }
  const dash = t.match(/^(.*?)\s+-\s+(.+)$/)
  if (dash) return { title: cleanTitle(dash[1]), artist: dash[2].trim() }
  return { title: cleanTitle(t), artist: '' }
}

const LYRICS_CACHE_PREFIX = 'gp:lyrics:v1:'

function lyricsCacheKey(title: string, who: string): string {
  return LYRICS_CACHE_PREFIX + title.toLowerCase().trim() + '::' + who.toLowerCase().trim()
}

function isStaleCachedLyrics(title: string, versions: LyricVersion[]): boolean {
  if (!versions.length) return false
  const t = title.toLowerCase().replace(/[^a-z0-9]/g, '')
  if (t !== 'allthethingsyouare') return false
  const text = versions.map((v) => v.text).join('\n').toLowerCase()
  return text.includes('lonely walks in the park') || text.includes('every little thing i do')
}

async function loadLyrics(rawTitle: string, artist = ''): Promise<LyricVersion[]> {
  const parsed = parseLyricQuery(rawTitle)
  const title = parsed.title
  const who = artist || parsed.artist
  if (!title) return []
  const key = lyricsCacheKey(title, who)
  // Serve previously fetched words from local storage so a song does not hit the
  // network on every open.
  try {
    const cached = localStorage.getItem(key)
    if (cached) {
      const parsedVersions = JSON.parse(cached) as LyricVersion[]
      if (Array.isArray(parsedVersions) && parsedVersions.length && !isStaleCachedLyrics(title, parsedVersions)) {
        return parsedVersions.filter(
          (version) => version && typeof version.text === 'string' && version.text.trim(),
        )
      }
      if (isStaleCachedLyrics(title, parsedVersions)) localStorage.removeItem(key)
    }
  } catch {
    // Ignore corrupt cache entries and fall through to the network.
  }
  try {
    const r = await request<{ versions?: LyricVersion[]; lyrics?: LyricVersion | null }>(
      `/api/lyrics?title=${encodeURIComponent(title)}&artist=${encodeURIComponent(who)}`,
    )
    const versions = (r.versions ?? (r.lyrics ? [r.lyrics] : [])).filter(
      (version) => version && typeof version.text === 'string' && version.text.trim(),
    )
    if (versions.length) {
      try {
        localStorage.setItem(key, JSON.stringify(versions))
      } catch {
        // Storage may be full or unavailable; the words still show this session.
      }
    }
    return versions
  } catch {
    return []
  }
}

// Standard tuning string names, low to high, used by the diagrams and the modal.
const STRING_NAMES = ['E', 'A', 'D', 'G', 'B', 'e']
const STRING_NAMES_LONG = ['low E', 'A', 'D', 'G', 'B', 'high e']

// ---------- Chord diagram SVG ----------
// Printed-chart style card: note-name chips on the fretboard, interval labels on the
// right of each row, light dots for the other chord tones, muted "×", red finger numbers.
function ChordDiagram({ voicing, name }: { voicing?: ChordVoicing; name: string }) {
  // Unknown or unparseable chords have no shape: show a readable placeholder
  // instead of an empty or broken fretboard.
  if (!voicing || !Array.isArray(voicing.frets) || voicing.frets.length === 0) {
    return (
      <svg className="chord-diagram" viewBox="0 0 226 120" role="img" aria-label={`${name}: no fingering available`}>
        <rect x={0.5} y={0.5} width={225} height={119} rx={14} fill="#f7f4ec" stroke="#e4ddcd" />
        <text x={113} y={56} textAnchor="middle" fontSize={14} fontWeight={700} fill="#4f4a3f">{name}</text>
        <text x={113} y={78} textAnchor="middle" fontSize={10.5} fill="#8d8779">no fingering available</text>
      </svg>
    )
  }
  const frets = Array.from({ length: 6 }, (_, i) => voicing.frets[i] ?? 'x')
  const baseFret = voicing.baseFret || 1
  const startFret = baseFret > 1 ? baseFret : 1
  const numFrets = 5
  const w = 226, h = 248
  const left = 30, top = 56
  const stringSpacing = 23
  const fretSpacing = 26
  const boardW = stringSpacing * 5
  const boardH = fretSpacing * numFrets
  const labelX = left + boardW + 13
  const toneLabels = chordToneLabels(name)

  const rowLabels: string[][] = Array.from({ length: numFrets }, () => [])
  type Cell = { i: number; fret: number; x: number; y: number; note: string; finger: number | null }
  const cells: Cell[] = []
  frets.forEach((f, i) => {
    if (f === 'x' || f === 0) return
    const fret = f as number
    const rel = fret - startFret + 1
    if (rel < 1 || rel > numFrets) return
    const note = noteAtString(i, fret)
    const label = toneLabels.get(noteIndex(note))
    if (label && !rowLabels[rel - 1].includes(label)) rowLabels[rel - 1].push(label)
    cells.push({ i, fret, x: left + i * stringSpacing, y: top + (rel - 0.5) * fretSpacing, note, finger: voicing.fingers?.[i] ?? null })
  })

  const bars = (voicing.barres || []).filter((b) => b.fret - startFret + 1 >= 1 && b.fret - startFret + 1 <= numFrets)
  const barred = new Set<string>()
  for (const b of bars) for (let i = b.from; i <= b.to; i++) barred.add(`${i}:${b.fret}`)

  // Other chord tones inside the shown frets on the strings this shape mutes.
  const extras: { x: number; y: number; note: string }[] = []
  for (let i = 0; i < 6 && extras.length < 3; i++) {
    if (frets[i] !== 'x') continue
    for (let fret = startFret; fret < startFret + numFrets; fret++) {
      const note = noteAtString(i, fret)
      if (!toneLabels.has(noteIndex(note))) continue
      extras.push({ x: left + i * stringSpacing, y: top + (fret - startFret + 0.5) * fretSpacing, note })
      break
    }
  }

  return (
    <svg
      className="chord-diagram"
      viewBox={`0 0 ${w} ${h}`}
      role="img"
      aria-label={`${name} chord diagram${startFret > 1 ? ` at fret ${startFret}` : ', open position'}`}
    >
      <title>{`${name}${startFret > 1 ? ` · fret ${startFret}` : ''}`}</title>
      <rect x={0.5} y={0.5} width={w - 1} height={h - 1} rx={14} fill="#f7f4ec" stroke="#e4ddcd" />
      {/* nut for open position */}
      {startFret === 1 && (
        <rect x={left - 1} y={top - 5} width={boardW + 2} height={5} rx={2} fill="#2b332d" />
      )}
      {/* the fret the position starts on, on the left margin of the first row */}
      <text
        x={left - 9}
        y={top + fretSpacing / 2 + 3.5}
        fontSize={10}
        fontWeight={600}
        textAnchor="end"
        fill={startFret === 1 ? '#7c776c' : '#4f4a3f'}
      >{startFret}fr</text>
      {/* frets */}
      {Array.from({ length: numFrets + 1 }).map((_, i) => (
        <line
          key={'f' + i}
          x1={left} y1={top + i * fretSpacing}
          x2={left + boardW} y2={top + i * fretSpacing}
          stroke="#c9c2b2" strokeWidth={i === 0 && startFret === 1 ? 0 : 1.4}
        />
      ))}
      {/* strings, thinner on the high side */}
      {Array.from({ length: 6 }).map((_, i) => (
        <line
          key={'s' + i}
          x1={left + i * stringSpacing} y1={top}
          x2={left + i * stringSpacing} y2={top + boardH}
          stroke="#9a9488" strokeWidth={1.7 - i * 0.14}
        />
      ))}
      {/* interval labels next to each row (capped so a dense chord cannot overflow the card) */}
      {rowLabels.map((labels, r) => {
        if (!labels.length) return null
        const text = labels.slice(0, 2).join(' · ')
        return (
          <text key={'l' + r} x={labelX} y={top + (r + 0.5) * fretSpacing + 3.5} fontSize={text.length > 9 ? 9 : 10.5} fill="#6b665c">{text}</text>
        )
      })}
      {/* open / muted markers */}
      {frets.map((f: number | 'x', i: number) => {
        const x = left + i * stringSpacing
        if (f === 'x') return (
          <g key={'m' + i}>
            <line x1={x - 5} y1={top - 20} x2={x + 5} y2={top - 10} stroke="#b3452f" strokeWidth={2.2} strokeLinecap="round" />
            <line x1={x - 5} y1={top - 10} x2={x + 5} y2={top - 20} stroke="#b3452f" strokeWidth={2.2} strokeLinecap="round" />
          </g>
        )
        if (f === 0) return <circle key={'o' + i} cx={x} cy={top - 15} r={4.5} fill="none" stroke="#8d8779" strokeWidth={1.6} />
        return null
      })}
      {/* other chord tones */}
      {extras.map((d, idx) => (
        <circle key={'e' + idx} cx={d.x} cy={d.y} r={5} fill="#d9d3c5"><title>{d.note}</title></circle>
      ))}
      {/* barres */}
      {bars.map((b, idx) => {
        const rel = b.fret - startFret + 1
        const y = top + (rel - 0.5) * fretSpacing
        const x1 = left + b.from * stringSpacing
        const x2 = left + b.to * stringSpacing
        // The "8fr" label sits just left of the board, so a barre that starts on the
        // low E string only overhangs a little there instead of covering the label.
        const leftOver = b.from === 0 ? 4 : 9.5
        return (
          <g key={'b' + idx}>
            <rect x={x1 - leftOver} y={y - 9.5} width={x2 - x1 + leftOver + 9.5} height={19} rx={8} fill="#2b332d" />
            {/* only the strings the finger actually presses at the barre fret get a note
                name; strings fretted higher inside the span keep their own chip */}
            {Array.from({ length: b.to - b.from + 1 }).map((_, k) => {
              const i = b.from + k
              if (frets[i] !== b.fret) return null
              const x = left + i * stringSpacing
              return <text key={k} x={x} y={y + 3} fontSize={8.5} fontWeight={700} textAnchor="middle" fill="#f7f4ec">{noteAtString(i, b.fret)}</text>
            })}
          </g>
        )
      })}
      {/* note chips */}
      {cells.map((c) => {
        if (barred.has(`${c.i}:${c.fret}`)) return null
        return (
          <g key={'n' + c.i}>
            <rect x={c.x - 9.5} y={c.y - 9.5} width={19} height={19} rx={7.5} fill="#2b332d" />
            <text x={c.x} y={c.y + 3.2} fontSize={9} fontWeight={700} textAnchor="middle" fill="#f7f4ec">{c.note}</text>
          </g>
        )
      })}
      {/* finger numbers */}
      {cells.map((c) => c.finger ? (
        <text key={'g' + c.i} x={c.x} y={top + boardH + 17} fontSize={9.5} fontWeight={600} textAnchor="middle" fill="#b3452f">{c.finger}</text>
      ) : null)}
      {/* string names: red and struck through when the string is muted, so it is
          unambiguous which strings sound and which are blocked */}
      {STRING_NAMES.map((label, i) => {
        const x = left + i * stringSpacing
        const mutedString = frets[i] === 'x'
        return (
          <g key={'sn' + i}>
            <text x={x} y={top + boardH + 33} fontSize={9} fontWeight={mutedString ? 700 : 500} textAnchor="middle" fill={mutedString ? '#b3452f' : '#7c776c'}>{label}</text>
            {mutedString && (
              <line x1={x - 6} y1={top + boardH + 30} x2={x + 6} y2={top + boardH + 30} stroke="#b3452f" strokeWidth={1.4} strokeLinecap="round" />
            )}
          </g>
        )
      })}
      <text x={w / 2} y={h - 8} fontSize={9.5} textAnchor="middle" fill="#8d8779">
        ○ open · ● fretted · × muted
      </text>
    </svg>
  )
}

// ---------- Pinned chord shape ----------
// A compact fretboard for the "show this shape above the chord" mode. It is drawn at
// its own small size rather than scaling the full card down: shrunk to 64px the card's
// 9px note names and string legend would be unreadable, while this keeps the grid,
// the muted/open marks and the position label legible above a line of lyrics.
function MiniChordDiagram({ voicing, name }: { voicing: ChordVoicing; name: string }) {
  // Narrow enough that two shapes pinned over neighbouring chords keep a gap
  // (chords on a busy line sit ~59px apart), wide enough for a 38px fretboard.
  const w = 58, h = 72
  const left = 16, top = 20
  const stringSpacing = 7.6
  const fretSpacing = 9.2
  const numFrets = 5
  const boardW = stringSpacing * 5
  const boardH = fretSpacing * numFrets
  const frets = Array.from({ length: 6 }, (_, i) => voicing.frets[i] ?? 'x')
  const baseFret = voicing.baseFret || 1
  const startFret = baseFret > 1 ? baseFret : 1
  const bars = (voicing.barres || []).filter(
    (b) => b.fret - startFret + 1 >= 1 && b.fret - startFret + 1 <= numFrets,
  )
  const barred = new Set<string>()
  for (const b of bars) for (let i = b.from; i <= b.to; i++) barred.add(`${i}:${b.fret}`)

  return (
    <svg
      className="chord-mini"
      viewBox={`0 0 ${w} ${h}`}
      width={w}
      height={h}
      role="img"
      aria-label={`${name} chord shape at fret ${startFret}${startFret === 1 ? ', open position' : ''}`}
    >
      <rect x={0.5} y={0.5} width={w - 1} height={h - 1} rx={7} fill="#f7f4ec" stroke="#e4ddcd" />
      {startFret === 1 && (
        <rect x={left - 1} y={top - 3.5} width={boardW + 2} height={3.5} rx={1.5} fill="#2b332d" />
      )}
      {/* The fret the shape starts on, as a bare number: it stays a readable digit at
          this size, and the margin left of the board keeps it clear of strings, dots
          and the card edge. */}
      <text
        x={left - 4}
        y={top + fretSpacing / 2 + 2.5}
        fontSize={7.2}
        fontWeight={700}
        textAnchor="end"
        fill="#4f4a3f"
      >{startFret}</text>
      {Array.from({ length: numFrets + 1 }).map((_, i) => (
        <line
          key={'f' + i}
          x1={left} y1={top + i * fretSpacing}
          x2={left + boardW} y2={top + i * fretSpacing}
          stroke="#c9c2b2" strokeWidth={i === 0 && startFret === 1 ? 0 : 1}
        />
      ))}
      {Array.from({ length: 6 }).map((_, i) => (
        <line
          key={'s' + i}
          x1={left + i * stringSpacing} y1={top}
          x2={left + i * stringSpacing} y2={top + boardH}
          stroke="#9a9488" strokeWidth={1.2 - i * 0.08}
        />
      ))}
      {frets.map((f, i) => {
        const x = left + i * stringSpacing
        if (f === 'x') return (
          <g key={'m' + i} stroke="#b3452f" strokeWidth={1.3} strokeLinecap="round">
            <line x1={x - 2.3} y1={top - 12} x2={x + 2.3} y2={top - 7} />
            <line x1={x - 2.3} y1={top - 7} x2={x + 2.3} y2={top - 12} />
          </g>
        )
        if (f === 0) return <circle key={'o' + i} cx={x} cy={top - 9.5} r={2.4} fill="none" stroke="#8d8779" strokeWidth={1.1} />
        return null
      })}
      {bars.map((b, idx) => {
        const rel = b.fret - startFret + 1
        const y = top + (rel - 0.5) * fretSpacing
        const x1 = left + b.from * stringSpacing
        const x2 = left + b.to * stringSpacing
        const over = b.from === 0 ? 1.5 : 3.2
        return (
          <rect key={'b' + idx} x={x1 - over} y={y - 3.2} width={x2 - x1 + over + 3.2} height={6.4} rx={3.2} fill="#2b332d" />
        )
      })}
      {frets.map((f, i) => {
        if (f === 'x' || f === 0) return null
        const rel = (f as number) - startFret + 1
        if (rel < 1 || rel > numFrets) return null
        if (barred.has(`${i}:${f}`)) return null
        return (
          <circle key={'d' + i} cx={left + i * stringSpacing} cy={top + (rel - 0.5) * fretSpacing} r={2.8} fill="#2b332d" />
        )
      })}
    </svg>
  )
}

// ---------- Chord modal ----------
interface LyricModalProps {
  chord: string
  onClose: () => void
  lyrics?: { lang: string; text: string }[]
  pinned?: boolean
  onTogglePin?: (voicingIdx: number) => void
}

function ChordModal({ chord, onClose, lyrics, pinned = false, onTogglePin }: LyricModalProps) {
  const [voicingIdx, setVoicingIdx] = useState(0)
  const voicings = generateVoicings(chord, 8)
  const v = voicings.length ? voicings[Math.min(voicingIdx, voicings.length - 1)] : null
  const notes = chordNotes(chord)
  const ivs = chordIntervals(chord)
  const theory = chordTheory(chord)
  const [showTheory, setShowTheory] = useState(false)
  const playedStrings = v ? v.frets.flatMap((f, i) => (f === 'x' ? [] : [STRING_NAMES_LONG[i]])) : []
  const mutedStrings = v ? v.frets.flatMap((f, i) => (f === 'x' ? [STRING_NAMES_LONG[i]] : [])) : []
  const modalRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    const focusables = modalRef.current?.querySelectorAll<HTMLElement>(
      'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
    )
    focusables?.[0]?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      } else if (e.key === 'Tab' && focusables && focusables.length > 0) {
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      prev?.focus()
    }
  }, [onClose])

  function playChordSound() {
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)()
      void ctx.resume()
      playChord(ctx, chord, ctx.currentTime, 0.9)
      window.setTimeout(() => void ctx.close(), 3000)
    } catch {}
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="gp-chord-modal-title"
        className="modal"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="modal-header">
          <h2 id="gp-chord-modal-title">{chord}</h2>
          <button type="button" className="quiet" aria-label={`Close ${chord} diagram`} onClick={onClose}>✕</button>
        </header>
        <div className="modal-body">
          <div className="chord-modal-grid">
            <div>
              <ChordDiagram voicing={v ?? undefined} name={chord} />
              {voicings.length > 0 && (
                <div className="voicing-nav">
                  <button type="button" className="quiet" aria-label="Previous voicing" disabled={voicingIdx <= 0} onClick={() => setVoicingIdx((i) => Math.max(0, i - 1))}>◀</button>
                  <span>{voicingIdx + 1} / {voicings.length}</span>
                  <button type="button" className="quiet" aria-label="Next voicing" disabled={voicingIdx >= voicings.length - 1} onClick={() => setVoicingIdx((i) => Math.min(voicings.length - 1, i + 1))}>▶</button>
                </div>
              )}
              {v && <div className="fret-label">base fret: {v.baseFret}</div>}
              <button type="button" onClick={playChordSound}>🔊 Play</button>
              {onTogglePin && (
                <button
                  type="button"
                  className={pinned ? 'pin-chord-btn is-on' : 'pin-chord-btn'}
                  aria-pressed={pinned}
                  aria-label={
                    pinned
                      ? `Stop showing the ${chord} shape above the chords in this song`
                      : `Show the ${chord} shape above every ${chord} chord in this song`
                  }
                  onClick={() => onTogglePin(voicingIdx)}
                >
                  <span aria-hidden="true">📌 </span>
                  {pinned ? 'Stop showing above chords' : 'Show this shape above the chords in this song'}
                </button>
              )}
            </div>
            <div>
              <p><strong>Notes:</strong> {notes.join(' – ')}</p>
              <p><strong>Intervals:</strong> {ivs.join(', ')}</p>
              {v ? (
                <>
                  <p><strong>Fingering (strings low→high):</strong> {v.frets.map((f) => (f === 'x' ? 'x' : f)).join(' ')}</p>
                  <p><strong>Played strings:</strong> {playedStrings.join(', ') || 'none'}{playedStrings.length < 6 ? '' : ' (all six)'}</p>
                  <p><strong>Muted strings:</strong> {mutedStrings.length ? mutedStrings.join(', ') : 'none'}</p>
                </>
              ) : (
                <p><strong>No fingering data for this chord.</strong></p>
              )}
              <button type="button" onClick={() => setShowTheory((s) => !s)} aria-expanded={showTheory}>
                {showTheory ? 'Hide theory' : 'Expand theory & positions'}
              </button>
              {showTheory && (
                <pre className="theory">{theory}</pre>
              )}
              {lyrics && lyrics.length > 0 && (
                <div className="lyrics-section">
                  <h4>Lyrics</h4>
                  <div className="lyrics-grid">
                    {lyrics.map((lyric, i) => (
                      <div key={i} className="lyric-item">
                        <span className="lyric-lang">{lyric.lang.toUpperCase()}</span>
                        <pre className="lyric-text" dir="auto">{lyric.text}</pre>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {voicings.length > 1 && (
                <>
                  <h4>Other positions</h4>
                  <div className="positions">
                    {voicings.map((vv, i) => (
                      <button
                        type="button"
                        key={i}
                        aria-label={`Select ${chord} voicing ${i + 1}`}
                        aria-pressed={i === voicingIdx}
                        className={i === voicingIdx ? 'active' : ''}
                        onClick={() => setVoicingIdx(i)}
                      >
                        <ChordDiagram voicing={vv} name={chord} />
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// ---------- Hover tooltip chord ----------
function HoverChord({ chord, onChordClick, className, pinnedVoicing }: { chord: string; onChordClick: (c: string) => void; className: string; pinnedVoicing?: ChordVoicing }) {
  const [tip, setTip] = useState<{ x: number; y: number; below: boolean } | null>(null)
  const voicings = generateVoicings(chord, 1)
  const v = voicings[0]
  // Fixed positioning clamped to the window keeps the diagram, its string labels and
  // the muted-string legend on screen even for chords at the very edge of the sheet.
  function showTip(e: ReactMouseEvent<HTMLButtonElement> | ReactFocusEvent<HTMLButtonElement>) {
    const r = e.currentTarget.getBoundingClientRect()
    const half = 113
    const x = Math.min(Math.max(r.left + r.width / 2, half), window.innerWidth - half)
    const below = r.top < 240
    setTip({ x, y: below ? r.bottom + 6 : r.top - 6, below })
  }
  return (
    <button
      type="button"
      className={`chord-btn ${className}${pinnedVoicing ? ' is-pinned' : ''}`}
      aria-label={`Show fingering for ${chord}`}
      onClick={() => onChordClick(chord)}
      onMouseEnter={showTip}
      onMouseLeave={() => setTip(null)}
      onFocus={showTip}
      onBlur={() => setTip(null)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setTip(null)
      }}
      style={{ position: 'relative', display: 'inline-block' }}
    >
      {pinnedVoicing && (
        <span className="chord-pin" aria-hidden="true">
          <MiniChordDiagram voicing={pinnedVoicing} name={chord} />
        </span>
      )}
      {chord}
      {tip && v && (
        <span
          className="chord-hover-tooltip"
          role="tooltip"
          style={{ left: tip.x, top: tip.y, transform: tip.below ? 'translate(-50%, 0)' : 'translate(-50%, -100%)' }}
        >
          <ChordDiagram voicing={v} name={chord} />
          <span className="chord-hover-name">{chord}</span>
        </span>
      )}
    </button>
  )
}

// ---------- Chord sheet renderer ----------
// A lyric line with the word under the playing chord marked.
function LineWords({ text, activeIndex }: { text: string; activeIndex: number }) {
  if (activeIndex < 0) return <>{text || '\u00A0'}</>
  const parts = text.split(/(\s+)/)
  let word = -1
  return (
    <>
      {parts.map((part, i) => {
        if (!part || /^\s+$/.test(part)) return part
        word++
        return word === activeIndex ? (
          <span key={i} className="word-active">
            {part}
          </span>
        ) : (
          part
        )
      })}
    </>
  )
}

function ChordSheet({
  text,
  onChordClick,
  highlight,
  highlightWord,
  pins,
}: {
  text: string
  onChordClick: (c: string) => void
  highlight?: number | null
  highlightWord?: { line: number; index: number } | null
  pins?: Record<string, number>
}) {
  // Render lines; detect chord lines vs lyric lines. `occurrence` counts the chords
  // in drawing order, the same order the play-along timeline uses, so the highlight
  // lands on exactly one chord and its word.
  const lines = text.split('\n')
  const sheetRef = useRef<HTMLDivElement | null>(null)
  // Every chord the player pinned is resolved once per pin change; a full sheet holds
  // a hundred chords and searching voicings for each occurrence on every render is far
  // too costly.
  const pinnedShapes = useMemo(() => {
    const shapes: Record<string, ChordVoicing> = {}
    for (const [chord, idx] of Object.entries(pins ?? {})) {
      const options = generateVoicings(chord, 8)
      if (options.length) shapes[chord] = options[Math.min(idx, options.length - 1)]
    }
    return shapes
  }, [pins])
  let occurrence = 0
  // A pin is centred over its chord, which would hang it past the sheet's border for a
  // chord at the start or the end of a line. Nudge each card back inside the sheet so
  // it is never cut by the sheet edge, at any width and for any chord width.
  useEffect(() => {
    const sheet = sheetRef.current
    if (!sheet) return
    const fit = () => {
      const box = sheet.getBoundingClientRect()
      // Bound to the sheet's own edge, not its padding box: a card may sit in the
      // padding (still inside the rounded border) and is only nudged when it would
      // poke out of the sheet.
      const left = box.left + 2
      const right = box.right - 2
      sheet.querySelectorAll<HTMLElement>('.chord-pin').forEach((pin) => {
        pin.style.setProperty('--pin-shift', '0px')
        const rect = pin.getBoundingClientRect()
        let shift = 0
        if (rect.left < left) shift = left - rect.left
        else if (rect.right > right) shift = right - rect.right
        pin.style.setProperty('--pin-shift', `${Math.round(shift)}px`)
      })
    }
    fit()
    // The observer fires after the new width has been laid out, which the window
    // resize event does not guarantee: without it a card could stay over the border
    // after a rotation or a narrower window.
    const observer = new ResizeObserver(fit)
    observer.observe(sheet)
    window.addEventListener('resize', fit)
    window.visualViewport?.addEventListener('resize', fit)
    // A frame after paint catches the layout that follows a re-render (a newly loaded
    // font or a wrapped line), where neither observer may have fired yet.
    const raf = requestAnimationFrame(fit)
    return () => {
      cancelAnimationFrame(raf)
      observer.disconnect()
      window.removeEventListener('resize', fit)
      window.visualViewport?.removeEventListener('resize', fit)
    }
  }, [pins, text, highlight, highlightWord])

  useEffect(() => {
    if (highlight == null || highlight < 0) return
    const line = sheetRef.current?.querySelector('.is-active-line')
    if (!line) return
    const rect = line.getBoundingClientRect()
    if (rect.top < 90 || rect.bottom > window.innerHeight - 90)
      line.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [highlight])
  return (
    <div className="chord-sheet" ref={sheetRef}>
      {lines.map((line, idx) => {
        // A bracketed non-chord is a section heading, never a chord button.
        const bareLabel = line.trim().match(/^\[([^\]]+)\]$/)
        if (bareLabel && !isChordToken(bareLabel[1]))
          return <div key={idx} className="sheet-section">{bareLabel[1].trim()}</div>
        // ChordPro inline [Am]
        if (line.includes('[')) {
          const segments = chordSegments(line)
          // Bars, intros and riff lines have chords but no words: keep them in one
          // flow so bar lines stay visible.
          if (!hasLyricText(segments)) {
            const before = occurrence
            const items = segments.map((segment, i) => {
              if (!segment.chord) return <span key={i}>{segment.text}</span>
              const active = occurrence++ === highlight
              // The text after a chord holds the bar line ("| [Dm] | [Gm] |"), so it is
              // drawn after the button - without it the bars run together.
              return (
                <span key={i}>
                  <HoverChord
                    chord={segment.chord!}
                    onChordClick={onChordClick}
                    pinnedVoicing={pinnedShapes[segment.chord!]}
                    className={active ? 'chord-inline chord-active' : 'chord-inline'}
                  />
                  {segment.text}
                </span>
              )
            })
            const lineActive = highlight != null && highlight >= before && highlight < occurrence
            return (
              <div key={idx} className={lineActive ? 'sheet-line sheet-bars is-active-line' : 'sheet-line sheet-bars'}>
                {items}
              </div>
            )
          }
          // With lyrics, every chord is drawn above the exact character it applies
          // to, so it never lands in the middle of a word.
          const before = occurrence
          let wordsBefore = 0
          const items = segments.map((segment, i) => {
            const wordStart = wordsBefore
            wordsBefore += wordsOf(segment.text).length
            const chord = segment.chord
            if (chord && !segment.text.trim()) {
              const active = occurrence++ === highlight
              const pinnedVoicing = pinnedShapes[chord]
              return (
                <button
                  type="button"
                  key={i}
                  className={`chord-btn chord-inline${active ? ' chord-active' : ''}${pinnedVoicing ? ' is-pinned' : ''}`}
                  aria-label={`Show fingering for ${chord}`}
                  onClick={() => onChordClick(chord)}
                >
                  {pinnedVoicing && (
                    <span className="chord-pin" aria-hidden="true">
                      <MiniChordDiagram voicing={pinnedVoicing} name={chord} />
                    </span>
                  )}
                  {chord}
                </button>
              )
            }
            const active = chord ? occurrence++ === highlight : false
            const wordActive =
              highlightWord != null &&
              highlightWord.line === idx &&
              highlightWord.index === wordStart
            return (
              <span key={i} className="seg">
                {chord && pinnedShapes[chord] && (
                  <span className="chord-pin-spacer" aria-hidden="true" />
                )}
                {chord && (
                  <HoverChord
                    chord={chord}
                    onChordClick={onChordClick}
                    pinnedVoicing={pinnedShapes[chord]}
                    className={active ? 'seg-chord chord-active' : 'seg-chord'}
                  />
                )}
                <span className="seg-text">
                  <LineWords text={segment.text} activeIndex={wordActive ? 0 : -1} />
                </span>
              </span>
            )
          })
          const lineActive = highlight != null && highlight >= before && highlight < occurrence
          return (
            <div
              key={idx}
              className={`sheet-line${lineActive ? ' is-active-line' : ''}`}
            >
              {items}
            </div>
          )
        }
        // detect chord-only line
        if (isChordLine(line)) {
          const tokens = chordLineTokens(line)
          const before = occurrence
          const items = tokens.map((token) => {
            const active = occurrence++ === highlight
            return (
              <HoverChord
                key={`${token}-${occurrence}`}
                chord={token}
                onChordClick={onChordClick}
                pinnedVoicing={pinnedShapes[token]}
                className={active ? 'chord-token chord-active' : 'chord-token'}
              />
            )
          })
          const lineActive = highlight != null && highlight >= before && highlight < occurrence
          return (
            <div key={idx} className={lineActive ? 'chord-line is-active-line' : 'chord-line'}>
              {items}
            </div>
          )
        }
        if (isSectionLabel(line)) {
          return <div key={idx} className="sheet-section">{line.trim()}</div>
        }
        const wordHere = highlightWord != null && highlightWord.line === idx
        return (
          <div key={idx} className={wordHere ? 'lyric-line is-active-line' : 'lyric-line'}>
            <LineWords text={line} activeIndex={wordHere ? highlightWord!.index : -1} />
          </div>
        )
      })}
    </div>
  )
}

// Capo and transpose used to be bare number fields whose value the sheet ignored.
// A stepper makes each one a real control, and the note under the sheet says what
// the guitar actually sounds like.
function ShiftStepper({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  onChange: (value: number) => void
}) {
  const id = `shift-${label.toLowerCase()}`
  return (
    <div className="shift-control">
      <span className="shift-label" id={`${id}-label`}>{label}</span>
      <div className="shift-buttons" role="group" aria-labelledby={`${id}-label`}>
        <button
          type="button"
          className="quiet"
          aria-label={`${label} one lower`}
          disabled={value <= min}
          onClick={() => onChange(Math.max(min, value - 1))}
        >
          −
        </button>
        <input
          type="number"
          value={value}
          min={min}
          max={max}
          aria-label={label}
          onChange={(e) => {
            const next = Number(e.target.value)
            if (Number.isFinite(next))
              onChange(Math.min(max, Math.max(min, Math.round(next))))
          }}
        />
        <button
          type="button"
          className="quiet"
          aria-label={`${label} one higher`}
          disabled={value >= max}
          onClick={() => onChange(Math.min(max, value + 1))}
        >
          +
        </button>
      </div>
    </div>
  )
}

// ---------- Main App ----------
function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [view, setView] = useState<
    'home' | 'song' | 'upload' | 'library' | 'tools' | 'chords' | 'jazz' | 'israeli'
  >('home')
  const [songs, setSongs] = useState<Song[]>([])
  const [folders, setFolders] = useState<{ id: string; name: string; parentId?: string }[]>([])
  const [currentFolder, setCurrentFolder] = useState<string | null>(null)
  const [currentSong, setCurrentSong] = useState<Song | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const searchInputRef = useRef<HTMLInputElement>(null)
  const [searchResults, setSearchResults] = useState<{ title: string; url: string; snippet: string }[]>([])
  const [searching, setSearching] = useState(false)
  const [error, setError] = useState('')
  const [practiceBpm, setPracticeBpm] = useState(120)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState('')
  const [chordModal, setChordModal] = useState<string | null>(null)
  // Chord name -> the voicing the player pinned above every occurrence of it. Lives
  // only as long as the song page: leaving the song clears it.
  const [chordPins, setChordPins] = useState<Record<string, number>>({})
  const [activeChord, setActiveChord] = useState<number | null>(null)
  const [activeWord, setActiveWord] = useState<{ line: number; index: number } | null>(null)
  const [jazzQuery, setJazzQuery] = useState('')
  const [jazzCategory, setJazzCategory] = useState<JazzCategory | 'all'>('all')
  const [israeliQuery, setIsraeliQuery] = useState('')
  const [israeliCategory, setIsraeliCategory] = useState<IsraeliCategory | 'all'>('all')
  const [transpose, setTranspose] = useState(0)
  const [capo, setCapo] = useState(0)
  const [uploadText, setUploadText] = useState('')
  const [uploadRaw, setUploadRaw] = useState('')
  const [editSheet, setEditSheet] = useState(false)
  const [uploadName, setUploadName] = useState('')
  const [compareUrl, setCompareUrl] = useState('')
  const [fetchedText, setFetchedText] = useState('')
  const [playerPlaying, setPlayerPlaying] = useState(false)
  const [playerTime, setPlayerTime] = useState(0)
  const playerRef = useRef<HTMLAudioElement | null>(null)
  const [lyricsStatus, setLyricsStatus] = useState<'idle' | 'searching' | 'missing'>('idle')
  const [lyricsLang, setLyricsLang] = useState<string | null>(null)
  const sheetMergeTriedRef = useRef(new Set<string>())
  const lyricsTriedRef = useRef(new Set<string>())

  const [uploadRightsAck, setUploadRightsAck] = useState(false)
  const [legalTab, setLegalTab] = useState<LegalTab | null>(null)
  const [ytConsent, setYtConsent] = useState<boolean>(hasYoutubeConsent)

  const [installPrompt, setInstallPrompt] = useState<
    (Event & { prompt: () => Promise<void> }) | null
  >(null)


  useEffect(() => {
    let live = true
    void (async () => {
      try {
        const current = await request<Session>('/api/session')
        if (!live) return
        setSession(current)
        if (current.user && current.database) {
          const result = await request<{ songs: Song[] }>('/api/songs')
          if (live) setSongs(result.songs)
          const foldersResult = await request<{ folders: { id: string; name: string; parentId?: string }[] }>('/api/folders')
          if (live) setFolders(foldersResult.folders)
        }
      } catch (e) {
        if (live) setError(e instanceof Error ? e.message : 'Load failed')
      } finally {
        if (live) setLoaded(true)
      }
    })()
    return () => { live = false }
  }, [])

  // A language choice belongs to the song on screen, not to the next one.
  useEffect(() => {
    setLyricsLang(null)
  }, [currentSong?.id])

  // Pinned shapes are part of this page only: closing the song or moving to another
  // view drops them, so the next sheet never opens with someone else's diagrams.
  useEffect(() => {
    setChordPins({})
  }, [currentSong?.id, view])

  // Warm the server-side lyrics cache for the built-in catalogue once per browser.
  // `/api/lyrics` stores what it finds in D1, so this fills the database for every
  // jazz chart and Israeli song and opening one later reads the words from D1
  // instead of the lyrics providers. Runs in chunks to stay inside the route limit.
  useEffect(() => {
    const flag = 'gp:lyrics:warmed:v2'
    const WEEK = 7 * 24 * 60 * 60 * 1000
    try {
      const stamp = Number(localStorage.getItem(flag) || 0)
      // Re-run at most once a week: it picks up lyrics that appeared since, and it
      // does not hammer the providers on every visit. Instrumentals legitimately
      // have no words, so a permanent "missing" must not cause an endless retry.
      if (stamp && Date.now() - stamp < WEEK) return
    } catch {
      // Private mode without storage: the cache is still filled, it just retries.
    }
    const catalogue = [
      ...JAZZ_SONGS.map((song) => ({ title: song.title, artist: song.composer })),
      ...ISRAELI_SONGS.map((song) => ({ title: song.title, artist: song.artist })),
    ]
    let cancelled = false
    void (async () => {
      // Only mark the catalogue as warmed once every song has lyrics in D1; a
      // provider that was throttling gets another try on the next load.
      let ok = true
      for (let i = 0; i < catalogue.length && !cancelled; i += 30) {
        try {
          await request('/api/lyrics/warm', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ songs: catalogue.slice(i, i + 30) }),
          })
        } catch {
          ok = false
          break
        }
      }
      if (ok && !cancelled) {
        try {
          localStorage.setItem(flag, String(Date.now()))
        } catch {
          // Nothing to remember, nothing broken.
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  // Any song that opens without words is looked up once, on its own.
  useEffect(() => {
    if (view !== 'song' || !currentSong) return
    const stale = isStaleWrongLyrics(currentSong, currentSong.lyrics)
    if (stale) {
      // Drop the stale cached words and the "already tried" marker so the
      // corrected lookup runs again.
      lyricsTriedRef.current.delete(lyricsKeyFor(currentSong))
      setCurrentSong((cur) => (cur && cur.id === currentSong.id ? { ...cur, lyrics: [] } : cur))
    }
    if (currentSong.lyrics?.length && !stale) {
      setLyricsStatus('idle')
      // A song saved before versions existed still gains the sheet's own language,
      // without another network lookup.
      if (!sheetMergeTriedRef.current.has(currentSong.id)) {
        sheetMergeTriedRef.current.add(currentSong.id)
        const sheet = sheetLyrics(currentSong.body)
        if (sheet && !currentSong.lyrics.some((version) => version.lang === sheet.lang)) {
          void persistLyrics(currentSong, mergeLyricVersions(currentSong.lyrics, sheet))
        }
      }
      return
    }
    void attachLyrics(currentSong, stale)
  }, [view, currentSong?.id, currentSong?.title, currentSong?.artist, currentSong?.lyrics?.length])

  const enabled = Boolean(loaded && session?.user && session.database)

  async function doSearch(queryOverride?: string) {
    const q = (queryOverride ?? searchInputRef.current?.value ?? searchQuery).trim()
    if (!q) return
    setSearchQuery(q)
    setSearching(true)
    setError('')
    try {
      const r = await request<{ results: { title: string; url: string; snippet: string }[] }>(`/api/search?q=${encodeURIComponent(q)}`)
      setSearchResults(r.results)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Search failed')
    } finally {
      setSearching(false)
    }
  }

  // Read several online versions of the same song and open the fullest one: real
  // sheets with sections and words beat one-riff pages that also call themselves
  // "chords".
  async function importBestVersion() {
    if (!searchResults.length) return
    setBusy(true)
    setError('')
    setProgress('Comparing the online versions…')
    try {
      const candidates = searchResults.slice(0, 5)
      const pages = await Promise.all(
        candidates.map(async (result) => {
          try {
            const page = await request<{ title: string; text: string }>(
              `/api/fetch-page?url=${encodeURIComponent(result.url)}`,
            )
            const text = page.text
              .replace(/\[ch\]([^\]]+)\[\/ch\]/gi, '[$1]')
              .replace(/\[tab\]/gi, '')
              .replace(/\[\/tab\]/gi, '')
              .replace(/\r\n/g, '\n')
            return { url: result.url, title: result.title || page.title, text }
          } catch {
            return null
          }
        }),
      )
      const picked = pickBestSheets(
        pages.filter(Boolean) as { url: string; title: string; text: string }[],
        searchQuery,
      )
      if (!picked) {
        setError('Could not read the online versions of this song.')
        return
      }
      await importFromUrl(picked.best.url, {
        title: picked.best.title ?? '',
        text: picked.best.text,
      })
    } finally {
      setBusy(false)
      setProgress('')
    }
  }

  async function importFromUrl(url: string, provided?: { title: string; text: string }) {
    setBusy(true)
    setError('')
    try {
      const r =
        provided ??
        (await request<{ title: string; text: string }>(`/api/fetch-page?url=${encodeURIComponent(url)}`))
      let text = r.text
      // Normalize Ultimate Guitar chord markup into ChordPro inline chords
      text = text.replace(/\[ch\]([^\]]+)\[\/ch\]/gi, '[$1]')
      text = text.replace(/\[tab\]/gi, '').replace(/\[\/tab\]/gi, '')
      text = text.replace(/\[(Intro|Verse|Chorus|Bridge|Outro|Solo|Interlude|Pre-Chorus)\]/gi, '$1')
      text = text.replace(/\r\n/g, '\n')
      const titleGuess = r.title || searchQuery || 'Imported song'
      // Search results carry a cleaner "Song - Artist" title than the tab page.
      const meta = parseLyricQuery(
        searchResults.find((x) => x.url === url)?.title || titleGuess,
      )
      // extract YouTube id if present
      const ytMatch = text.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([A-Za-z0-9_-]{11})/)
      const song: Song = {
        id: 'tmp-' + Date.now(),
        title: (meta.title || titleGuess).slice(0, 120),
        artist: meta.artist || undefined,
        body: text.slice(0, 50000),
        source: 'web',
        sourceUrl: url,
        youtubeId: ytMatch ? ytMatch[1] : undefined,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      }
      // The song view looks the words up on its own as soon as it opens.
      setCurrentSong(song)
      setTranspose(0)
      setView('song')
      setFetchedText(text)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Import failed')
    } finally {
      setBusy(false)
    }
  }

  async function saveCurrentSong() {
    if (!currentSong || !enabled) return
    setBusy(true)
    setError('')
    try {
      const body = {
        title: currentSong.title,
        artist: currentSong.artist,
        key: currentSong.key,
        capo: capoFret,
        bpm: currentSong.bpm,
        timeSignature: currentSong.timeSignature,
        body: currentSong.body,
        lyrics: currentSong.lyrics,
        source: currentSong.source,
        sourceUrl: currentSong.sourceUrl,
        audioUrl: currentSong.audioUrl,
        youtubeId: currentSong.youtubeId,
      }
      if (currentSong.id.startsWith('tmp-')) {
        const r = await request<{ song: Song }>('/api/songs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        setCurrentSong(r.song)
        setSongs((prev) => [r.song, ...prev])
      } else {
        const r = await request<{ song: Song }>(`/api/songs/${currentSong.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        setCurrentSong(r.song)
        setSongs((prev) => prev.map((s) => (s.id === r.song.id ? r.song : s)))
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed')
    } finally {
      setBusy(false)
    }
  }

  function openJazzSong(song: (typeof JAZZ_SONGS)[number]) {
    // A temp id, so "Save" writes a copy into the library instead of patching.
    setCurrentSong({
      id: `tmp-jazz-${song.slug}`,
      title: song.title,
      artist: song.composer,
      key: song.key,
      bpm: song.bpm,
      body: song.body,
      // Bundled words, for the anonymous folk songs only. Everything else is looked
      // up when the song opens, the same as any other song.
      lyrics: song.lyrics ? [{ lang: 'es', text: song.lyrics, source: 'sheet' as const }] : undefined,
      note: song.note,
      tip: song.tip,
      source: 'jazz',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    })
    setTranspose(0)
    setCapo(0)
    setView('song')
  }

  // Israeli songbook entries carry no chart of their own: opening one runs the web
  // search so the app shows a real chord sheet and lyrics instead of guessing.
  function openIsraeliSong(song: IsraeliSong) {
    const query = `${song.title} ${song.artist}`
    setSearchQuery(query)
    setView('home')
    void doSearch(query)
  }

  // Words arrive without a click. Whatever puts a song on the screen — a search
  // result, an upload, the library, a OneNote export — the song view asks for the
  // lyrics once and keeps them, so opening the document is the whole interaction.
  function lyricsKeyFor(song: Song): string {
    return `${song.id}::${song.title.toLowerCase()}::${(song.artist ?? '').toLowerCase()}`
  }

  // A previous (buggy) version of the lookup returned the wrong song for this
  // title — the Dion/The Belmonts pop tune instead of the Jerome Kern/Oscar
  // Hammerstein standard. Treat any cached lyrics carrying that version's
  // signature lines as stale so they are re-fetched from the (now corrected)
  // endpoint instead of being shown forever.
  function isStaleWrongLyrics(song: Song, lyrics: LyricVersion[] | undefined): boolean {
    if (!lyrics?.length) return false
    const t = song.title.toLowerCase().replace(/[^a-z0-9]/g, '')
    if (t !== 'allthethingsyouare') return false
    const text = lyrics.map((v) => v.text).join('\n').toLowerCase()
    return text.includes('lonely walks in the park') || text.includes('every little thing i do')
  }

  async function attachLyrics(song: Song, force = false) {
    const key = lyricsKeyFor(song)
    if (!force && lyricsTriedRef.current.has(key)) return
    lyricsTriedRef.current.add(key)
    setLyricsStatus('searching')
    const online = await loadLyrics(song.title, song.artist)
    // The sheet's own words join as a language version only when the lookup did not
    // already return that language.
    const lyrics = mergeLyricVersions(online, sheetLyrics(song.body))
    if (!lyrics.length) {
      // Not found is not final: the next time the song opens, it asks again.
      lyricsTriedRef.current.delete(key)
      setLyricsStatus('missing')
      return
    }
    setLyricsStatus('idle')
    await persistLyrics(song, lyrics)
  }

  // Store the versions on the song (and in D1 for a saved song), updating whatever
  // copy is on screen even when it already had words.
  async function persistLyrics(song: Song, versions: LyricVersion[]) {
    setCurrentSong((cur) => (cur && cur.id === song.id ? { ...cur, lyrics: versions } : cur))
    if (song.id.startsWith('tmp-')) return
    const withWords = { ...song, lyrics: versions, updatedAt: Date.now() }
    setSongs((prev) => prev.map((s) => (s.id === song.id ? withWords : s)))
    try {
      const r = await request<{ song: Song }>(`/api/songs/${song.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lyrics: versions }),
      })
      setSongs((prev) => prev.map((s) => (s.id === r.song.id ? r.song : s)))
      setCurrentSong((cur) =>
        cur && cur.id === r.song.id ? { ...cur, lyrics: versions } : cur,
      )
    } catch {
      // The words still show in this session; saving manually retries the write.
    }
  }

  async function loadSong(s: Song) {
    setCurrentSong(s)
    setTranspose(0)
    setCapo(s.capo || 0)
    setView('song')
  }

  async function deleteSong(id: string) {
    if (!enabled) return
    try {
      await request(`/api/songs/${id}`, { method: 'DELETE' })
      setSongs((prev) => prev.filter((s) => s.id !== id))
      if (currentSong?.id === id) { setCurrentSong(null); setView('library') }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Delete failed')
    }
  }

  // Upload parsing: text files are read directly, PDFs use their text layer, and a
  // photo/scanned page goes through OCR — all ending in the same chord-sheet text.
  async function handleFile(file: File) {
    setBusy(true)
    setError('')
    setProgress('')
    setUploadName(file.name)
    try {
      let text = ''
      const name = file.name.toLowerCase()
      setUploadRaw('')
      if (file.size > 15 * 1024 * 1024) {
        setUploadText('')
        setError('הקובץ גדול מהמותר (מקסימום 15MB).')
        return
      }
      if (!isSupportedFile(file.name)) {
        setUploadText('')
        setError(unsupportedFileMessage(file.name))
        return
      }
      if (isImageFile(file.name)) {
        const { ocrImageFile } = await import('./ocr')
        const items = await ocrImageFile(file, (label, ratio) => {
          setProgress(`Scanning the image — ${label} ${Math.round(ratio * 100)}%`)
        })
        text = cleanOcrText(pdfItemsToText(items))
      } else if (name.endsWith('.pdf')) {
        const buf = await file.arrayBuffer()
        const pdf = await pdfjsLib.getDocument({ data: buf }).promise
        const totalPages = Math.min(pdf.numPages, 25)
        const pages: string[] = []
        for (let i = 1; i <= totalPages; i++) {
          const page = await pdf.getPage(i)
          const content = await page.getTextContent()
          const pageText = pdfItemsToText(content.items as any)
          if (hasReadableText(pageText)) {
            pages.push(pageText)
            continue
          }
          // No text layer on this page: draw it and read the ink instead.
          const { renderPdfPageToCanvas, ocrCanvas } = await import('./ocr')
          setProgress(`Scanned page ${i}/${totalPages} — preparing`)
          const canvas = await renderPdfPageToCanvas(page, 2)
          const items = await ocrCanvas(canvas, (label, ratio) => {
            setProgress(
              `Scanned page ${i}/${totalPages} — ${label} ${Math.round(ratio * 100)}%`,
            )
          })
          pages.push(cleanOcrText(pdfItemsToText(items)))
        }
        if (pdf.numPages > 25) {
          setError(`המסמך מכיל ${pdf.numPages} עמודים — עובדו 25 העמודים הראשונים בלבד מטעמי בטיחות.`)
        }
        // Headers and footers repeat on every page; they are not lyrics.
        text = mergePages(pages)
      } else if (name.endsWith('.docx')) {
        const buf = await file.arrayBuffer()
        const r = await mammoth.extractRawText({ arrayBuffer: buf })
        text = r.value
      } else if (name.endsWith('.html') || name.endsWith('.htm')) {
        text = htmlToText(await file.text())
      } else {
        text = await file.text()
      }
      // Keep the original around so the user can compare, but show the cleaned sheet.
      setUploadRaw(text)
      setUploadText(normalizeChordSheet(text))
    } catch (e) {
      setError(
        'קריאת הקובץ נכשלה. נסו קובץ אחר, או העתיקו את הטקסט ידנית.' +
          ' בתמונה או בסריקה נדרש חיבור לאינטרנט (מנוע ה־OCR נטען מהרשת).' +
          (e instanceof Error ? ' (' + e.message + ')' : ''),
      )
    } finally {
      setBusy(false)
      setProgress('')
    }
  }

  async function makeSongFromUpload() {
    if (!uploadRightsAck) {
      setError('יש לאשר שימוש אישי הוגן / הרשאת זכויות יוצרים לפני שמירת השיר.')
      return
    }
    const body = normalizeChordSheet(uploadText)
    if (!body.trim()) return
    // Most sheets open with the song title; fall back to the file name.
    const fromFile =
      uploadName
        .replace(/\.[^.]+$/, '')
        .replace(/[_-]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim() || 'Uploaded song'
    const firstLine = body
      .split('\n')
      .map((l) => l.trim())
      .find((l) => l && !l.includes('['))
    const looksLikeTitle =
      firstLine &&
      firstLine.length <= 70 &&
      !isSectionLabel(firstLine) &&
      !/^[|\d\s]+$/.test(firstLine)
    const titleGuess = (looksLikeTitle ? firstLine : fromFile).slice(0, 120)
    const meta = parseLyricQuery(titleGuess)
    const song: Song = {
      id: 'tmp-' + Date.now(),
      title: meta.title || titleGuess,
      artist: meta.artist || undefined,
      body,
      source: 'upload',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }
    // The song view looks the words up on its own as soon as it opens.
    setCurrentSong(song)
    setTranspose(0)
    setView('song')
  }

  async function compareWithInternet() {
    if (!compareUrl.trim()) return
    setBusy(true)
    setError('')
    try {
      const r = await request<{ title: string; text: string }>(`/api/fetch-page?url=${encodeURIComponent(compareUrl)}`)
      setFetchedText(r.text)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Fetch failed')
    } finally {
      setBusy(false)
    }
  }

  // The browser asks whether the app may be installed; keep the event so the
  // header can offer an Install button at the right moment.
  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault()
      setInstallPrompt(event as Event & { prompt: () => Promise<void> })
    }
    const onInstalled = () => setInstallPrompt(null)
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])


  const enabled2 = enabled
  // A remembered verse is often typed without its commas, so punctuation is dropped
  // from both the query and the searchable text.
  const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim()
  const jazzFilter = plain(jazzQuery)
  const jazzSongs = JAZZ_SONGS.filter(
    (s) =>
      (jazzCategory === 'all' || s.category === jazzCategory) &&
      (!jazzFilter ||
        plain(
          s.title + ' ' + s.composer + ' ' + s.key + ' ' + s.style + ' ' + (s.lyrics ?? '') + ' ' + (s.note ?? ''),
        ).includes(jazzFilter)),
  ).sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }))
  const israeliFilter = israeliQuery.trim().toLowerCase()
  const israeliSongs = ISRAELI_SONGS.filter(
    (s) =>
      (israeliCategory === 'all' || s.category === israeliCategory) &&
      (!israeliFilter ||
        (s.title + ' ' + s.artist + ' ' + s.style).toLowerCase().includes(israeliFilter)),
  ).sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }))
  // A capo shortens the strings, so the shapes are fingered that many semitones below
  // the sounding key: the sheet moves down by the capo and up by the transpose.
  const capoFret = Math.min(12, Math.max(0, Math.round(capo)))
  const semitones = transpose - capoFret
  const displayedBody = currentSong && semitones !== 0 ? transposeSheet(currentSong.body, semitones) : currentSong?.body ?? ''
  const writtenKey = (currentSong?.key ?? '').trim()
  const keyIsChord = writtenKey !== '' && isChordToken(writtenKey)
  const soundingKey = keyIsChord ? transposeChord(writtenKey, transpose) : writtenKey
  const shapeKey = keyIsChord ? transposeChord(writtenKey, semitones) : writtenKey
  // Language buttons switch between the versions a song was found in; the chosen one
  // is also the text the chords are placed over.
  // While the online lookup is still running, fall back to the words the sheet
  // already carries so lyrics are shown by default instead of a blank panel.
  const sheetLyricsFallback = currentSong ? sheetLyrics(currentSong.body) : null
  const lyricVersions =
    currentSong?.lyrics && currentSong.lyrics.length
      ? currentSong.lyrics
      : sheetLyricsFallback
        ? [{ lang: sheetLyricsFallback.lang, text: sheetLyricsFallback.text, source: 'sheet' as const }]
        : []
  const activeLyric =
    lyricVersions.find((version) => version.lang === lyricsLang) ?? lyricVersions[0] ?? null
  // A sheet with only changes and a separate lyrics block become one sing-along
  // sheet: the chords are placed over the words from the lyrics lookup.
  const primaryLyrics = activeLyric?.text
  const chordedLyrics =
    currentSong && primaryLyrics ? lyricsWithChords(displayedBody, primaryLyrics) : null
  const sheetBody = chordedLyrics ?? displayedBody

  return (
    <>
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <div className="header-shell">
        <header>
          <span className="wordmark">🎸 Guitar Pro</span>
          <nav className="nav" aria-label="Primary navigation">
            {(['home','jazz','israeli','song','upload','library','tools','chords'] as const).map((v) => (
              <button
                type="button"
                key={v}
                className={view === v ? 'active' : 'quiet'}
                aria-current={view === v ? 'page' : undefined}
                onClick={() => setView(v)}
              >
                {v}
              </button>
            ))}
          </nav>
          {installPrompt && (
            <button
              type="button"
              className="install-button"
              onClick={() => {
                void installPrompt.prompt()
                setInstallPrompt(null)
              }}
            >
              📲 Install app
            </button>
          )}
          <div className="account">
            {session?.mode === 'local' ? <span className="badge">Local preview</span> :
              session?.mode === 'guest' ? <span className="badge">Guest mode</span> :
              session?.user ? (
                <>
                  <span>{session.user.name || session.user.email || 'Signed in'}</span>
                  <form method="post" action="/auth/freebuff/signout"><button type="submit" className="quiet">Sign out</button></form>
                </>
              ) : session?.mode === 'freebuff' ? (
                <a className="button" href="/auth/freebuff/signin?returnTo=%2F">Sign in</a>
              ) : null}
          </div>
        </header>
      </div>
      <main id="main-content" tabIndex={-1}>

      {session?.mode === 'local' && <p className="notice">Local preview mode. Publish to use Freebuff accounts.</p>}
      {session?.mode === 'guest' && (
        <p className="notice">
          No account needed — your songs are saved in the app&apos;s Cloudflare database
          for this browser.
        </p>
      )}
      {session && !enabled && <p className="notice">{session.mode === 'setup' || !session.database ? 'App still being set up.' : 'Sign in to save songs.'}</p>}
      {error && <p role="alert" className="error" lang="he" dir="auto">{error}</p>}

      {view === 'home' && (
        <div className="view">
          <div className="intro">
            <span className="eyebrow">Find a song</span>
            <h1>Search chords & lyrics</h1>
            <p>Type a song and artist. We'll search the web and synthesize a chord sheet.</p>
          </div>
          <div className="search-bar">
            <input ref={searchInputRef} value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="e.g. Let It Be Beatles" onKeyDown={(e) => e.key === 'Enter' && doSearch()} />
            <button onClick={() => doSearch()} disabled={searching}>{searching ? 'Searching…' : 'Search'}</button>
          </div>
          {searchResults.length > 0 && (
            <div className="best-version">
              <button onClick={() => void importBestVersion()} disabled={busy || searching}>
                Open the best version found
              </button>
              <span className="muted">
                Reads the top results and picks the fullest sheet — sections, words and
                all the changes.
              </span>
            </div>
          )}
          <ul className="results">
            {searchResults.map((r, i) => (
              <li key={i}>
                <a href={r.url} target="_blank" rel="noreferrer">{r.title}</a>
                <p>{r.snippet}</p>
                <button onClick={() => importFromUrl(r.url)} disabled={busy}>Import chord sheet</button>
              </li>
            ))}
          </ul>
          <div className="intro" style={{ marginTop: 40 }}>
            <span className="eyebrow">Quick start</span>
            <h2>Common progressions</h2>
            <div className="progressions">
              {COMMON_PROGRESSIONS.map((p) => (
                <div key={p.name} className="prog-card">
                  <strong>{p.name}</strong>
                  <div>{p.chords.map((c) => <HoverChord key={c} chord={c} onChordClick={setChordModal} className="chord-token" />)}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {view === 'song' && currentSong && (
        <div className="view">
          <div className="song-header">
            <div>
              <h1>{currentSong.title}</h1>
              {currentSong.artist && <p className="muted">{currentSong.artist}</p>}
            </div>
            <div className="song-actions">
              <button onClick={saveCurrentSong} disabled={!enabled || busy}>{busy ? 'Saving…' : 'Save'}</button>
              <button className="quiet" onClick={() => { setCurrentSong(null); setView('home') }}>Close</button>
            </div>
          </div>
          <div className="song-meta">
            <label>Key <input value={currentSong.key || ''} onChange={(e) => setCurrentSong({ ...currentSong, key: e.target.value })} /></label>
            <ShiftStepper label="Capo" value={capoFret} min={0} max={12} onChange={setCapo} />
            <ShiftStepper label="Transpose" value={transpose} min={-11} max={11} onChange={setTranspose} />
          </div>
          {(soundingKey || capoFret > 0 || transpose !== 0) && (
            <p className="song-key-note" aria-live="polite">
              {soundingKey ? `Sounding key: ${soundingKey}.` : 'Key not set.'}
              {capoFret > 0
                ? ` Capo ${capoFret}: the sheet shows the shapes you finger, as if the song were in ${shapeKey || 'the written key'}.`
                : transpose !== 0
                  ? ' The chord sheet and play-along follow this key.'
                  : ''}
            </p>
          )}
          {currentSong.tip && <p className="song-tip">💡 {currentSong.tip}</p>}
          <ChordSheet
            text={sheetBody}
            onChordClick={setChordModal}
            highlight={activeChord}
            highlightWord={activeWord}
            pins={chordPins}
          />
          <section className="song-lyrics">
            {currentSong.note && <p className="muted song-note">{currentSong.note}</p>}
            <div className="lyrics-head">
              <h3>Lyrics</h3>
              {lyricVersions.length > 1 && (
                <div className="lyrics-langs" role="group" aria-label="Lyrics language">
                  {lyricVersions.map((version) => (
                    <button
                      key={version.lang}
                      type="button"
                      className={version.lang === activeLyric?.lang ? 'active' : 'quiet'}
                      aria-pressed={version.lang === activeLyric?.lang}
                      title={
                        version.source === 'sheet'
                          ? 'Words from the imported sheet'
                          : 'Words found online'
                      }
                      onClick={() => setLyricsLang(version.lang)}
                    >
                      {lyricLangLabel(version.lang)}
                    </button>
                  ))}
                </div>
              )}
              <button
                className="quiet"
                disabled={lyricsStatus === 'searching'}
                onClick={() => {
                  if (currentSong) void attachLyrics(currentSong, true)
                }}
              >
                {lyricsStatus === 'searching'
                  ? 'Looking up lyrics…'
                  : currentSong.lyrics?.length
                    ? 'Refresh lyrics from internet'
                    : 'Look up lyrics again'}
              </button>
            </div>
            {chordedLyrics && (
              <p className="muted">
                The chords in the sheet above are placed over these words — check the
                placement against the recording.
              </p>
            )}
            {activeLyric ? (
              chordedLyrics ? (
                <details className="raw-text" open>
                  <summary>Original lyrics text</summary>
                  <pre className="lyric-text">{activeLyric.text}</pre>
                </details>
              ) : (
                <pre className="lyric-text">{activeLyric.text}</pre>
              )
            ) : (
              <p className="muted" role="status">
                {lyricsStatus === 'searching'
                  ? 'Looking for the words online — they appear here automatically as soon as a source has them.'
                  : 'No words were found online for this song. They are looked up again automatically the next time it opens.'}
              </p>
            )}
          </section>
          <div className="player-section">
            <h3>Metronome — this song&apos;s tempo</h3>
            <SongMetronome
              bpm={currentSong.bpm || 120}
              onChange={(bpm) => setCurrentSong({ ...currentSong, bpm })}
            />
            <details className="tuner-details">
              <summary>Tuner</summary>
              <Tuner />
            </details>
          </div>
          <div className="player-section">
            <h3>Play-along</h3>
            <PlayAlong
              song={currentSong}
              text={sheetBody}
              onActiveChord={(occurrence, word) => {
                setActiveChord(occurrence)
                setActiveWord(word ?? null)
              }}
              ytConsent={ytConsent}
              onGrantConsent={() => {
                setYtConsent(true)
                saveYoutubeConsent(true)
              }}
            />
          </div>
          <div className="player-section">
            <h3>YouTube playlist — original & covers</h3>
            <YouTubePlaylist
              song={currentSong}
              ytConsent={ytConsent}
              onGrantConsent={() => {
                setYtConsent(true)
                saveYoutubeConsent(true)
              }}
              onPick={(id) =>
                setCurrentSong((cur) => (cur ? { ...cur, youtubeId: id } : cur))
              }
            />
          </div>
        </div>
      )}
      {view === 'song' && !currentSong && (
        <div className="view"><p className="empty">No song open. Search or upload one.</p></div>
      )}

      {view === 'upload' && (
        <div className="view">
          <div className="intro">
            <span className="eyebrow">Upload</span>
            <h1>Import a document</h1>
            <p>
              PDF, DOCX, TXT, MD, HTML, ChordPro — or a photo/screenshot of a chord
              sheet (PNG, JPG, WEBP), including a scanned PDF with no text layer. We
              rebuild the layout, convert “chord above the lyric” into chords anchored
              to their syllable and clean page noise, so every chord is clickable.
            </p>
          </div>
          <div
            className="drop-zone"
            onDragOver={(e) => {
              e.preventDefault()
              e.dataTransfer.dropEffect = 'copy'
            }}
            onDrop={(e) => {
              e.preventDefault()
              const file = e.dataTransfer.files?.[0]
              if (file) void handleFile(file)
            }}
          >
            <input
              type="file"
              accept={FILE_ACCEPT}
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) void handleFile(file)
              }}
            />
            <span className="muted">…or drop a file or a photo of a chord sheet here.</span>
          </div>
          {busy && <p>{progress || 'Parsing…'}</p>}
          {uploadText && (
            <>
              <p className="muted">
                {extractChords(uploadText).length} unique chords · {uploadText.split('\n').length} lines ·
                every chord opens its fingering
              </p>
              {/* The same renderer the song view uses, so the preview is faithful. */}
              <div className="upload-preview">
                <ChordSheet text={uploadText} onChordClick={setChordModal} />
              </div>
              <label className="toggle-control" dir="rtl" lang="he" style={{ marginTop: 12 }}>
                <input
                  type="checkbox"
                  checked={uploadRightsAck}
                  onChange={(e) => setUploadRightsAck(e.target.checked)}
                />
                אני מאשר/ת כי הקובץ מועלה ללימוד ותרגול אישי בלבד או שברשותי זכויות/רישיון מתאים (חוק זכות יוצרים, התשס&quot;ח–2007).
              </label>
              <div style={{ marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" onClick={makeSongFromUpload} disabled={!uploadRightsAck}>Create song from this</button>
                <button type="button" className="quiet" onClick={() => setEditSheet((open) => !open)}>
                  {editSheet ? 'Hide raw text' : 'Edit raw text'}
                </button>
              </div>
              {editSheet && (
                <textarea
                  value={uploadText}
                  onChange={(e) => setUploadText(e.target.value)}
                  rows={14}
                  style={{ width: '100%', marginTop: 10 }}
                />
              )}
              {uploadRaw && uploadRaw !== uploadText && (
                <details className="raw-text">
                  <summary>Original extracted text</summary>
                  <pre className="theory">{uploadRaw.slice(0, 4000)}</pre>
                </details>
              )}
            </>
          )}
          <div style={{ marginTop: 24 }}>
            <h3>Compare with internet version</h3>
            <div className="search-bar">
              <input value={compareUrl} onChange={(e) => setCompareUrl(e.target.value)} placeholder="Paste a URL to compare" />
              <button onClick={compareWithInternet} disabled={busy}>Fetch</button>
            </div>
            {fetchedText && (
              <div className="compare">
                <h4>Fetched version</h4>
                <pre className="theory">{fetchedText.slice(0, 4000)}</pre>
              </div>
            )}
          </div>
        </div>
      )}

      {view === 'library' && (
        <div className="view">
          <div className="intro">
            <span className="eyebrow">Library</span>
            <h1>Your saved songs</h1>
          </div>
          <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
            <button className="quiet" onClick={async () => {
              const token = prompt(
                'Paste a Microsoft Graph access token (needs Files.Read.All and Notes.Read), e.g. from graph.microsoft.com/graph-explorer:',
              )
              if (!token) return
              try {
                await request('/api/onedrive/token', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ access_token: token, scope: 'Files.Read.All Notes.Read' }) })
                setError('')
                setProgress('Microsoft 365 connected')
                setTimeout(() => setProgress(''), 3000)
              } catch (e) {
                setError(e instanceof Error ? e.message : 'Failed to store token')
              }
            }}>🔗 Connect Microsoft 365</button>
            <button className="quiet" onClick={async () => {
              setBusy(true)
              setError('')
              setProgress('Connecting to OneDrive...')
              try {
                const r = await request<{ ok: boolean; imported?: number; importedFiles?: string[]; errors?: string[]; totalFiles?: number }>('/api/onedrive/import', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ folderId: currentFolder }) })
                if (r.ok) {
                  setProgress(`Imported ${r.imported || 0} of ${r.totalFiles || 0} files`)
                  // Refresh songs list
                  const result = await request<{ songs: Song[] }>('/api/songs')
                  setSongs(result.songs)
                  if (r.errors && r.errors.length > 0) {
                    setError(`Imported ${r.imported} files. Errors: ${r.errors.join(', ')}`)
                  }
                }
              } catch (e) {
                setError(e instanceof Error ? e.message : 'OneDrive import failed')
              } finally {
                setBusy(false)
                setTimeout(() => setProgress(''), 3000)
              }
            }} disabled={busy}>📥 Import from OneDrive</button>
            <button className="quiet" onClick={async () => {
              setBusy(true)
              setError('')
              setProgress('Reading OneNote pages…')
              try {
                const r = await request<{
                  ok: boolean
                  imported?: number
                  importedTitles?: string[]
                  skipped?: string[]
                  errors?: string[]
                  totalPages?: number
                }>('/api/onenote/import', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ folderId: currentFolder, maxPages: 100 }),
                })
                if (r.ok) {
                  setProgress(`Imported ${r.imported || 0} of ${r.totalPages || 0} OneNote pages`)
                  const result = await request<{ songs: Song[] }>('/api/songs')
                  setSongs(result.songs)
                  if (r.errors && r.errors.length > 0) {
                    setError(`OneNote import notes: ${r.errors.slice(0, 3).join('; ')}`)
                  } else if ((r.imported || 0) === 0 && r.skipped && r.skipped.length > 0) {
                    setError('OneNote pages were found, but none looked like a chord sheet. Add chords or lyrics to the page and import again.')
                  }
                }
              } catch (e) {
                setError(e instanceof Error ? e.message : 'OneNote import failed')
              } finally {
                setBusy(false)
                setTimeout(() => setProgress(''), 4000)
              }
            }} disabled={busy}>📓 Import from OneNote</button>
            <button className="quiet" onClick={async () => {
              const name = prompt('Folder name:')
              if (!name) return
              try {
                const r = await request<{ folder: { id: string; name: string; parentId?: string } }>('/api/folders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, parentId: currentFolder }) })
                setFolders((prev) => [r.folder, ...prev])
              } catch (e) {
                setError(e instanceof Error ? e.message : 'Failed to create folder')
              }
            }}>📁 New folder</button>
            {currentFolder && (
              <button className="quiet" onClick={() => setCurrentFolder(null)}>← Back to root</button>
            )}
          </div>
          {currentFolder && (
            <p className="muted">Showing folder: {folders.find((f) => f.id === currentFolder)?.name}</p>
          )}
          <OneNoteImportPanel folderId={currentFolder} onImported={setSongs} />
          {!loaded ? <p>Loading…</p> : (
            <>
              {folders.filter((f) => f.parentId === currentFolder || (!currentFolder && !f.parentId)).length > 0 && (
                <ul className="song-list" style={{ marginBottom: 16 }}>
                  {folders.filter((f) => f.parentId === currentFolder || (!currentFolder && !f.parentId)).map((f) => (
                    <li key={f.id}>
                      <button className="quiet" onClick={() => setCurrentFolder(f.id)}>📁 {f.name}</button>
                      <button className="quiet" onClick={async () => {
                        try {
                          await request(`/api/folders/${f.id}`, { method: 'DELETE' })
                          setFolders((prev) => prev.filter((x) => x.id !== f.id))
                        } catch (e) {
                          setError(e instanceof Error ? e.message : 'Failed to delete folder')
                        }
                      }}>Delete</button>
                    </li>
                  ))}
                </ul>
              )}
              {songs.filter((s) => s.folderId === currentFolder || (!currentFolder && !s.folderId)).length === 0 && folders.filter((f) => f.parentId === currentFolder || (!currentFolder && !f.parentId)).length === 0 ? (
                <p className="empty">No saved songs yet in this folder.</p>
              ) : (
                <ul className="song-list">
                  {songs.filter((s) => s.folderId === currentFolder || (!currentFolder && !s.folderId)).map((s) => (
                    <li key={s.id}>
                      <button className="quiet" onClick={() => loadSong(s)}>{s.title} {s.artist ? `— ${s.artist}` : ''}</button>
                      <button className="quiet" onClick={async () => {
                        const folderId = currentFolder || null
                        try {
                          await request(`/api/songs/${s.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ folderId }) })
                          setSongs((prev) => prev.map((x) => x.id === s.id ? { ...x, folderId: folderId ?? undefined } : x))
                        } catch (e) {
                          setError(e instanceof Error ? e.message : 'Failed to move song')
                        }
                      }}>Move here</button>
                      <button className="quiet" onClick={() => deleteSong(s.id)}>Delete</button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      )}

      {view === 'tools' && (
        <div className="view">
          <div className="intro"><span className="eyebrow">Tools</span><h1>Practice tools</h1></div>
          <div className="tools-grid">
            <section>
              <h2>Metronome</h2>
              <SongMetronome
                bpm={practiceBpm}
                onChange={setPracticeBpm}
                caption="practice tempo for the tools page."
              />
            </section>
            <section>
              <h2>Tuner</h2>
              <Tuner />
            </section>
            <section>
              <h2>Chord of the day</h2>
              <button onClick={() => setChordModal(['C','G','Am','F','Dm','Em','B7','F#m'][Math.floor(Math.random()*8)])}>Random chord</button>
            </section>
          </div>
        </div>
      )}

      {view === 'jazz' && (
        <div className="view">
          <div className="intro">
            <span className="eyebrow">Built-in repertoire</span>
            <h1>Repertoire</h1>
            <p>
              {JAZZ_SONGS.length} built-in chord charts: bossa nova and samba, American
              songbook classics, bebop and blues, son cubano, son jarocho, huayno, Latin
              American folklore and pop. Changes only (no lyrics). Open one and click any chord for
              its fingering, voicings and theory.
            </p>
          </div>
          <div className="search-bar">
            <input
              value={jazzQuery}
              onChange={(e) => setJazzQuery(e.target.value)}
              placeholder="Filter by title, composer, key or style"
            />
          </div>
          <div className="jazz-filters">
            {JAZZ_CATEGORIES.map((c) => (
              <button
                key={c.id}
                className={jazzCategory === c.id ? 'active' : 'quiet'}
                onClick={() => setJazzCategory(c.id)}
              >
                {c.label}
              </button>
            ))}
          </div>
          {jazzSongs.length === 0 ? (
            <p className="empty">No chart matches that filter.</p>
          ) : (
            <div className="jazz-grid">
              {jazzSongs.map((s) => (
                <button key={s.slug} className="jazz-card" onClick={() => openJazzSong(s)}>
                  <strong>{s.title}</strong>
                  <span className="muted">{s.composer}</span>
                  <span className="jazz-meta">
                    {s.key} · {s.style} · {s.form} · {s.bpm} BPM
                    {s.source ? ` · ${s.source}` : ''}
                    {s.note ? ` · ${s.note}` : ''}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {view === 'israeli' && (
        <div className="view">
          <div className="intro">
            <span className="eyebrow">Israeli songbook</span>
            <h1>Israeli classics</h1>
            <p>
              {ISRAELI_SONGS.length} songs by מתי כספי, יהודית רביץ and Israeli jazz
              standards. Pick a song and the app searches the web for its real chord sheet
              and lyrics — no unverified changes or in-copyright lyrics are shipped.
            </p>
          </div>
          <div className="search-bar">
            <input
              value={israeliQuery}
              onChange={(e) => setIsraeliQuery(e.target.value)}
              placeholder="Filter by title, artist or style"
            />
          </div>
          <div className="jazz-filters">
            {ISRAELI_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                className={israeliCategory === cat.id ? 'active' : 'quiet'}
                onClick={() => setIsraeliCategory(cat.id)}
              >
                {cat.label}
              </button>
            ))}
          </div>
          {israeliSongs.length === 0 ? (
            <p className="empty">No song matches that filter.</p>
          ) : (
            <div className="jazz-grid">
              {israeliSongs.map((s) => (
                <button key={s.slug} className="jazz-card" onClick={() => openIsraeliSong(s)}>
                  <strong>{s.title}</strong>
                  <span className="muted">{s.artist}</span>
                  <span className="jazz-meta">{s.style} · search chords &amp; lyrics →</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {view === 'chords' && (
        <div className="view">
          <div className="intro"><span className="eyebrow">Chord library</span><h1>Common chords</h1></div>
          <div className="chord-grid">
            {['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'].flatMap((root) =>
              ['', 'm', '7', 'm7', 'maj7', 'sus4', 'sus2', 'dim', 'aug'].map((q) => root + q)
            ).map((c) => (
              <button key={c} className="chord-card" onClick={() => setChordModal(c)}>
                <span>{c}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {chordModal && (
        <ChordModal
          chord={chordModal}
          onClose={() => setChordModal(null)}
          lyrics={currentSong?.lyrics}
          pinned={view === 'song' && chordPins[chordModal] != null}
          onTogglePin={
            view === 'song' && currentSong
              ? (voicingIdx) => {
                  setChordPins((prev) => {
                    const next = { ...prev }
                    if (next[chordModal] != null) delete next[chordModal]
                    else next[chordModal] = voicingIdx
                    return next
                  })
                  // Close so the shape the player just pinned is visible on the sheet.
                  setChordModal(null)
                }
              : undefined
          }
        />
      )}
      </main>
      <footer className="site-footer" dir="rtl" lang="he">
        <span>Guitar Pro · © אביב אשכנזי · תאימות לדין הישראלי ות&quot;י 5568</span>
        <div className="footer-links">
          <button type="button" className="quiet" onClick={() => setLegalTab('a11y')}>הצהרת נגישות</button>
          <button type="button" className="quiet" onClick={() => setLegalTab('privacy')}>מדיניות פרטיות וייצוא/מחיקת מידע</button>
          <button type="button" className="quiet" onClick={() => setLegalTab('terms')}>תנאי שימוש וזכויות יוצרים</button>
          <a href="mailto:avivashke95@gmail.com">פניות ונגישות</a>
        </div>
      </footer>
      <AccessibilityWidget onOpenStatement={() => setLegalTab('a11y')} />
      <PrivacyStorageBanner
        ytConsent={ytConsent}
        onYoutubeConsentChange={setYtConsent}
        onOpenLegal={setLegalTab}
      />
      <LegalComplianceModal
        tab={legalTab}
        onTabChange={setLegalTab}
        onClose={() => setLegalTab(null)}
        ytConsent={ytConsent}
        onYoutubeConsentChange={setYtConsent}
        onDataCleared={() => {
          setSongs([])
          setFolders([])
          setCurrentSong(null)
          setView('home')
          setProgress('כל הנתונים האישיים והספרייה נמחקו בהצלחה.')
        }}
      />
    </>
  )
}

// Original recording plus covers by other players, played inside the app.
function YouTubePlaylist({
  song,
  ytConsent,
  onGrantConsent,
  onPick,
}: {
  song: Song
  ytConsent: boolean
  onGrantConsent: () => void
  onPick: (id: string) => void
}) {
  const queryBase = [song.title, song.artist].filter(Boolean).join(' ')
  const onPickRef = useRef(onPick)
  useEffect(() => {
    onPickRef.current = onPick
  })
  const [videos, setVideos] = useState<
    { id: string; title: string; channel: string; thumbnail: string }[]
  >([])
  const [selected, setSelected] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(queryBase)}`

  useEffect(() => {
    let live = true
    setLoading(true)
    setVideos([])
    setSelected(null)
    async function load() {
      const queries = [queryBase, `${queryBase} cover`, `${queryBase} guitar cover`]
      const found: { id: string; title: string; channel: string; thumbnail: string }[] = []
      const seen = new Set<string>()
      for (const q of queries) {
        // YouTube occasionally answers a search with an empty page; one retry
        // keeps the original recording from dropping out of the playlist.
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const r = await request<{ videos: typeof found }>(
              `/api/youtube?q=${encodeURIComponent(q)}`,
            )
            if (r.videos.length) {
              // Take a few from each query so the list mixes the original
              // recording with covers by other players.
              for (const v of r.videos.slice(0, 4)) {
                if (seen.has(v.id)) continue
                seen.add(v.id)
                found.push(v)
              }
              break
            }
          } catch {
            // retry below
          }
          await new Promise((res) => setTimeout(res, 350))
        }
        if (found.length >= 12) break
      }
      if (!live) return
      setVideos(found.slice(0, 12))
      setSelected(found[0]?.id ?? null)
      setLoading(false)
      // The first result is almost always the original recording: use it for the
      // synced play-along so the song starts with real audio, without a click.
      const first = found[0]
      if (!song.youtubeId && first) {
        const words = song.title.toLowerCase().split(/\s+/).filter((w) => w.length > 2)
        const title = first.title.toLowerCase()
        if (!words.length || words.some((w) => title.includes(w)))
          onPickRef.current(first.id)
      }
    }
    void load()
    return () => {
      live = false
    }
  }, [queryBase])

  if (loading) return <p className="muted">Looking up YouTube performances…</p>
  if (!videos.length) {
    return (
      <p className="muted">
        No YouTube results found.{' '}
        <a href={searchUrl} target="_blank" rel="noreferrer">Open the YouTube search</a>
      </p>
    )
  }
  return (
    <div className="yt-playlist">
      {selected && (
        ytConsent ? (
          <iframe
            className="yt-frame"
            src={`https://www.youtube-nocookie.com/embed/${selected}?rel=0`}
            title={`${queryBase} — YouTube player`}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        ) : (
          <div className="yt-consent-box" dir="rtl" lang="he">
            <p className="muted" style={{ margin: 0 }}>
              טעינת נגן <code>youtube-nocookie.com</code> מושעית עד להסכמתך להעברת בקשה לשרתי YouTube (תיקון 13).
            </p>
            <button type="button" onClick={onGrantConsent}>טען נגן YouTube בהסכמה</button>
          </div>
        )
      )}
      <ol className="yt-list">
        {videos.map((v, i) => (
          <li key={v.id}>
            <button
              className={v.id === selected ? 'yt-item active' : 'yt-item'}
              onClick={() => setSelected(v.id)}
            >
              <img src={v.thumbnail} alt="" loading="lazy" />
              <span className="yt-meta">
                <strong>{i + 1}. {v.title}</strong>
                <span className="yt-channel">{v.channel}</span>
              </span>
            </button>
            {song.youtubeId !== v.id && (
              <button
                className="yt-use"
                onClick={() => onPickRef.current(v.id)}
                title="Play along with this recording"
              >
                Use for play-along
              </button>
            )}
            {song.youtubeId === v.id && <span className="yt-in-use">Play-along audio</span>}
          </li>
        ))}
      </ol>
    </div>
  )
}

// Chromatic tuner. Autocorrelation on the microphone signal, gated by level so
// silence shows nothing instead of a random note. The stream and audio context are
// released on stop and on unmount, so the mic light goes out.
function Tuner() {
  const [listening, setListening] = useState(false)
  const [note, setNote] = useState('')
  const [octave, setOctave] = useState<number | null>(null)
  const [cents, setCents] = useState(0)
  const [seconds, setSeconds] = useState(0)
  const [message, setMessage] = useState('')
  const streamRef = useRef<MediaStream | null>(null)
  const ctxRef = useRef<AudioContext | null>(null)
  const rafRef = useRef<number | null>(null)
  const smoothedRef = useRef(0)

  useEffect(() => () => stopTuner(), [])

  function stopTuner() {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
    rafRef.current = null
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    void ctxRef.current?.close().catch(() => {})
    ctxRef.current = null
    smoothedRef.current = 0
    setListening(false)
  }

  async function startTuner() {
    setMessage('')
    stopTuner()
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)()
      await ctx.resume()
      const analyser = ctx.createAnalyser()
      // 4096 samples (~85 ms) give the low E enough cycles to be accurate.
      analyser.fftSize = 4096
      ctx.createMediaStreamSource(stream).connect(analyser)
      streamRef.current = stream
      ctxRef.current = ctx
      setListening(true)

      const buf = new Float32Array(analyser.fftSize)
      let frame = 0

      const detect = () => {
        rafRef.current = requestAnimationFrame(detect)
        // ~8 analyses a second is plenty and keeps the main thread responsive.
        if (document.hidden || frame++ % 8 !== 0) return
        analyser.getFloatTimeDomainData(buf)
        const reading = detectPitch(buf, ctx.sampleRate)
        setSeconds(reading?.rms ?? 0)
        if (!reading) {
          setNote('')
          setCents(0)
          return
        }
        smoothedRef.current = smoothedRef.current
          ? smoothedRef.current * 0.75 + reading.freq * 0.25
          : reading.freq
        const tuned = noteForFrequency(smoothedRef.current)
        setNote(tuned.note)
        setOctave(tuned.octave)
        setCents(tuned.cents)
      }
      detect()
    } catch {
      setMessage('Microphone access denied or unavailable.')
      setListening(false)
    }
  }

  const inTune = note !== '' && Math.abs(cents) <= 5
  const needle = Math.max(-50, Math.min(50, cents))
  return (
    <div className="tuner">
      {message && <p role="alert" className="error">{message}</p>}
      <p className={inTune ? 'tuner-note in-tune' : 'tuner-note'}>
        {note ? `${note}${octave ?? ''}` : '—'}
      </p>
      <div className="tuner-meter" aria-hidden="true">
        <span className="tuner-center" />
        {note && <span className="tuner-needle" style={{ left: `${50 + needle}%` }} />}
      </div>
      <p className="muted tuner-readout">
        {!listening
          ? 'Not listening'
          : note
            ? inTune
              ? 'in tune'
              : cents > 0
                ? `${cents}¢ sharp`
                : `${Math.abs(cents)}¢ flat`
            : seconds > 0
              ? 'too quiet — play one string at a time'
              : 'play a string…'}
      </p>
      <div className="tuner-actions">
        {listening ? (
          <button onClick={stopTuner}>Stop tuner</button>
        ) : (
          <button onClick={startTuner}>Start tuner</button>
        )}
      </div>
    </div>
  )
}

// Per-song metronome: the BPM belongs to the song (it is saved with it) and the
// play-along timeline follows the same value.
function SongMetronome({
  bpm,
  onChange,
  caption,
}: {
  bpm: number
  onChange: (bpm: number) => void
  caption?: string
}) {
  const tempo = Math.min(240, Math.max(30, Math.round(bpm || 120)))
  const [running, setRunning] = useState(false)
  const [beat, setBeat] = useState(-1)
  const tapsRef = useRef<number[]>([])

  useEffect(() => {
    if (!running) {
      setBeat(-1)
      return
    }
    let ctx: AudioContext | null = null
    try {
      ctx = new (window.AudioContext || (window as any).webkitAudioContext)()
    } catch {
      return
    }
    void ctx.resume()
    let count = 0
    const tick = () => {
      setBeat(count)
      if (ctx) playMetronomeTick(ctx, 0.9, count === 0)
      count = (count + 1) % 4
    }
    tick()
    const id = window.setInterval(tick, 60000 / tempo)
    return () => {
      window.clearInterval(id)
      void ctx?.close().catch(() => {})
    }
  }, [running, tempo])

  // Tap tempo: average the last few taps, so setting a song's pulse needs no guess.
  function tap() {
    const now = performance.now()
    const taps = tapsRef.current.filter((t) => now - t < 3000)
    taps.push(now)
    tapsRef.current = taps.slice(-5)
    if (tapsRef.current.length < 2) return
    const gaps: number[] = []
    for (let i = 1; i < tapsRef.current.length; i++)
      gaps.push(tapsRef.current[i] - tapsRef.current[i - 1])
    const avg = gaps.reduce((a, b) => a + b, 0) / gaps.length
    if (avg > 200) onChange(Math.min(240, Math.max(30, Math.round(60000 / avg))))
  }

  return (
    <div className="song-metronome">
      <div className="metro-row">
        <button onClick={() => setRunning((r) => !r)}>
          {running ? 'Stop metronome' : 'Start metronome'}
        </button>
        <label className="tempo-control">
          BPM
          <input
            type="number"
            min={30}
            max={240}
            value={tempo}
            onChange={(e) =>
              onChange(Math.min(240, Math.max(30, Number(e.target.value) || 120)))
            }
          />
        </label>
        <button className="quiet" onClick={() => onChange(Math.max(30, tempo - 5))}>−5</button>
        <button className="quiet" onClick={() => onChange(Math.min(240, tempo + 5))}>+5</button>
        <button className="quiet" onClick={tap}>Tap tempo</button>
        <span className="metro-beats" aria-hidden="true">
          {[0, 1, 2, 3].map((b) => (
            <span key={b} className={beat === b ? 'metro-beat active' : 'metro-beat'} />
          ))}
        </span>
      </div>
      <p className="muted">
        {running ? `${tempo} BPM` : `Metronome at ${tempo} BPM`} —{' '}
        {caption ?? "this song's tempo, saved with the song and used by the play-along."}
      </p>
    </div>
  )
}

function PlayAlong({
  song,
  text,
  onActiveChord,
  ytConsent,
  onGrantConsent,
}: {
  song: Song
  text: string
  onActiveChord: (
    occurrence: number | null,
    word?: { line: number; index: number } | null,
  ) => void
  ytConsent: boolean
  onGrantConsent: () => void
}) {
  const bpm = song.bpm && song.bpm > 0 ? song.bpm : 120
  const timeline = useMemo(() => buildTimeline(text || song.body || '', bpm), [text, song.body, bpm])
  const duration = totalDuration(timeline)
  const [mode, setMode] = useState<'youtube' | 'piano'>(song.youtubeId ? 'youtube' : 'piano')
  const [playing, setPlaying] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [volume, setVolume] = useState(0.85)
  const [offset, setOffset] = useState(0)
  const [ytReady, setYtReady] = useState(false)
  const volumeRef = useRef(volume)
  const ytFrameRef = useRef<HTMLIFrameElement | null>(null)
  const [videoTime, setVideoTime] = useState(0)
  const [playerState, setPlayerState] = useState(-1)
  const [ytStalled, setYtStalled] = useState(false)
  const [ytAttempt, setYtAttempt] = useState(0)
  const timerRef = useRef<number | null>(null)
  const audioCtxRef = useRef<AudioContext | null>(null)
  // Where the playhead was when the sound stopped: Play resumes there instead of
  // starting the song over, which is what the Pause button has to mean.
  const elapsedRef = useRef(0)
  // The space bar has to reach the transport even though the handler is attached once;
  // these refs always hold the current state and the current functions.
  const playingRef = useRef(false)
  playingRef.current = playing
  const transportRef = useRef({ play: () => {}, pause: () => {} })

  useEffect(() => {
    volumeRef.current = volume
  }, [volume])

  // A new song, or the same song with a different tempo, starts from the beginning.
  // Keyed on the song itself, not on its recording: the lyrics lookup can attach a
  // youtubeId to a song that is already open, and that must not stop the play-along.
  useEffect(() => {
    setMode(song.youtubeId ? 'youtube' : 'piano')
    setElapsed(0)
    elapsedRef.current = 0
    setPlaying(false)
    onActiveChord(null, null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [song.id])

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current)
      audioCtxRef.current?.close()
    }
  }, [])

  // The accompaniment: calm piano, scheduled just ahead of the clock. Each chord
  // gets its own start time from the timeline, so the piano, the progress bar and
  // the highlight on the sheet all follow the same clock.
  function startPiano(fromMs = 0) {
    // Never leave a previous run sounding underneath a new one.
    if (timerRef.current) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
    audioCtxRef.current?.close().catch(() => {})
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)()
    void ctx.resume()
    audioCtxRef.current = ctx
    const begin = fromMs > 0 && fromMs < duration ? fromMs : 0
    const startAt = ctx.currentTime + 0.12
    // Resuming lands inside the chord that was sounding; it plays at once, and the
    // chords after it keep their place on the clock.
    let scheduled = timeline.findIndex((item) => item.startMs + item.durationMs > begin)
    if (scheduled < 0) scheduled = timeline.length
    // A jazz chart stays jazz at any tempo, and a chart that names its feel gets it.
    const style: PianoStyle = song.source === 'jazz' ? 'jazz' : pianoStyleFor(bpm)
    const swing = /swing|shuffle|bounce/i.test(song.body || '')
    timerRef.current = window.setInterval(() => {
      const nowMs = begin + (ctx.currentTime - startAt) * 1000
      elapsedRef.current = nowMs
      while (
        scheduled < timeline.length &&
        timeline[scheduled].startMs < nowMs + 450
      ) {
        const item = timeline[scheduled]
        const at = startAt + Math.max(0, (item.startMs - begin) / 1000)
        playPianoPattern(ctx, item.chord, at, volumeRef.current, {
          intervalMs: item.durationMs,
          bpm,
          style,
          timeSignature: song.timeSignature,
          swing,
        })
        scheduled++
      }
      setElapsed(Math.max(0, nowMs))
      const active = activeOccurrence(timeline, nowMs)
      reportActive(active)
      if (nowMs >= duration + 600) stop()
    }, 90)
    setPlaying(true)
  }

  // The timeline row drives both the chord highlight and the word under it.
  function reportActive(index: number) {
    const item = index >= 0 ? timeline[index] : null
    onActiveChord(
      item ? item.occurrence : null,
      item && item.wordLine != null && item.wordIndex != null
        ? { line: item.wordLine, index: item.wordIndex }
        : null,
    )
  }

  function stop() {
    setPlaying(false)
    elapsedRef.current = Math.max(0, elapsedRef.current)
    if (timerRef.current) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
    audioCtxRef.current?.close()
    audioCtxRef.current = null
    // Pausing the play-along pauses the recording too, so the highlight and the
    // audio never drift apart while stopped.
    if (mode === 'youtube') ytCommand('pauseVideo')
    onActiveChord(null, null)
  }

  function restart() {
    stop()
    elapsedRef.current = 0
    setElapsed(0)
    if (mode === 'youtube') {
      ytCommand('seekTo', [0, true])
      ytCommand('playVideo')
      setPlaying(true)
    } else {
      startPiano(0)
    }
  }

  function play() {
    if (playingRef.current) return
    if (mode === 'youtube' && ytConsent) {
      ytCommand('playVideo')
      setPlaying(true)
    } else if (mode === 'piano') {
      startPiano(elapsedRef.current)
    }
  }

  function pausePlayback() {
    if (!playingRef.current) return
    stop()
  }

  transportRef.current = { play, pause: pausePlayback }

  // Space plays and pauses, the way it does on YouTube (K works there too, so it works
  // here); typing in a field must never be hijacked. Attached once: the refs above keep
  // it pointed at the current render.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return
      if (event.code !== 'Space' && event.key.toLowerCase() !== 'k') return
      const target = event.target as HTMLElement | null
      if (target && typeof target.closest === 'function' && target.closest('input, textarea, select, [contenteditable="true"]')) return
      if (document.querySelector('.modal-backdrop')) return
      event.preventDefault()
      if (playingRef.current) transportRef.current.pause()
      else transportRef.current.play()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // The embedded player is controlled over postMessage, so no third-party script is
  // loaded and the page keeps its strict Content-Security-Policy.
  function ytCommand(func: string, args: unknown[] = []) {
    ytFrameRef.current?.contentWindow?.postMessage(
      JSON.stringify({ event: 'command', func, args, id: 'gp' }),
      '*',
    )
  }

  // YouTube: the recording is played by the embedded player (the audio stays on
  // YouTube); the app follows its clock to highlight the chord and word on screen.
  useEffect(() => {
    // Nothing is requested from YouTube until the listener agrees to it.
    if (mode !== 'youtube' || !song.youtubeId || !ytConsent) return
    const onMessage = (event: MessageEvent) => {
      if (!ytFrameRef.current || event.source !== ytFrameRef.current.contentWindow) return
      let data: any
      try {
        data = JSON.parse(String(event.data))
      } catch {
        return
      }
      // The player announces itself with initialDelivery/onReady and then keeps
      // sending infoDelivery as its clock moves; all three mean "the recording is
      // controllable", so the app can enable Play and follow the video.
      if (
        data?.event !== 'infoDelivery' &&
        data?.event !== 'initialDelivery' &&
        data?.event !== 'onReady'
      ) {
        return
      }
      if (typeof data.info?.currentTime === 'number') setVideoTime(data.info.currentTime)
      if (typeof data.info?.playerState === 'number') setPlayerState(data.info.playerState)
      setYtReady(true)
      setYtStalled(false)
    }
    window.addEventListener('message', onMessage)
    // The handshake has to be repeated until the player answers, and the clock is
    // pulled rather than pushed so a paused video stops moving the highlight.
    const tick = window.setInterval(() => {
      ytFrameRef.current?.contentWindow?.postMessage(
        JSON.stringify({ event: 'listening', id: 'gp', channel: 'widget' }),
        '*',
      )
      ytCommand('getCurrentTime')
    }, 400)
    // If the player never answers (YouTube can answer the embed with an
    // interstitial that a strict CSP refuses), say so instead of loading forever.
    const stall = window.setTimeout(() => setYtStalled(true), 9000)
    return () => {
      window.removeEventListener('message', onMessage)
      window.clearInterval(tick)
      window.clearTimeout(stall)
      setYtReady(false)
      setYtStalled(false)
      setVideoTime(0)
    }
  }, [mode, song.youtubeId, ytConsent, ytAttempt])

  useEffect(() => {
    if (mode !== 'youtube' || !ytReady) return
    const rawMs = (videoTime - offset) * 1000
    // Until the video reaches the song's first chord, nothing is highlighted.
    setElapsed(Math.max(0, Math.min(rawMs, duration || rawMs)))
    elapsedRef.current = Math.max(0, Math.min(rawMs, duration || rawMs))
    reportActive(rawMs < 0 ? -1 : activeOccurrence(timeline, rawMs))
  }, [mode, ytReady, videoTime, offset, timeline, duration])

  useEffect(() => {
    if (mode === 'youtube' && playerState >= 0) setPlaying(playerState === 1)
  }, [playerState, mode])

  if (!timeline.length) {
    return (
      <div className="player">
        {song.audioUrl && <audio src={song.audioUrl} controls />}
        {!song.audioUrl && <p className="muted">No audio source and no chords to sync.</p>}
      </div>
    )
  }

  const active = activeOccurrence(timeline, elapsed)
  const current = timeline[active >= 0 ? active : 0]
  const percent = duration ? Math.min(100, (elapsed / duration) * 100) : 0
  const seconds = (ms: number) => {
    const total = Math.max(0, Math.round(ms / 1000))
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
  }

  return (
    <div className="player">
      {song.audioUrl && <audio src={song.audioUrl} controls />}
      {song.youtubeId && (
        <div className="playalong-modes">
          <button
            className={mode === 'youtube' ? 'mode active' : 'mode'}
            onClick={() => {
              stop()
              setElapsed(0)
              elapsedRef.current = 0
              setMode('youtube')
            }}
          >
            Play along with the recording
          </button>
          <button
            className={mode === 'piano' ? 'mode active' : 'mode'}
            onClick={() => {
              stop()
              setElapsed(0)
              elapsedRef.current = 0
              setMode('piano')
            }}
          >
            Piano accompaniment
          </button>
        </div>
      )}
      {mode === 'youtube' && song.youtubeId && !ytConsent && (
        <div className="yt-consent-box" dir="rtl" lang="he">
          <p className="muted" style={{ margin: 0 }}>
            טעינת הנגן מ־YouTube מושעת עד להסכמתך להעברת בקשה לשרתי YouTube.
          </p>
          <button type="button" onClick={onGrantConsent}>
            טען נגן YouTube בהסכמה
          </button>
        </div>
      )}
      {mode === 'youtube' && song.youtubeId && ytConsent && (
        <div className="yt-sync">
          <div className="yt-sync-frame">
            <iframe
              key={`${song.youtubeId}-${ytAttempt}`}
              ref={ytFrameRef}
              src={`https://www.youtube-nocookie.com/embed/${song.youtubeId}?enablejsapi=1&rel=0&playsinline=1&origin=${encodeURIComponent(location.origin)}`}
              title={`${song.title} — recording`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
          <label className="offset-control">
            Song starts at
            <input
              type="number"
              min={0}
              step={1}
              value={offset}
              onChange={(e) => setOffset(Math.max(0, Number(e.target.value) || 0))}
              aria-label="Seconds into the video where the first chord starts"
            />
            s into the video
          </label>
          {!ytReady && !ytStalled && <p className="muted">Loading the recording…</p>}
          {!ytReady && ytStalled && (
            <p className="muted" style={{ margin: 0 }}>
              YouTube did not load the recording.{' '}
              <button type="button" className="quiet" onClick={() => setYtAttempt((n) => n + 1)}>
                Try again
              </button>{' '}
              or use the piano accompaniment.
            </p>
          )}
        </div>
      )}
      <div className="playalong-controls" role="group" aria-label="Play-along transport">
        <button
          type="button"
          className="transport-btn transport-play"
          disabled={playing || (mode === 'youtube' && ytConsent && !ytReady)}
          title={
            mode === 'youtube' && ytConsent && !ytReady
              ? 'The recording is still loading'
              : 'Play (Space)'
          }
          aria-label="Play"
          onClick={play}
        >
          <span aria-hidden="true">▶</span> Play
        </button>
        <button
          type="button"
          className="transport-btn transport-pause"
          disabled={!playing}
          title="Pause (Space)"
          aria-label="Pause"
          onClick={pausePlayback}
        >
          <span aria-hidden="true">⏸</span> Pause
        </button>
        <button className="quiet" onClick={restart}>
          Restart
        </button>
        <span className="muted keyboard-hint" aria-hidden="true">
          Space / K — play · pause
        </span>
        {mode === 'piano' && (
          <label className="volume-control">
            Volume
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              aria-label="Play-along volume"
            />
          </label>
        )}
        <span className="muted">
          BPM {bpm} · {timeline.length} chords · {seconds(elapsed)} / {seconds(duration)}
        </span>
      </div>
      <div
        className="playalong-progress"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration / 1000)}
        aria-valuenow={Math.round(elapsed / 1000)}
        aria-label="Play-along progress"
      >
        <span className="playalong-fill" style={{ width: `${percent}%` }} />
      </div>
      <div className="playalong-current">
        <span className="big-chord">{current.chord}</span>
        {current.word && <span className="playalong-word">{current.word}</span>}
      </div>
      <div className="playalong-timeline">
        {timeline.map((item) => (
          <span
            key={item.occurrence}
            className={item.occurrence === active ? 'tl-chord active' : 'tl-chord'}
          >
            {item.chord}
          </span>
        ))}
      </div>
      <p className="muted">
        The chord and its word are highlighted in the sheet as the song plays. Click a
        chord in the sheet for fingering.
      </p>
    </div>
  )
}

// Measurement hook: renders the same graph the buttons play, offline, and returns
// real peak/RMS numbers (used by the automated loudness check).
;(window as any).__gpAudioProbe = { renderLevels, renderProgression }
// Live meter: reads the AnalyserNodes attached to the same master chain the UI plays
// through, so the real Play button can be measured rather than a separate probe.
;(window as any).__gpLiveMeter = { read: readLiveMeter, record: recordLive }

// The service worker is what makes the app installable and able to open offline.
if (
  'serviceWorker' in navigator &&
  (location.protocol === 'https:' || location.hostname === 'localhost')
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Installability is a bonus; the app still works without it.
    })
  })
}

createRoot(document.getElementById('root')!).render(<App />)