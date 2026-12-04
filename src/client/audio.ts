// The whole app plays through this one graph, so what is measured here is what the
// speakers get. Strings are Karplus-Strong plucks: noise excitement through a damped
// delay line, which is how a real string decays. A live AnalyserNode sits on the same
// master chain so the UI's own Play button can be measured.
import { chordNotes, noteIndex } from './chords'
import type { PianoStyle } from '../shared/tempo'
import { pianoComping } from '../shared/tempo'

const NOTE_PCS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

const RENDER_SECONDS = 2.6
const NOTE_TAIL = 2.2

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
  const k = 1.5
  const norm = Math.tanh(k)
  for (let i = 0; i < points; i++) {
    const x = (i / (points - 1)) * 2 - 1
    curve[i] = Math.tanh(k * x) / norm
  }
  return curve
}

// ---------- Karplus-Strong plucked string ----------
const pluckCache = new Map<string, AudioBuffer>()

function makePluck(
  ctx: BaseAudioContext,
  freq: number,
  seconds: number,
  damping: number,
): AudioBuffer {
  const rate = ctx.sampleRate
  const length = Math.max(1, Math.ceil(rate * seconds))
  const buffer = ctx.createBuffer(1, length, rate)
  const data = buffer.getChannelData(0)
  const period = Math.max(2, Math.round(rate / freq))
  // Excitation: low-passed noise, so the pluck is bright but not a click.
  let prev = 0
  const brightness = 0.6
  for (let i = 0; i < period; i++) {
    const noise = Math.random() * 2 - 1
    prev = prev * (1 - brightness) + noise * brightness
    data[i] = prev
  }
  // Damped delay line: averaging two neighbours kills high harmonics first, which
  // is exactly how a plucked string loses its brightness as it rings.
  for (let i = period; i < length; i++) {
    const a = data[i - period]
    const b = period > 1 ? data[i - period + 1] : a
    data[i] = ((a + b) / 2) * damping
  }
  let peak = 0
  for (let i = 0; i < length; i++) {
    const v = Math.abs(data[i])
    if (v > peak) peak = v
  }
  if (peak > 0) {
    const scale = 0.9 / peak
    for (let i = 0; i < length; i++) data[i] *= scale
  }
  // Fade the very end so a stopped buffer never clicks.
  const fade = Math.min(length, Math.floor(rate * 0.06))
  for (let i = 0; i < fade; i++) data[length - 1 - i] *= i / fade
  return buffer
}

function pluckBuffer(
  ctx: BaseAudioContext,
  freq: number,
  seconds: number,
  damping: number,
): AudioBuffer {
  const key = `${ctx.sampleRate}:${Math.round(freq * 4)}:${seconds}:${damping}`
  const hit = pluckCache.get(key)
  if (hit) return hit
  const buffer = makePluck(ctx, freq, seconds, damping)
  pluckCache.set(key, buffer)
  return buffer
}

// ---------- Live meter ----------
let liveFull: AnalyserNode | null = null
let liveBand: AnalyserNode | null = null
let liveFullData: Float32Array<ArrayBuffer> | null = null
let liveBandData: Float32Array<ArrayBuffer> | null = null

const toDb = (v: number) => 20 * Math.log10(v || 1e-9)

// Read the analysers currently attached to the UI's master chain.
export function readLiveMeter(): { peakDb: number; bandRmsDb: number } | null {
  if (!liveFull || !liveBand || !liveFullData || !liveBandData) return null
  liveFull.getFloatTimeDomainData(liveFullData)
  liveBand.getFloatTimeDomainData(liveBandData)
  let peak = 0
  for (let i = 0; i < liveFullData.length; i++) {
    const v = Math.abs(liveFullData[i])
    if (v > peak) peak = v
  }
  let sum = 0
  for (let i = 0; i < liveBandData.length; i++) sum += liveBandData[i] * liveBandData[i]
  const rms = Math.sqrt(sum / liveBandData.length)
  return { peakDb: toDb(peak), bandRmsDb: toDb(rms) }
}

