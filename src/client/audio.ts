// The whole app plays through this one graph, so what is measured here is what the
// speakers get. Laptop speakers reproduce roughly 300 Hz - 4 kHz, so loudness is
// judged by band-limited RMS, not only by the transient peak.
import { chordNotes } from './chords'

const NOTE_PCS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

const RENDER_SECONDS = 2.6
const NOTE_TAIL = 3.2

export function chordMidiNotes(chord: string): number[] {
  return chordNotes(chord).map((n) => {
    const pc = NOTE_PCS.indexOf(n)
    return 60 + ((pc - 0 + 12) % 12)
  })
}

// Soft clip that thickens peaks instead of shaving them: tanh saturation adds
// harmonics in the 300 Hz - 4 kHz band, where small speakers live.
function softClipCurve() {
  const points = 2048
  const curve = new Float32Array(points)
  const k = 1.7
  const norm = Math.tanh(k)
  for (let i = 0; i < points; i++) {
    const x = (i / (points - 1)) * 2 - 1
    curve[i] = Math.tanh(k * x) / norm
  }
  return curve
}

// Master chain shared by every sound the app makes: volume slider -> soft clip ->
// destination. Levels are normalised per chord in scheduleStrum.
export function createMasterChain(ctx: BaseAudioContext, volume: number): GainNode {
  const bus = ctx.createGain()
  bus.gain.value = Math.max(0, volume)
  const shaper = ctx.createWaveShaper()
  shaper.curve = softClipCurve()
  shaper.oversample = '2x'
  // Trim the driven signal back below full scale so peaks stay around -1.5 dBFS.
  const out = ctx.createGain()
  out.gain.value = 0.84
  bus.connect(shaper).connect(out).connect(ctx.destination)
  return bus
}

// A strummed chord with body: each note is a detuned saw pair plus an octave
// layer, held for a second and then allowed to ring out. The long tail is what
// gives the chord sustained energy on small speakers.
export function scheduleStrum(
  ctx: BaseAudioContext,
  bus: AudioNode,
  chord: string,
  when: number,
  opts: { tail?: number; level?: number; up?: boolean } = {},
): void {
  const midis = chordMidiNotes(chord)
  if (!midis.length) return
  const tail = opts.tail ?? NOTE_TAIL
  const perNote = (1.05 / midis.length) * (opts.level ?? 1)
  // An up-strum sweeps the strings the other way, which is how it sounds.
  const ordered = opts.up ? [...midis].reverse() : midis
  ordered.forEach((m, i) => {
    const freq = 440 * Math.pow(2, (m - 69) / 12)
    const start = when + i * 0.014
    // Main saw, a detuned partner for thickness, and an octave for presence.
    const layers: { ratio: number; level: number }[] = [
      { ratio: 1, level: 1 },
      { ratio: 1.004, level: 0.7 },
      { ratio: 2, level: 0.5 },
    ]
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.Q.value = 0.9
    filter.frequency.setValueAtTime(4600, start)
    filter.frequency.exponentialRampToValueAtTime(2100, start + 2.4)
    filter.connect(bus)
    layers.forEach((layer) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sawtooth'
      osc.frequency.value = freq * layer.ratio
      const peak = perNote * layer.level
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(peak, start + 0.012)
      // Hold most of the attack level, then ring out instead of clicking shut.
      gain.gain.exponentialRampToValueAtTime(peak * 0.72, start + Math.min(1.0, tail * 0.35))
      gain.gain.exponentialRampToValueAtTime(0.0001, start + tail)
      osc.connect(gain).connect(filter)
      osc.start(start)
      osc.stop(start + tail + 0.05)
    })
  })
}

// A soft bass note under each chord, so the accompaniment has a bottom end instead
// of only mid-range strums.
export function scheduleBass(
  ctx: BaseAudioContext,
  bus: AudioNode,
  chord: string,
  when: number,
  level = 0.5,
): void {
  const midis = chordMidiNotes(chord)
  if (!midis.length) return
  const freq = 440 * Math.pow(2, (midis[0] - 12 - 69) / 12)
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = 'triangle'
  osc.frequency.value = freq
  gain.gain.setValueAtTime(0.0001, when)
  gain.gain.exponentialRampToValueAtTime(level, when + 0.02)
  gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.9)
  osc.connect(gain).connect(bus)
  osc.start(when)
  osc.stop(when + 0.95)
}

// The metronome keeps a low knock plus its bright tick, so it carries body in the
// same band instead of being a single high transient.
export function scheduleClick(ctx: BaseAudioContext, bus: AudioNode, when: number): void {
  const layers: { freq: number; level: number; length: number }[] = [
    { freq: 1400, level: 1.0, length: 0.14 },
    { freq: 700, level: 0.8, length: 0.2 },
  ]
  layers.forEach((layer) => {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.frequency.value = layer.freq
    gain.gain.setValueAtTime(0.0001, when)
    gain.gain.exponentialRampToValueAtTime(layer.level, when + 0.004)
    gain.gain.exponentialRampToValueAtTime(layer.level * 0.5, when + 0.03)
    gain.gain.exponentialRampToValueAtTime(0.0001, when + layer.length)
    osc.connect(gain).connect(bus)
    osc.start(when)
    osc.stop(when + layer.length + 0.02)
  })
}

