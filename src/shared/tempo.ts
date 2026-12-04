// How the generated accompaniment should feel, from the song's tempo. Slow songs get
// a wide, unhurried roll; mid-tempo songs a light pulse; fast songs a swing-ish
// off-beat touch. Pure so the mapping can be tested without an audio device.
export type PianoStyle = 'ballad' | 'pop' | 'jazz'

export function pianoStyleFor(bpm: number): PianoStyle {
  const tempo = bpm > 0 ? bpm : 120
  if (tempo < 76) return 'ballad'
  if (tempo > 132) return 'jazz'
  return 'pop'
}