// Poll the live graph while real playback runs, and report the loudest peak plus
// the average guitar-band level across the recording. Sampling the AnalyserNode
// sees exactly the samples the UI's own graph is producing.
export async function recordLive(
  ms = 2600,
): Promise<{ maxPeakDb: number; avgBandRmsDb: number; samples: number }> {
  let maxPeak = 0
  let bandSum = 0
  let bandCount = 0
  const started = performance.now()
  while (performance.now() - started < ms) {
    const reading = readLiveMeter()
    if (reading) {
      maxPeak = Math.max(maxPeak, reading.peakDb)
      if (reading.bandRmsDb > -180) {
        bandSum += Math.pow(10, reading.bandRmsDb / 20)
        bandCount++
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 40))
  }
  const avg = bandCount ? bandSum / bandCount : 0
  return {
    maxPeakDb: maxPeak,
    avgBandRmsDb: toDb(avg),
    samples: bandCount,
  }
}

// Master chain shared by every sound the app makes: volume slider -> soft clip ->
// full-band analyser -> speakers, with a band-limited analyser tapped off the same
// point. The band branch is muted so it measures without doubling the audio.
type MasterChain = { bus: GainNode; out: GainNode }
const masterChains = new WeakMap<BaseAudioContext, MasterChain>()

export function createMasterChain(ctx: BaseAudioContext, volume: number): GainNode {
  // One chain per context: every strum and chord shares the same soft clip and output,
  // so overlapping tails cannot sum past full scale at the destination.
  const existing = masterChains.get(ctx)
  if (existing) {
    existing.bus.gain.setValueAtTime(Math.max(0, volume), ctx.currentTime)
    return existing.bus
  }
  const bus = ctx.createGain()
  bus.gain.value = Math.max(0, volume)
  const shaper = ctx.createWaveShaper()
  shaper.curve = softClipCurve()
  shaper.oversample = '2x'
  const out = ctx.createGain()
  out.gain.value = 0.84
  bus.connect(shaper).connect(out)

  const full = ctx.createAnalyser()
  full.fftSize = 2048
  out.connect(full)
  full.connect(ctx.destination)

  const hp = ctx.createBiquadFilter()
  hp.type = 'highpass'
  hp.frequency.value = 300
  hp.Q.value = 0.707
  const lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 4000
  lp.Q.value = 0.707
  const band = ctx.createAnalyser()
  band.fftSize = 2048
  const muted = ctx.createGain()
  muted.gain.value = 0
  out.connect(hp)
  hp.connect(lp)
  lp.connect(band)
  band.connect(muted)
  muted.connect(ctx.destination)

  masterChains.set(ctx, { bus, out })
  liveFull = full
  liveBand = band
  liveFullData = new Float32Array(full.fftSize)
  liveBandData = new Float32Array(band.fftSize)
  return bus
}