export function playChord(
  ctx: BaseAudioContext,
  chord: string,
  when = ctx.currentTime,
  volume = 0.9,
): void {
  scheduleStrum(ctx, createMasterChain(ctx, volume), chord, when)
}

// The play-along accompaniment: a down/up strum pattern with a bass note, optional
// metronome click. This is the exact code the timeline plays, so it can be measured.
export function playChordPattern(
  ctx: BaseAudioContext,
  chord: string,
  when = ctx.currentTime,
  volume = 0.9,
  opts: { intervalMs?: number; click?: boolean } = {},
): void {
  const bus = createMasterChain(ctx, volume)
  const beat = (opts.intervalMs ?? 1000) / 1000 / 4 // eighth notes across two beats
  const pattern = [
    { at: 0, up: false, level: 1 },
    { at: beat, up: false, level: 0.85 },
    { at: beat * 2, up: true, level: 0.65 },
    { at: beat * 2.5, up: false, level: 0.8 },
    { at: beat * 3, up: true, level: 0.75 },
  ]
  pattern.forEach((step) => {
    scheduleStrum(ctx, bus, chord, when + step.at, {
      tail: Math.min(1.2, beat * 4.5),
      level: step.level,
      up: step.up,
    })
  })
  scheduleBass(ctx, bus, chord, when, 0.6)
  if (opts.click) scheduleClick(ctx, bus, when)
}

export function playChordWithClick(
  ctx: BaseAudioContext,
  chord: string,
  when = ctx.currentTime,
  volume = 0.9,
): void {
  const bus = createMasterChain(ctx, volume)
  scheduleStrum(ctx, bus, chord, when)
  scheduleClick(ctx, bus, when)
}

export function playMetronomeTick(ctx: BaseAudioContext, volume = 0.9): void {
  scheduleClick(ctx, createMasterChain(ctx, volume), ctx.currentTime)
}

type Stats = { peak: number; peakDb: number; rms: number; rmsDb: number }

function stats(data: Float32Array, from = 0, to = data.length): Stats {
  let peak = 0
  let sum = 0
  let count = 0
  const start = Math.max(0, Math.floor(from))
  const end = Math.min(data.length, Math.floor(to))
  for (let i = start; i < end; i++) {
    const v = Math.abs(data[i])
    if (v > peak) peak = v
    sum += data[i] * data[i]
    count++
  }
  const rms = count ? Math.sqrt(sum / count) : 0
  const db = (v: number) => 20 * Math.log10(v || 1e-9)
  return { peak, peakDb: db(peak), rms, rmsDb: db(rms) }
}

// Render the buffer through a 300 Hz - 4 kHz band-pass so the measurement matches
// what a laptop speaker can actually produce.
async function bandLimit(buffer: AudioBuffer): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(buffer.numberOfChannels, buffer.length, buffer.sampleRate)
  const src = ctx.createBufferSource()
  src.buffer = buffer
  const hp = ctx.createBiquadFilter()
  hp.type = 'highpass'
  hp.frequency.value = 300
  hp.Q.value = 0.707
  const lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 4000
  lp.Q.value = 0.707
  src.connect(hp)
  hp.connect(lp)
  lp.connect(ctx.destination)
  src.start(0)
  return ctx.startRendering()
}

export type AudioLevels = {
  peak: number
  peakDb: number
  rmsDb: number
  bandRmsDb: number
  bandSustainRmsDb: number
  bandActiveRmsDb: number
  peakOk: boolean
  loudEnough: boolean
  meetsTarget: boolean
}

// Render the same graph the buttons play, then report full-band and band-limited
// numbers over the whole envelope, the sustained body and the attack window.
export async function renderLevels(
  kind: 'chord' | 'chord+click' | 'pattern' | 'click',
  chord = 'C',
  volume = 0.9,
): Promise<AudioLevels> {
  const rate = 44100
  const ctx = new OfflineAudioContext(1, rate * RENDER_SECONDS, rate)
  if (kind === 'chord') playChord(ctx, chord, 0, volume)
  else if (kind === 'chord+click') playChordWithClick(ctx, chord, 0, volume)
  else if (kind === 'pattern') playChordPattern(ctx, chord, 0, volume, { intervalMs: 1000 })
  else playMetronomeTick(ctx, volume)
  const buffer = await ctx.startRendering()
  const full = stats(buffer.getChannelData(0))

  const band = await bandLimit(buffer)
  const bandData = band.getChannelData(0)
  const bandAll = stats(bandData)
  const bandSustain = stats(bandData, rate * 0.4, rate * 2.2)
  const bandActive = stats(bandData, 0, rate * 0.3)

  const peakOk = full.peakDb >= -4 && full.peakDb <= 0
  const loudEnough = bandAll.rmsDb >= -13
  return {
    peak: full.peak,
    peakDb: full.peakDb,
    rmsDb: full.rmsDb,
    bandRmsDb: bandAll.rmsDb,
    bandSustainRmsDb: bandSustain.rmsDb,
    bandActiveRmsDb: bandActive.rmsDb,
    peakOk,
    loudEnough,
    meetsTarget: peakOk && loudEnough,
  }
}
