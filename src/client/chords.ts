// Chord database, parsing, voicing generation, theory.

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
export const NOTE_NAMES_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']

export function noteIndex(name: string): number {
  const n = name.trim()
  let idx = NOTE_NAMES.indexOf(n)
  if (idx === -1) idx = NOTE_NAMES_FLAT.indexOf(n)
  // handle lowercase
  if (idx === -1) {
    const cap = n.charAt(0).toUpperCase() + n.slice(1)
    idx = NOTE_NAMES.indexOf(cap)
    if (idx === -1) idx = NOTE_NAMES_FLAT.indexOf(cap)
  }
  return idx
}

export type Quality = {
  key: string
  intervals: number[] // semitones from root
  suffix: string
  name: string
}

export const QUALITIES: Quality[] = [
  { key: 'maj', intervals: [0, 4, 7], suffix: '', name: 'Major' },
  { key: 'min', intervals: [0, 3, 7], suffix: 'm', name: 'Minor' },
  { key: 'dim', intervals: [0, 3, 6], suffix: 'dim', name: 'Diminished' },
  { key: 'aug', intervals: [0, 4, 8], suffix: 'aug', name: 'Augmented' },
  { key: 'maj7', intervals: [0, 4, 7, 11], suffix: 'maj7', name: 'Major 7' },
  { key: 'min7', intervals: [0, 3, 7, 10], suffix: 'm7', name: 'Minor 7' },
  { key: 'dom7', intervals: [0, 4, 7, 10], suffix: '7', name: 'Dominant 7' },
  { key: 'min7b5', intervals: [0, 3, 6, 10], suffix: 'm7b5', name: 'Half-diminished' },
  { key: 'dim7', intervals: [0, 3, 6, 9], suffix: 'dim7', name: 'Diminished 7' },
  { key: 'maj9', intervals: [0, 4, 7, 11, 14], suffix: 'maj9', name: 'Major 9' },
  { key: 'min9', intervals: [0, 3, 7, 10, 14], suffix: 'm9', name: 'Minor 9' },
  { key: 'dom9', intervals: [0, 4, 7, 10, 14], suffix: '9', name: 'Dominant 9' },
  { key: 'sus2', intervals: [0, 2, 7], suffix: 'sus2', name: 'Suspended 2' },
  { key: 'sus4', intervals: [0, 5, 7], suffix: 'sus4', name: 'Suspended 4' },
  { key: 'add9', intervals: [0, 4, 7, 14], suffix: 'add9', name: 'Add 9' },
  { key: 'six', intervals: [0, 4, 7, 9], suffix: '6', name: 'Major 6' },
  { key: 'min6', intervals: [0, 3, 7, 9], suffix: 'm6', name: 'Minor 6' },
  { key: 'power', intervals: [0, 7, 12], suffix: '5', name: 'Power chord' },
]