// A strummed chord of plucked strings. Every string gets its own start time, a tiny
// random detune/pause, and a natural string decay; up-strums sweep the other way.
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
  const level = opts.level ?? 1
  const ordered = opts.up ? [...midis].reverse() : midis
  const amp = (2.2 / Math.sqrt(midis.length)) * level
  // Body resonance: a quiet sustained layer under the pluck, the way a guitar's
  // soundboard keeps ringing after the string is struck. This is what carries the
  // chord in the 300 Hz - 4 kHz band without turning the strum into a synth pad.
  const bodyAmp = (1.25 / midis.length) * level
  ordered.forEach((m, i) => {
    const freq = 440 * Math.pow(2, (m - 69) / 12)
    const jitter = (Math.random() - 0.5) * 0.007
    const start = Math.max(0, when + i * (opts.up ? 0.011 : 0.013) + jitter)

    const buffer = pluckBuffer(ctx, freq, Math.min(1.4, tail + 0.2), 0.985)
    const src = ctx.createBufferSource()
    src.buffer = buffer
    // Slight detune per string so repeated strums are never identical.
    src.playbackRate.value = 1 + (Math.random() - 0.5) * 0.004
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(amp, start + 0.008)
    gain.gain.setValueAtTime(amp, start + Math.min(0.1, tail * 0.08))
    gain.gain.exponentialRampToValueAtTime(0.0001, start + tail)
    src.connect(gain).connect(bus)
    src.start(start)
    src.stop(start + tail + 0.05)

    // The body follows each string's own pitch, with an octave for presence on
    // small speakers and a slow swell so it never sounds like a flat tone.
    ;[
      { ratio: 1, level: 1 },
      { ratio: 2, level: 0.35 },
    ].forEach((layer) => {
      const osc = ctx.createOscillator()
      const bodyGain = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.value = freq * layer.ratio
      const peak = bodyAmp * layer.level
      bodyGain.gain.setValueAtTime(0.0001, start)
      bodyGain.gain.exponentialRampToValueAtTime(peak, start + 0.03)
      bodyGain.gain.exponentialRampToValueAtTime(peak * 0.5, start + 0.35)
      bodyGain.gain.exponentialRampToValueAtTime(peak * 0.55, start + Math.min(1.2, tail * 0.6))
      bodyGain.gain.exponentialRampToValueAtTime(0.0001, start + tail)
      osc.connect(bodyGain).connect(bus)
      osc.start(start)
      osc.stop(start + tail + 0.05)
    })
  })
}

// A plucked bass string under each chord, so the accompaniment has a bottom end.
export function scheduleBass(
  ctx: BaseAudioContext,
  bus: AudioNode,
  chord: string,
  when: number,
  level = 0.6,
): void {
  const midis = chordMidiNotes(chord)
  if (!midis.length) return
  const freq = 440 * Math.pow(2, (midis[0] - 12 - 69) / 12)
  const buffer = pluckBuffer(ctx, freq, 1.8, 0.995)
  const src = ctx.createBufferSource()
  src.buffer = buffer
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, when)
  gain.gain.exponentialRampToValueAtTime(level, when + 0.01)
  gain.gain.exponentialRampToValueAtTime(0.0001, when + 1.4)
  src.connect(gain).connect(bus)
  src.start(when)
  src.stop(when + 1.45)
}

