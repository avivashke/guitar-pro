// How the generated accompaniment should feel, from the song's tempo and meter.
// Slow songs get an unhurried comp; mid-tempo songs a steady pulse; fast songs (and
// jazz charts) get the off-beat push that makes a comp swing.

export type PianoStyle = 'ballad' | 'pop' | 'jazz'

export function pianoStyleFor(bpm: number): PianoStyle {
  const tempo = bpm > 0 ? bpm : 120
  if (tempo < 76) return 'ballad'
  if (tempo > 132) return 'jazz'
  return 'pop'
}

export type PianoHit = {
  /** Beats after the bar starts. */
  at: number
  /** Velocity relative to the change, 0..1. */
  level: number
}

/**
 * Where the block chords land inside one bar. The chart's meter decides the shape (a
 * waltz comps on 1 and 3, 6/8 on its two dotted-quarter groups), the tempo decides how
 * busy it is, and a chart that says "swing" pushes the off-beat later, which is what
 * separates a played comp from a quantised one.
 */
export function pianoComping(
  bpm: number,
  timeSignature?: string,
  feel: 'swing' | 'straight' = 'straight',
): { beatsPerBar: number; hits: PianoHit[] } {
  const match = /^\s*(\d+)\s*\/\s*(\d+)\s*$/.exec(timeSignature ?? '')
  const top = match ? Number(match[1]) : 4
  const bottom = match ? Number(match[2]) : 4
  const beatsPerBar = top > 0 && top <= 12 ? top : 4
  const swing = feel === 'swing' ? 0.09 : 0
  const style = pianoStyleFor(bpm)

  if (bottom === 8 && beatsPerBar % 3 === 0) {
    // 6/8 and 9/8 are felt in groups of three eighths: the second group starts late.
    return {
      beatsPerBar,
      hits: [
        { at: 0, level: 1 },
        { at: beatsPerBar / 2 + swing, level: 0.62 },
      ],
    }
  }
  if (beatsPerBar === 3) {
    return {
      beatsPerBar,
      hits: [
        { at: 0, level: 1 },
        { at: 2 + swing, level: 0.6 },
      ],
    }
  }
  if (beatsPerBar === 2) {
    return {
      beatsPerBar,
      hits: [
        { at: 0, level: 1 },
        { at: 1 + swing, level: 0.55 },
      ],
    }
  }
  if (style === 'jazz') {
    // The Charleston: the change, then the "and" of 2, with a softer answer near 4.
    return {
      beatsPerBar,
      hits: [
        { at: 0, level: 1 },
        { at: 1.5 + swing, level: 0.72 },
        { at: 3 + swing * 0.6, level: 0.4 },
      ],
    }
  }
  if (style === 'ballad') {
    return {
      beatsPerBar,
      hits: [
        { at: 0, level: 1 },
        { at: beatsPerBar / 2, level: 0.5 },
      ],
    }
  }
  return {
    beatsPerBar,
    hits: [
      { at: 0, level: 1 },
      { at: beatsPerBar / 2 + swing, level: 0.6 },
    ],
  }
}
