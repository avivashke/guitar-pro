// The whole app plays through this one graph, so what is measured here is what the
// speakers get: strummed chord -> gain -> compressor -> limiter -> destination.
// A chord should sit close to full scale without ever hard-clipping.
import { chordNotes } from './chords'

const NOTE_PCS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

export function chordMidiNotes(chord: string): number[] {
  return chordNotes(chord).map((n) => {
    const pc = NOTE_PCS.indexOf(n)
    return 60 + ((pc - 0 + 12) % 12)
  })
}

// Master chain shared by every sound the app makes. The compressor evens out the
// summed chord tones, and the limiter holds the peak just under full scale so it is
// loud on laptop speakers without distorting.
export function createMasterChain(ctx: BaseAudioContext, volume: number): GainNode {
  const bus = ctx.createGain()
  bus.gain.value = Math.max(0, volume)

  const comp = ctx.createDynamicsCompressor()
  comp.threshold.value = -12
  comp.knee.value = 12
  comp.ratio.value = 5
  comp.attack.value = 0.003
  comp.release.value = 0.25

  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -2
  limiter.knee.value = 0
  limiter.ratio.value = 20
  limiter.attack.value = 0.001
  limiter.release.value = 0.1

  const out = ctx.createGain()
  out.gain.value = 1

  bus.connect(comp).connect(limiter).connect(out).connect(ctx.destination)
  return bus
}

// A strummed chord: a filtered sawtooth per note, spread a few milliseconds apart,
// with a long enough tail to hear the chord ring.
export function scheduleStrum(
  ctx: BaseAudioContext,
  bus: AudioNode,
  chord: string,
  when: number,
): void {
  const midis = chordMidiNotes(chord)
  if (!midis.length) return
  midis.forEach((m, i) => {
    const freq = 440 * Math.pow(2, (m - 69) / 12)
    const start = when + i * 0.018
    const osc = ctx.createOscillator()
    const filter = ctx.createBiquadFilter()
    const gain = ctx.createGain()
    osc.type = 'sawtooth'
    osc.frequency.value = freq
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(3000, start)
    filter.frequency.exponentialRampToValueAtTime(800, start + 0.9)
    // Full per-note level; the limiter downstream is what keeps the sum in range.
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(0.55, start + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 2.1)
    osc.connect(filter).connect(gain).connect(bus)
    osc.start(start)
    osc.stop(start + 2.2)
  })
}

export function scheduleClick(ctx: BaseAudioContext, bus: AudioNode, when: number): void {
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.frequency.value = 1200
  gain.gain.setValueAtTime(0.5, when)
  gain.gain.exponentialRampToValueAtTime(0.001, when + 0.04)
  osc.connect(gain).connect(bus)
  osc.start(when)
  osc.stop(when + 0.05)
}

export function playChord(
  ctx: BaseAudioContext,
  chord: string,
  when = ctx.currentTime,
  volume = 0.9,
): void {
  scheduleStrum(ctx, createMasterChain(ctx, volume), chord, when)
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
): void {
  scheduleClick(ctx, createMasterChain(ctx, volume), ctx.currentTime)
}

export type AudioLevels = {
  peak: number
  peakDb: number
  rms: number
  rmsDb: number
  meetsTarget: boolean
}

// Render the very same graph offline so the measured peak/RMS are real numbers, not
// an assumption. Target: peak at or above about -3 dBFS, and never over 0 dBFS.
export async function renderLevels(
  kind: 'chord' | 'chord+click' | 'click',
  chord = 'C',
  volume = 0.9,
): Promise<AudioLevels> {
  const rate = 44100
  const ctx = new OfflineAudioContext(1, rate * 2.6, rate)
  if (kind === 'chord') playChord(ctx, chord, 0, volume)
  else if (kind === 'chord+click') playChordWithClick(ctx, chord, 0, volume)
  else playMetronomeTick(ctx, volume)
  const buffer = await ctx.startRendering()
  const data = buffer.getChannelData(0)
  let peak = 0
  let sum = 0
  for (let i = 0; i < data.length; i++) {
    const v = Math.abs(data[i])
    if (v > peak) peak = v
    sum += data[i] * data[i]
  }
  const rms = Math.sqrt(sum / data.length)
  const toDb = (v: number) => 20 * Math.log10(v || 1e-9)
  const peakDb = toDb(peak)
  return {
    peak,
    peakDb,
    rms,
    rmsDb: toDb(rms),
    meetsTarget: peakDb >= -3 && peakDb <= 0,
  }
}