// The metronome keeps a low knock plus its bright tick.
export function scheduleClick(
  ctx: BaseAudioContext,
  bus: AudioNode,
  when: number,
  accent = false,
): void {
  // The first beat of the bar is higher so the pulse is audible without a screen.
  const layers: { freq: number; level: number; length: number }[] = accent
    ? [
        { freq: 1760, level: 1.0, length: 0.14 },
        { freq: 880, level: 0.8, length: 0.2 },
      ]
    : [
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

export function playMetronomeTick(
  ctx: BaseAudioContext,
  volume = 0.9,
  accent = false,
): void {
  scheduleClick(ctx, createMasterChain(ctx, volume), ctx.currentTime, accent)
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
  return { peak, peakDb: toDb(peak), rms, rmsDb: toDb(rms) }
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
  decayDb: number[]
  peakOk: boolean
  loudEnough: boolean
  meetsTarget: boolean
}

// Render the same graph the buttons play, then report full-band and band-limited
// numbers, including a decay trace for a single strum.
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
  // Level in four short windows of a single strum: the number must fall.
  const decayDb = [
    [0.02, 0.07],
    [0.12, 0.17],
    [0.27, 0.32],
    [0.52, 0.57],
  ].map(([from, to]) => stats(bandData, rate * from, rate * to).rmsDb)

  const peakOk = full.peakDb >= -4 && full.peakDb <= 0
  const loudEnough = bandAll.rmsDb >= -13
  return {
    peak: full.peak,
    peakDb: full.peakDb,
    rmsDb: full.rmsDb,
    bandRmsDb: bandAll.rmsDb,
    bandSustainRmsDb: bandSustain.rmsDb,
    bandActiveRmsDb: bandActive.rmsDb,
    decayDb,
    peakOk,
    loudEnough,
    meetsTarget: peakOk && loudEnough,
  }
}

// Render a chord progression exactly the way the play-along plays it, so a sequence
// of chord changes can be measured on the same graph the UI uses.
export type ProgressionLevels = {
  peakDb: number
  bandRmsDb: number
  perChord: { chord: string; peakDb: number; bandRmsDb: number }[]
}

export async function renderProgression(
  chords: string[],
  volume = 0.9,
  intervalMs = 1000,
): Promise<ProgressionLevels> {
  const rate = 44100
  const seconds = (chords.length * intervalMs) / 1000 + 1
  const ctx = new OfflineAudioContext(1, Math.ceil(rate * seconds), rate)
  chords.forEach((chord, i) =>
    playChordPattern(ctx, chord, (i * intervalMs) / 1000, volume, { intervalMs }),
  )
  const buffer = await ctx.startRendering()
  const fullData = buffer.getChannelData(0)
  const band = await bandLimit(buffer)
  const bandData = band.getChannelData(0)
  return {
    peakDb: stats(fullData).peakDb,
    bandRmsDb: stats(bandData).rmsDb,
    perChord: chords.map((chord, i) => ({
      chord,
      peakDb: stats(fullData, rate * ((i * intervalMs) / 1000), rate * (((i + 1) * intervalMs) / 1000))
        .peakDb,
      bandRmsDb: stats(
        bandData,
        rate * ((i * intervalMs) / 1000),
        rate * (((i + 1) * intervalMs) / 1000),
      ).rmsDb,
    })),
  }
}

// ---------- Piano voice ----------
// The accompaniment used when a song has no recording to follow. It is deliberately
// soft: additive piano-like partials with a long decay, a gentle low-pass and a short
// room reverb, so the chords sit under the voice instead of strumming over it.

const pianoNotes = new WeakMap<BaseAudioContext, Map<string, AudioBuffer>>()
const pianoBuses = new WeakMap<BaseAudioContext, GainNode>()
const pianoRooms = new WeakMap<BaseAudioContext, AudioBuffer>()

/** Deterministic noise: a cached note has to sound the same every time it is reused. */
function pianoNoise(seed: number): number {
  const x = Math.sin(seed * 12.9898) * 43758.5453
  return x - Math.floor(x)
}

function pianoBuffer(ctx: BaseAudioContext, freq: number, seconds: number): AudioBuffer {
  // 16 kHz is plenty under a 7 kHz low-pass and keeps the additive synthesis cheap
  // enough to generate a chord's worth of notes while the transport is starting.
  const rate = Math.min(16000, ctx.sampleRate)
  let cache = pianoNotes.get(ctx)
  if (!cache) {
    cache = new Map()
    pianoNotes.set(ctx, cache)
  }
  const key = `${Math.round(freq * 10)}:${seconds.toFixed(2)}`
  const hit = cache.get(key)
  if (hit) return hit

  const length = Math.max(1, Math.ceil(rate * seconds))
  const buffer = ctx.createBuffer(1, length, rate)
  const data = buffer.getChannelData(0)

  // A real note is two or three strings tuned a hair apart, so every partial beats
  // slowly against its twin. That shimmer is most of what makes a piano sound like a
  // piano rather than an organ; the effect is wider down in the bass.
  const detune = 0.0004 + 0.0011 * Math.min(1, 180 / freq)
  // Low strings ring far longer than high ones.
  const ring = Math.min(3.2, Math.max(0.7, 2.6 * Math.pow(220 / freq, 0.42)))
  const partials: { n: number; gain: number; decay: number }[] = []
  for (let n = 1; n <= 10; n++) {
    if (freq * n > rate * 0.44) break
    // The hammer strikes a little off centre, which cancels every eighth partial: a
    // small, unmistakable part of the piano's colour.
    if (n % 8 === 0) continue
    partials.push({
      n,
      gain: 1 / Math.pow(n, 1.35),
      // Upper partials die first, and quickly.
      decay: ring / (1 + 0.45 * (n - 1)),
    })
  }
  const attack = Math.max(1, Math.floor(rate * 0.004))
  const fade = Math.floor(rate * 0.05)
  for (const partial of partials) {
    const stretch = 1 + 0.00042 * partial.n * partial.n // string inharmonicity
    // Only the body of the tone is doubled: the top partials stay single strings.
    const strings = partial.n <= 4 ? [1 - detune, 1 + detune] : [1]
    for (const ratio of strings) {
      const omega = 2 * Math.PI * freq * ratio * partial.n * stretch
      const phase = pianoNoise(freq * 0.37 + partial.n * 3.1 + ratio * 11) * Math.PI * 2
      const amp = partial.gain / strings.length
      // Two stages: a bright "prompt" sound that dies fast, over a long aftersound.
      // One exponential alone is what makes sampled synths sound flat.
      // Both are stepped by multiplication and the sine by a recurrence, so generating
      // a note stays fast enough to happen while the transport is starting.
      const step = omega / rate
      let a = 0.68 * amp
      let b = 0.32 * amp
      const aStep = Math.exp(-1 / (rate * partial.decay * 0.32))
      const bStep = Math.exp(-1 / (rate * partial.decay))
      const twoCos = 2 * Math.cos(step)
      let prev = Math.sin(phase)
      let cur = Math.sin(step + phase)
      for (let i = 0; i < length; i++) {
        const rise = i < attack ? i / attack : 1
        const tail = i > length - fade ? (length - i) / fade : 1
        data[i] += (a + b) * rise * tail * prev
        const next = twoCos * cur - prev
        prev = cur
        cur = next
        a *= aStep
        b *= bStep
      }
    }
  }
  // Hammer and felt: a couple of milliseconds of dull noise at the attack, which the
  // ear reads as a key being struck instead of a tone switching on.
  const clickLength = Math.min(length, Math.floor(rate * 0.018))
  let felt = 0
  for (let i = 0; i < clickLength; i++) {
    const t = i / rate
    felt = felt * 0.7 + (pianoNoise(i * 5.3 + freq) * 2 - 1) * 0.3
    data[i] += felt * Math.exp(-t / 0.0035) * 0.16
  }
  let peak = 0
  for (let i = 0; i < length; i++) peak = Math.max(peak, Math.abs(data[i]))
  const norm = peak > 0 ? 0.7 / peak : 1
  for (let i = 0; i < length; i++) data[i] *= norm
  cache.set(key, buffer)
  return buffer
}

// A small, slightly live room: a wooden floor and a close wall rather than a hall.
// Early reflections give the chords a place to sit; the tail is kept short so the
// accompaniment never smears the next change.
function pianoRoom(ctx: BaseAudioContext): AudioBuffer {
  const cached = pianoRooms.get(ctx)
  if (cached) return cached
  const rate = ctx.sampleRate
  const length = Math.ceil(rate * 1.9)
  const buffer = ctx.createBuffer(2, length, rate)
  const reflections = [
    { at: 0.009, gain: 0.5 },
    { at: 0.017, gain: 0.38 },
    { at: 0.029, gain: 0.26 },
    { at: 0.043, gain: 0.18 },
  ]
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel)
    for (let i = 0; i < length; i++) {
      const t = i / rate
      data[i] = (Math.random() * 2 - 1) * Math.exp(-t / 0.5) * 0.42
    }
    for (const reflection of reflections) {
      const index = Math.floor(rate * (reflection.at + channel * 0.0017))
      if (index < length) data[index] += reflection.gain * (channel ? -1 : 1)
    }
  }
  pianoRooms.set(ctx, buffer)
  return buffer
}