export function parseChord(name: string): { root: string; quality: Quality; bass?: string } | null {
  const n = name.trim()
  if (!n) return null
  // split bass
  let main = n
  let bass: string | undefined
  if (n.includes('/')) {
    const parts = n.split('/')
    main = parts[0]
    bass = parts[1]
  }
  // root: note letter + optional #/b
  const rootMatch = main.match(/^([A-Ga-g])([#b]?)/)
  if (!rootMatch) return null
  const root = rootMatch[1].toUpperCase() + rootMatch[2]
  const rest = main.slice(root.length).trim()

  // match quality
  let q: Quality | undefined
  const r = rest.toLowerCase()
  // order: longer suffixes first
  const sorted = [...QUALITIES].sort((a, b) => b.suffix.length - a.suffix.length)
  for (const qual of sorted) {
    const suf = qual.suffix.toLowerCase()
    if (suf === '' ? r === '' : r === suf || r === suf.replace('maj', 'major')) {
      q = qual
      break
    }
  }
  // fallback heuristics
  if (!q) {
    if (r === '' || r === 'maj') q = QUALITIES.find((x) => x.key === 'maj')
    else if (r === 'm' || r === 'min' || r === 'minor') q = QUALITIES.find((x) => x.key === 'min')
    else if (r === '7') q = QUALITIES.find((x) => x.key === 'dom7')
    else if (r === 'm7') q = QUALITIES.find((x) => x.key === 'min7')
    else if (r === 'maj7' || r === 'major7') q = QUALITIES.find((x) => x.key === 'maj7')
    else if (r === 'dim') q = QUALITIES.find((x) => x.key === 'dim')
    else if (r === 'aug') q = QUALITIES.find((x) => x.key === 'aug')
    else if (r === 'sus' || r === 'sus4') q = QUALITIES.find((x) => x.key === 'sus4')
    else if (r === 'sus2') q = QUALITIES.find((x) => x.key === 'sus2')
    else if (r === '6') q = QUALITIES.find((x) => x.key === 'six')
    else if (r === '9') q = QUALITIES.find((x) => x.key === 'dom9')
    else if (r === 'add9') q = QUALITIES.find((x) => x.key === 'add9')
    else if (r === '5') q = QUALITIES.find((x) => x.key === 'power')
    else if (r === 'm7b5' || r === 'ø') q = QUALITIES.find((x) => x.key === 'min7b5')
    else if (r === 'dim7' || r === '°7') q = QUALITIES.find((x) => x.key === 'dim7')
  }
  if (!q) {
    // try fuzzy: contains 'm'?
    if (r.startsWith('m') && !r.startsWith('maj')) q = QUALITIES.find((x) => x.key === 'min')
    else q = QUALITIES.find((x) => x.key === 'maj')
  }
  return { root, quality: q!, bass }
}

export function chordNotes(name: string): string[] {
  const p = parseChord(name)
  if (!p) return []
  const ri = noteIndex(p.root)
  if (ri < 0) return []
  const notes = p.quality.intervals.map((i) => NOTE_NAMES[(ri + i) % 12])
  if (p.bass) {
    const bi = noteIndex(p.bass)
    if (bi >= 0 && !notes.includes(NOTE_NAMES[bi])) notes.unshift(NOTE_NAMES[bi]) // bass as lowest (display only)
  }
  return notes
}

export function chordIntervals(name: string): string[] {
  const p = parseChord(name)
  if (!p) return []
  const names = ['R', 'b2', '2', 'b3', '3', '4', 'b5', '5', 'b6', '6', 'b7', '7', '9', '#9', '11', '#11', '13']
  // map semitone -> interval label (approx)
  const map: Record<number, string> = {
    0: 'R', 1: 'b9', 2: '9', 3: 'b3', 4: '3', 5: '11', 6: 'b5', 7: '5', 8: '#5', 9: '13', 10: 'b7', 11: '7', 14: '9',
  }
  return p.quality.intervals.map((i) => map[i % 12] || String(i))
}

// Voicing generation
const STRINGS = ['E', 'A', 'D', 'G', 'B', 'E'] // low to high
const OPEN_MIDI = [40, 45, 50, 55, 59, 64] // E2 A2 D3 G3 B3 E4
const NOTE_TO_PC = (midi: number) => ((midi % 12) + 12) % 12

export function stringNoteAt(stringIdx: number, fret: number): number {
  return OPEN_MIDI[stringIdx] + fret
}

export function noteAtString(stringIdx: number, fret: number): string {
  return NOTE_NAMES[NOTE_TO_PC(stringNoteAt(stringIdx, fret))]
}

const TONE_LABELS: Record<number, string> = {
  0: '1', 1: 'b9', 2: '9', 3: 'b3', 4: '3', 5: '11', 6: 'b5', 7: '5', 8: '#5', 9: '13', 10: 'b7', 11: 'maj7', 12: '1', 13: 'b9', 14: '9',
}

// Map of pitch class -> interval label (relative to the chord root), used by the diagrams.
export function chordToneLabels(name: string): Map<number, string> {
  const out = new Map<number, string>()
  const p = parseChord(name)
  if (!p) return out
  const ri = noteIndex(p.root)
  if (ri < 0) return out
  for (const i of p.quality.intervals) {
    const pc = (ri + i) % 12
    if (!out.has(pc)) out.set(pc, TONE_LABELS[i] ?? TONE_LABELS[i % 12] ?? String(i))
  }
  if (p.bass) {
    const bi = noteIndex(p.bass)
    if (bi >= 0 && !out.has(bi)) out.set(bi, 'bass')
  }
  return out
}

export type Voicing = {
  frets: (number | 'x')[]
  fingers: (number | null)[]
  baseFret: number
  barres: { fret: number; from: number; to: number }[]
}

export function generateVoicings(chordName: string, maxVoicings = 6): Voicing[] {
  const p = parseChord(chordName)
  if (!p) return []
  const ri = noteIndex(p.root)
  if (ri < 0) return []
  const pcs = new Set(p.quality.intervals.map((i) => (ri + i) % 12))

  const voicings: Voicing[] = []
  const seen = new Set<string>()

  // try positions: open (baseFret 1) and up the neck. The cap is deliberately much
  // larger than maxVoicings so every position window gets explored before the
  // list below picks one shape per position.
  for (let base = 0; base <= 9; base++) {
    if (voicings.length >= 2000) break
    // backtracking: assign a fret 0..4 (relative) or mute for each string
    const offsets = [0, 1, 2, 3, 4]
    const choices: (number | 'x')[][] = STRINGS.map((_, si) => {
      const opts: (number | 'x')[] = ['x']
      for (const o of offsets) {
        const f = base + o
        if (f > 12) continue
        const pc = NOTE_TO_PC(stringNoteAt(si, f))
        if (pcs.has(pc)) opts.push(f)
      }
      // also allow frets beyond +4 for barre? keep simple
      return opts
    })

    // enumerate with pruning: span <=4 and at least 3 notes (or 2 for power)
    const minNotes = p.quality.intervals.length >= 3 ? 3 : 2
    function backtrack(si: number, current: (number | 'x')[], minF: number, maxF: number) {
      if (si === 6) {
        const played = current.filter((f) => f !== 'x') as number[]
        if (played.length < minNotes) return
        const span = maxF - minF
        if (span > 4) return
        // root must be present in lowest played string? check lowest string played has root pc
        // find lowest played string index
        let lowest = -1
        for (let i = 0; i < 6; i++) if (current[i] !== 'x') { lowest = i; break }
        if (lowest === -1) return
        const lowestPc = NOTE_TO_PC(stringNoteAt(lowest, current[lowest] as number))
        if (lowestPc !== ri % 12 && !(p!.bass && noteIndex(p!.bass) === lowestPc)) {
          // require root or bass on bottom; skip otherwise for "root position" feel — but allow inversions sometimes; relax: require root on bottom for first voicing only
        }
        const key = current.join(',')
        if (seen.has(key)) return
        // dedup by fret pattern
        seen.add(key)
        // compute the barre first: fingers depend on it
        const barres = detectBarres(current, base)
        const fingers = assignFingers(current, barres)
        voicings.push({ frets: [...current], fingers, baseFret: base === 0 ? 1 : base + 1, barres })
        return
      }
      for (const opt of choices[si]) {
        if (opt === 'x') {
          backtrack(si + 1, current.concat('x'), minF, maxF)
        } else {
          const f = opt as number
          const newMin = minF === 99 ? f : Math.min(minF, f)
          const newMax = Math.max(maxF, f)
          if (newMax - newMin > 4) continue
          backtrack(si + 1, current.concat(f), newMin, newMax)
        }
      }
    }
    backtrack(0, [], 99, 0)
  }

  // relabel baseFret: open shapes start at the nut, fretted shapes at their lowest fret
  for (const v of voicings) {
    const played = v.frets.filter((f) => f !== 'x') as number[]
    const minF = played.length ? Math.min(...played) : 0
    v.baseFret = minF === 0 ? 1 : minF
  }

  const distinctNotes = (v: Voicing) => {
    const s = new Set<number>()
    v.frets.forEach((f, i) => { if (f !== 'x') s.add(NOTE_TO_PC(stringNoteAt(i, f as number))) })
    return s
  }
  const playedCount = (v: Voicing) => v.frets.filter((f) => f !== 'x').length
  const rootInBass = (v: Voicing) => {
    const idx = v.frets.findIndex((f) => f !== 'x')
    return idx >= 0 && NOTE_TO_PC(stringNoteAt(idx, v.frets[idx] as number)) === ri % 12
  }
  const spanOf = (v: Voicing) => {
    const f = v.frets.filter((x) => x !== 'x') as number[]
    return f.length ? Math.max(...f) - Math.min(...f) : 0
  }

  // Only keep shapes that actually spell the chord on enough strings; the raw search
  // also finds fragments like three open strings that miss the root entirely.
  // A four-fret hand also cannot stop more than four notes, so shapes that need a
  // fifth finger are dropped instead of showing duplicated finger numbers.
  const minPlayed = pcs.size >= 3 ? 4 : 3
  const stopCount = (v: Voicing) => {
    const fretted = v.frets.filter((f) => typeof f === 'number' && f > 0).length
    const barre = v.barres[0]
    if (!barre) return fretted
    const onBarre = v.frets.filter((f) => f === barre.fret).length
    return fretted - onBarre + 1
  }
  const complete = voicings.filter((v) =>
    distinctNotes(v).size >= Math.min(3, pcs.size) && playedCount(v) >= minPlayed && stopCount(v) <= 4
  )

  const rank = (a: Voicing, b: Voicing) => {
    const sa = distinctNotes(a).size * 100 + (a.barres.length ? 40 : 0) + (rootInBass(a) ? 20 : 0) + playedCount(a) * 2 - spanOf(a)
    const sb = distinctNotes(b).size * 100 + (b.barres.length ? 40 : 0) + (rootInBass(b) ? 20 : 0) + playedCount(b) * 2 - spanOf(b)
    if (sb !== sa) return sb - sa
    return a.baseFret - b.baseFret
  }

  const pool = complete.length ? complete : voicings
  const byBase = new Map<number, Voicing[]>()
  for (const v of pool) {
    const list = byBase.get(v.baseFret) || []
    list.push(v)
    byBase.set(v.baseFret, list)
  }
  for (const list of byBase.values()) list.sort(rank)

  // Keep the familiar low shapes, then one shape per higher position so the
  // "other positions" strip really reaches up the neck.
  const picked: Voicing[] = []
  const add = (v: Voicing) => {
    if (picked.length >= maxVoicings || picked.includes(v)) return
    picked.push(v)
  }
  for (const v of (byBase.get(1) || []).slice(0, 3)) add(v)
  for (const base of [...byBase.keys()].sort((x, y) => x - y)) {
    if (base === 1) continue
    add(byBase.get(base)![0])
  }
  for (const v of [...pool].sort(rank)) add(v)

  return picked.length ? picked : [openVoicing(chordName, p!, pcs)]
}

function openVoicing(chordName: string, p: { root: string; quality: any; bass?: string }, pcs: Set<number>): Voicing {
  // fallback: E-shape barre at root? Just return first fret root on low E
  const ri = noteIndex(p.root)
  // find fret on low E (string 0) with root
  let fret = 0
  for (let f = 0; f <= 12; f++) if ((OPEN_MIDI[0] + f) % 12 === ri % 12) { fret = f; break }
  const frets: (number | 'x')[] = [fret, 'x', 'x', 'x', 'x', 'x']
  return { frets, fingers: [1, null, null, null, null, null], baseFret: fret === 0 ? 1 : fret, barres: [] }
}

function assignFingers(frets: (number | 'x')[], barres: { fret: number; from: number; to: number }[]): (number | null)[] {
  // The barre takes the index finger; the remaining stops get the next fingers in
  // fret order, so higher notes further up the neck get 2, 3, 4 as expected.
  // Open strings are not fretted, so they never shift the numbering.
  const out: (number | null)[] = frets.map(() => null)
  const barre = barres[0]
  if (barre) {
    for (let i = barre.from; i <= barre.to; i++) {
      if (frets[i] === barre.fret) out[i] = 1
    }
  }
  const rest = frets
    .map((f, i) => ({ f, i }))
    .filter((x): x is { f: number; i: number } => typeof x.f === 'number' && x.f > 0 && out[x.i] === null)
    .sort((a, b) => a.f - b.f || a.i - b.i)
  let next = barre ? 2 : 1
  for (const r of rest) {
    out[r.i] = Math.min(next, 4)
    next++
  }
  return out
}

function detectBarres(frets: (number | 'x')[], base: number): { fret: number; from: number; to: number }[] {
  // A barre is the index finger across the strings at the shape's lowest fret.
  // Any open or muted string between the outer barre notes cannot be barred, so
  // it breaks the span; two or three equal fingers in the middle of a shape
  // (the open A chord, for example) are not a barre.
  const fretted = frets
    .map((f, i) => ({ f, i }))
    .filter((x): x is { f: number; i: number } => typeof x.f === 'number' && x.f > 0)
  if (fretted.length < 2) return []
  const minFret = Math.min(...fretted.map((x) => x.f))
  const occurrences = fretted.filter((x) => x.f === minFret).map((x) => x.i)
  if (occurrences.length < 2) return []

  let best: { from: number; to: number; count: number } | null = null
  for (let a = 0; a < occurrences.length; a++) {
    for (let b = a + 1; b < occurrences.length; b++) {
      const from = occurrences[a]
      const to = occurrences[b]
      let blocked = false
      for (let s = from + 1; s < to; s++) {
        if (frets[s] === 'x' || frets[s] === 0) { blocked = true; break }
      }
      if (blocked) continue
      const count = b - a + 1
      if (!best || to - from > best.to - best.from || (to - from === best.to - best.from && count > best.count)) {
        best = { from, to, count }
      }
    }
  }
  if (!best) return []
  const spans = best.to - best.from
  if (spans < 3 && best.count < 4) return []
  return [{ fret: minFret, from: best.from, to: best.to }]
}

// Transpose
// Guitar charts are read in Db, Eb, F#, Ab and Bb, not in their sharp twins — only F#
// is a sharp key players actually see. A chord written with a flat (or a sharp) keeps
// that spelling after the move, so "Bb" up two is "C" and "C" down two is "Bb".
function spellTransposed(index: number, prefer: 'sharp' | 'flat' | 'auto'): string {
  const i = ((index % 12) + 12) % 12
  if (prefer === 'sharp') return NOTE_NAMES[i]
  if (prefer === 'flat') return NOTE_NAMES_FLAT[i]
  return i === 6 ? 'F#' : NOTE_NAMES_FLAT[i]
}

export function transposeChord(name: string, semitones: number): string {
  const p = parseChord(name)
  if (!p) return name
  const ri = noteIndex(p.root)
  if (ri < 0) return name
  const prefer = p.root.includes('b') ? 'flat' : p.root.includes('#') ? 'sharp' : 'auto'
  const newRoot = spellTransposed(ri + semitones, prefer)
  let bassPart = ''
  if (p.bass) {
    const bi = noteIndex(p.bass)
    if (bi >= 0) bassPart = '/' + spellTransposed(bi + semitones, prefer)
  }
  return newRoot + p.quality.suffix + bassPart
}

// Bars, repeat marks and punctuation that live on a chord line but are not chords.
const SHEET_BARS = /^[|:;,·.\-–—%]+$/
const SHEET_REPEAT = /^\(?\d+\s*x\)?$|^x\d+$/i

function transposeChordTokens(line: string, semitones: number): string {
  const parts = line.split(/(\s+)/)
  const tokens = parts.filter((part) => part && !/^\s+$/.test(part))
  if (!tokens.length) return line
  // Only a line made of chords, bars and repeat marks is transposed. One lyric word
  // ("A man is born") or a metadata line ("Capo II") leaves the line untouched.
  const transposable = tokens.every(
    (token) =>
      SHEET_BARS.test(token) ||
      SHEET_REPEAT.test(token) ||
      isChordToken(token.replace(/^[|:;,·]+/, '').replace(/[|:;,·]+$/, '')),
  )
  if (!transposable) return line
  if (!tokens.some((token) => isChordToken(token.replace(/^[|:;,·]+/, '').replace(/[|:;,·]+$/, ''))))
    return line
  return parts
    .map((part) => {
      if (!part || /^\s+$/.test(part)) return part
      // Keep the bar lines and separators exactly where the writer put them.
      const match = part.match(/^([|:;,·]*)([\s\S]*?)([|:;,·]*)$/)
      if (!match) return part
      const [, lead, core, tail] = match
      return isChordToken(core) ? lead + transposeChord(core, semitones) + tail : part
    })
    .join('')
}

// A sheet holds chords in two shapes: ChordPro inline brackets (`[Am]word`) and chord
// lines (`Am  F  C`). Both move together, otherwise transposing a plain-text chart
// silently did nothing.
export function transposeSheet(text: string, semitones: number): string {
  const shift = Math.round(semitones)
  if (!shift) return text
  return text
    .split('\n')
    .map((line) => {
      if (line.includes('['))
        return line.replace(/\[([^\]]+)\]/g, (match, chord) =>
          isChordToken(chord.trim()) ? `[${transposeChord(chord.trim(), shift)}]` : match,
        )
      return transposeChordTokens(line, shift)
    })
    .join('\n')
}

// Theory text generator
export function chordTheory(name: string): string {
  const p = parseChord(name)
  if (!p) return ''
  const notes = chordNotes(name)
  const ivs = chordIntervals(name)
  const q = p.quality
  const intervalsDesc = ivs.map((iv, i) => `${notes[i]} (${iv})`).join(', ')
  const buildSteps: string[] = []
  buildSteps.push(`Start from the root ${p.root}.`)
  if (q.intervals.includes(3) || q.intervals.includes(4)) {
    const third = q.intervals.includes(3) ? 'minor 3rd' : 'major 3rd'
    buildSteps.push(`Add a ${third} above the root.`)
  }
  if (q.intervals.includes(6) || q.intervals.includes(7) || q.intervals.includes(8)) {
    if (q.intervals.includes(6)) buildSteps.push('Add a diminished 5th (tritone) for the diminished quality.')
    else if (q.intervals.includes(8)) buildSteps.push('Raise the 5th by a semitone for the augmented quality.')
    else buildSteps.push('Add a perfect 5th above the root.')
  }
  if (q.intervals.includes(9) || q.intervals.includes(10) || q.intervals.includes(11)) {
    if (q.intervals.includes(9)) buildSteps.push('Add a minor 7th.')
    else if (q.intervals.includes(11)) buildSteps.push('Add a major 7th.')
  }
  if (q.intervals.includes(14)) buildSteps.push('Add a 9th (one octave + major 2nd).')
  if (q.intervals.includes(2)) buildSteps.push('Replace the 3rd with a major 2nd (suspended).')
  if (q.intervals.includes(5) && !q.intervals.includes(4) && !q.intervals.includes(3)) buildSteps.push('Replace the 3rd with a perfect 4th (suspended).')
  const scaleContext = scaleForChord(p.root, q.key)
  return `Notes: ${intervalsDesc}\nQuality: ${q.name}\n\nHow to build it:\n${buildSteps.join(' ')}\n\nOn the guitar: place the root on the lowest sounding string of the voicing, then add the other chord tones above it. Muted strings (x) are skipped; open strings (0) ring freely.\n\nScales that fit: ${scaleContext}\n\nTip: move this same shape up or down the neck to transpose — the relative fret distances stay the same.`
}

function scaleForChord(root: string, qualityKey: string): string {
  if (qualityKey.startsWith('min')) return `${root} natural minor, ${root} Dorian, ${root} pentatonic minor`
  if (qualityKey.startsWith('maj') || qualityKey === 'maj' || qualityKey === 'six' || qualityKey === 'add9') return `${root} major (Ionian), ${root} Lydian, ${root} pentatonic major`
  if (qualityKey === 'dom7' || qualityKey === 'dom9') return `${root} Mixolydian, ${root} blues, ${root} pentatonic major/minor`
  if (qualityKey === 'dim' || qualityKey === 'dim7' || qualityKey === 'min7b5') return `${root} diminished (whole-half), ${root} Locrian`
  if (qualityKey === 'aug') return `${root} whole tone`
  if (qualityKey.startsWith('sus')) return `${root} Mixolydian, ${root} Dorian`
  return `${root} major`
}

// ChordPro-ish parsing helpers
const CHORD_TOKEN_RE = /^[A-G][#b]?(m|min|maj|dim|aug|sus|add)?[0-9]*(\/[A-G][#b]?)?$/

export function isChordToken(t: string): boolean {
  return CHORD_TOKEN_RE.test(t.trim()) && t.trim().length > 0
}

export function chordSequence(text: string): string[] {
  const seq: string[] = []
  const normalized = text.replace(/\[ch\]([^\]]+)\[\/ch\]/gi, '[$1]')
  for (const line of normalized.split('\n')) {
    const bracketMatches = [...line.matchAll(/\[([^\]]+)\]/g)]
    if (bracketMatches.length > 0) {
      bracketMatches.forEach((m) => {
        const c = m[1].trim()
        if (isChordToken(c)) seq.push(c)
      })
      continue
    }
    const tokens = line.trim().split(/\s+/).filter(Boolean)
    if (tokens.length > 0 && tokens.every((t) => isChordToken(t))) {
      tokens.forEach((t) => seq.push(t))
    }
  }
  const out: string[] = []
  for (const c of seq) if (out.length === 0 || out[out.length - 1] !== c) out.push(c)
  return out
}

export function extractChords(text: string): string[] {
  const set = new Set<string>()
  // bracketed
  for (const m of text.matchAll(/\[([^\]]+)\]/g)) set.add(m[1].trim())
  // inline chord lines: lines that are mostly chords
  for (const line of text.split('\n')) {
    const tokens = line.trim().split(/\s+/)
    if (tokens.length > 0 && tokens.every((t) => /^[A-G][#b]?(m|min|maj|dim|aug|sus|add)?[0-9]*(\/[A-G][#b]?)?$/.test(t))) {
      tokens.forEach((t) => set.add(t))
    }
  }
  return [...set]
}

export const COMMON_PROGRESSIONS = [
  { name: 'I–V–vi–IV', chords: ['C', 'G', 'Am', 'F'] },
  { name: 'ii–V–I', chords: ['Dm', 'G', 'C'] },
  { name: 'I–vi–IV–V', chords: ['C', 'Am', 'F', 'G'] },
  { name: '12-bar blues', chords: ['C7', 'F7', 'G7'] },
  { name: 'Andalusian cadence', chords: ['Am', 'G', 'F', 'E'] },
]
export type ChordVoicing = Voicing
