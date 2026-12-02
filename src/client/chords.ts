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

  // try positions: open (baseFret 1) and up the neck
  for (let base = 0; base <= 9; base++) {
    if (voicings.length >= maxVoicings * 3) break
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
        // compute fingers
        const fingers = assignFingers(current, base)
        const barres = detectBarres(current, base)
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

  // sort: prefer open strings, lower baseFret, more notes
  voicings.sort((a, b) => {
    const aOpen = a.frets.filter((f) => f === 0).length
    const bOpen = b.frets.filter((f) => f === 0).length
    if (bOpen !== aOpen) return bOpen - aOpen
    if (a.baseFret !== b.baseFret) return a.baseFret - b.baseFret
    const aPlayed = a.frets.filter((f) => f !== 'x').length
    const bPlayed = b.frets.filter((f) => f !== 'x').length
    return bPlayed - aPlayed
  })

  // dedup identical fret patterns
  const uniq: Voicing[] = []
  const seenFret = new Set<string>()
  for (const v of voicings) {
    const k = v.frets.join(',')
    if (seenFret.has(k)) continue
    seenFret.add(k)
    uniq.push(v)
    if (uniq.length >= maxVoicings) break
  }
  // relabel baseFret for open
  for (const v of uniq) {
    const played = v.frets.filter((f) => f !== 'x') as number[]
    const minF = played.length ? Math.min(...played) : 0
    if (minF === 0) v.baseFret = 1
    else v.baseFret = minF
  }
  return uniq.length ? uniq : [openVoicing(chordName, p!, pcs)]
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

function assignFingers(frets: (number | 'x')[], base: number): (number | null)[] {
  // simple: assign finger numbers by fret height within shape, 1..4
  // Open strings are not fretted, so they must not shift the lowest fretted note.
  const fretted = frets.filter((f) => f !== 'x' && f !== 0) as number[]
  const minF = fretted.length ? Math.min(...fretted) : 1
  const out: (number | null)[] = []
  for (const f of frets) {
    if (f === 'x') { out.push(null); continue }
    const ff = f as number
    if (ff === 0) { out.push(null); continue }
    // finger = fret - minF + 1, capped 4; same fret same finger
    let finger = ff - minF + 1
    if (finger < 1) finger = 1
    if (finger > 4) finger = 4
    out.push(finger)
  }
  return out
}

function detectBarres(frets: (number | 'x')[], base: number): { fret: number; from: number; to: number }[] {
  const barres: { fret: number; from: number; to: number }[] = []
  // find a fret value that appears on >=3 adjacent strings
  const played = frets.map((f, i) => ({ i, f }))
  const fretVals = new Set(frets.filter((f) => typeof f === 'number' && f > 0) as number[])
  for (const fv of fretVals) {
    const idxs = frets.map((f, i) => (f === fv ? i : -1)).filter((i) => i >= 0)
    if (idxs.length >= 3 && idxs[idxs.length - 1] - idxs[0] === idxs.length - 1) {
      barres.push({ fret: fv, from: idxs[0], to: idxs[idxs.length - 1] })
    }
  }
  return barres
}

// Transpose
export function transposeChord(name: string, semitones: number): string {
  const p = parseChord(name)
  if (!p) return name
  const ri = noteIndex(p.root)
  if (ri < 0) return name
  const newRoot = NOTE_NAMES[(ri + semitones + 120) % 12]
  let bassPart = ''
  if (p.bass) {
    const bi = noteIndex(p.bass)
    if (bi >= 0) bassPart = '/' + NOTE_NAMES[(bi + semitones + 120) % 12]
  }
  return newRoot + p.quality.suffix + bassPart
}

export function transposeSheet(text: string, semitones: number): string {
  // replace chord tokens in brackets or standalone? We'll replace bracketed chords [Am] and also inline chords.
  return text.replace(/\[([^\]]+)\]/g, (_, c) => '[' + transposeChord(c, semitones) + ']')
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