function pianoBus(ctx: BaseAudioContext, volume: number): GainNode {
  const master = createMasterChain(ctx, volume)
  const existing = pianoBuses.get(ctx)
  if (existing) return existing
  const input = ctx.createGain()
  // Keep the very bottom out of the way of the guitar and take the fizz off the top;
  // the per-note filter decides how bright each individual hit is.
  const rumble = ctx.createBiquadFilter()
  rumble.type = 'highpass'
  rumble.frequency.value = 42
  rumble.Q.value = 0.7
  const lowpass = ctx.createBiquadFilter()
  lowpass.type = 'lowpass'
  lowpass.frequency.value = 6800
  lowpass.Q.value = 0.35
  const dry = ctx.createGain()
  dry.gain.value = 0.8
  const wet = ctx.createGain()
  wet.gain.value = 0.26
  const verb = ctx.createConvolver()
  verb.buffer = pianoRoom(ctx)
  input.connect(rumble).connect(lowpass)
  lowpass.connect(dry).connect(master)
  lowpass.connect(verb).connect(wet).connect(master)
  pianoBuses.set(ctx, input)
  return input
}

function schedulePianoNote(
  ctx: BaseAudioContext,
  bus: AudioNode,
  midi: number,
  when: number,
  level: number,
  seconds: number,
): void {
  const freq = 440 * Math.pow(2, (midi - 69) / 12)
  const src = ctx.createBufferSource()
  src.buffer = pianoBuffer(ctx, freq, seconds)
  // How hard the key is hit decides how open the tone is: a soft chord stays round and
  // dark, an accent gets the edge of the hammer.
  const tone = ctx.createBiquadFilter()
  tone.type = 'lowpass'
  tone.frequency.value = 800 + 3600 * Math.min(1, Math.max(0, level) / 0.85)
  tone.Q.value = 0.5
  // The keyboard has width: bass sits left, melody right.
  const pan = ctx.createStereoPanner()
  pan.pan.value = Math.max(-0.32, Math.min(0.32, (midi - 60) / 54))
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, when)
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, level), when + 0.008)
  // Hold the natural decay of the string, then let the damper settle it instead of
  // chopping the tail off.
  const release = when + Math.max(0.05, seconds * 0.82)
  gain.gain.setValueAtTime(Math.max(0.0002, level), release)
  gain.gain.exponentialRampToValueAtTime(0.0001, when + seconds)
  src.connect(tone).connect(pan).connect(gain).connect(bus)
  src.start(when)
  src.stop(when + seconds + 0.06)
}

// A close, root-position voicing from C3 up. The old chord-tone map put every tone in
// one octave in symbol order, so a Bb chord could sit above its own third; a hand on
// keys needs the root on the bottom and the rest stacked above it.
export function pianoVoicing(chord: string, color = false): number[] {
  const pcs = chordNotes(chord)
    .map((name) => noteIndex(name))
    .filter((pc) => pc >= 0)
  if (!pcs.length) return []
  const root = pcs[0]
  const base = 48 + root // the root lands in the C3 octave
  const voiced: number[] = []
  for (const pc of pcs) {
    const midi = base + ((pc - root + 12) % 12)
    if (!voiced.includes(midi)) voiced.push(midi)
  }
  voiced.sort((a, b) => a - b)

  // Jazz colour: a ninth on top of a plain seventh chord, and no fifth underneath it
  // (the bass has the root, the third and seventh carry the harmony). Altered chords
  // keep exactly what the chart asked for.
  if (color) {
    const altered = /(?:b|#)(?:5|9|11|13)|alt|dim|°|ø/.test(chord)
    // A ninth written right next to the root turns to mud down there; lift any tone
    // that sits inside a whole step of the root an octave, so it rings on top.
    for (let i = 0; i < voiced.length; i++) {
      if (voiced[i]! > base && voiced[i]! < base + 4) voiced[i] = voiced[i]! + 12
    }
    voiced.sort((a, b) => a - b)
    if (voiced.length >= 4) {
      const fifth = voiced.indexOf(base + 7)
      if (fifth >= 0) voiced.splice(fifth, 1)
    }
    if (/7/.test(chord) && !/9/.test(chord) && !altered) {
      const ninth = base + 14
      if (!voiced.some((midi) => (midi - ninth) % 12 === 0)) voiced.push(ninth)
    }
    voiced.sort((a, b) => a - b)
  }
  return voiced
}

// One piano chord struck as a block: every tone starts at the same instant, the way a
// hand lands on the keys, with the bass note under it. `spread` stays available for a
// deliberate roll, but the default is a flat, full chord.
export function schedulePianoChord(
  ctx: BaseAudioContext,
  bus: AudioNode,
  chord: string,
  when: number,
  opts: {
    level?: number
    seconds?: number
    spread?: number
    bass?: boolean
    color?: boolean
  } = {},
): void {
  const midis = pianoVoicing(chord, opts.color === true)
  if (!midis.length) return
  const level = opts.level ?? 0.5
  const seconds = opts.seconds ?? 2.4
  const spread = opts.spread ?? 0
  midis.forEach((midi, i) => {
    // A hand never lands on every key at the same microsecond, and it never hits each
    // one with the same force. A few milliseconds and a touch of velocity variation is
    // the difference between a played chord and a triggered one.
    const human = spread ? i * spread : Math.max(0, pianoNoise(midi * 3.1) * 0.006 + i * 0.0012)
    const touch = level * (0.9 + 0.18 * pianoNoise(midi * 7.7))
    schedulePianoNote(ctx, bus, midi, when + human, touch, seconds)
  })
  if (opts.bass !== false) {
    const bass = Math.max(28, midis[0] - 12)
    // The left hand lands just before the rest of the chord.
    schedulePianoNote(ctx, bus, bass, when + 0.004, level * 0.6, seconds + 0.35)
  }
}

// The accompaniment for a song without a recording: full block chords, comped on the
// rhythm the song's own meter and tempo imply. Each hit is a whole chord (no roll, no
// strum), voiced close, and released before the next one so repeated hits stay clear.
export function playPianoPattern(
  ctx: BaseAudioContext,
  chord: string,
  when = ctx.currentTime,
  volume = 0.9,
  opts: {
    intervalMs?: number
    bpm?: number
    style?: PianoStyle
    timeSignature?: string
    swing?: boolean
  } = {},
): void {
  const bus = pianoBus(ctx, volume)
  const interval = Math.max(0.25, (opts.intervalMs ?? 2000) / 1000)
  const bpm = opts.bpm && opts.bpm > 0 ? opts.bpm : 120
  const style = opts.style ?? 'pop'
  const comp = pianoComping(
    bpm,
    opts.timeSignature,
    opts.swing ? 'swing' : 'straight',
  )
  const color = style === 'jazz'
  comp.hits.forEach((hit, index) => {
    // Beats become a fraction of the chord's own length, so a chord that lasts half a
    // bar still gets the same shape as one that fills the bar.
    const at = (hit.at / comp.beatsPerBar) * interval
    if (at >= interval - 0.01) return
    const next = comp.hits[index + 1]
      ? (comp.hits[index + 1].at / comp.beatsPerBar) * interval
      : interval
    const gap = Math.max(0.12, next - at)
    schedulePianoChord(ctx, bus, chord, when + at, {
      level: 0.9 * hit.level,
      seconds: Math.min(3.6, Math.max(0.9, gap * 2.1)),
      color,
      bass: index === 0,
    })
  })
}

export function playPianoChord(
  ctx: BaseAudioContext,
  chord: string,
  when = ctx.currentTime,
  volume = 0.9,
): void {
  schedulePianoChord(ctx, pianoBus(ctx, volume), chord, when, { level: 0.7, color: true })
}
