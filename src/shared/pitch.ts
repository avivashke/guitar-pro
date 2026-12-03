// Monophonic pitch detection for the tuner. Kept out of the component so the maths
// can be tested with synthetic tones instead of a microphone.

export const TUNER_NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

export function noteForFrequency(freq: number): Omit<PitchReading, 'freq' | 'rms'> {
  const midi = 12 * Math.log2(freq / 440) + 69
  const rounded = Math.round(midi)
  return {
    note: TUNER_NOTES[((rounded % 12) + 12) % 12],
    octave: Math.floor(rounded / 12) - 1,
    cents: Math.round((midi - rounded) * 100),
  }
}

export type PitchReading = {
  freq: number
  note: string
  octave: number
  cents: number
  rms: number
}

const MIN_RMS = 0.008

export function detectPitch(samples: Float32Array, sampleRate: number): PitchReading | null {
  let energy = 0
  for (let i = 0; i < samples.length; i++) energy += samples[i] * samples[i]
  const rms = Math.sqrt(energy / samples.length)
  if (rms < MIN_RMS) return null

  const minLag = Math.max(2, Math.floor(sampleRate / 1200))
  const maxLag = Math.min(samples.length - 2, Math.floor(sampleRate / 60))
  if (maxLag <= minLag) return null

  // Coarse pass every 4th lag, then a fine pass around the winner: correlating every
  // lag at every frame is what makes a tuner eat the main thread.
  const corr = new Float32Array(maxLag + 2)
  const seen = new Uint8Array(maxLag + 2)
  const correlation = (lag: number) => {
    if (!seen[lag]) {
      let sum = 0
      for (let i = 0; i < samples.length - lag; i += 2) sum += samples[i] * samples[i + lag]
      corr[lag] = sum / (samples.length - lag)
      seen[lag] = 1
    }
    return corr[lag]
  }

  let best = 0
  let bestLag = minLag
  for (let lag = minLag; lag <= maxLag; lag += 4) {
    const value = correlation(lag)
    if (value > best) {
      best = value
      bestLag = lag
    }
  }
  if (best <= 0.0005) return null

  for (let lag = Math.max(minLag, bestLag - 6); lag <= Math.min(maxLag, bestLag + 6); lag++) {
    const value = correlation(lag)
    if (value > best) {
      best = value
      bestLag = lag
    }
  }

  // Every multiple of the period correlates just as strongly, so the global maximum
  // can sit at 7x the period. Take the smallest lag that is still a local peak close
  // to the best correlation: that is the fundamental, not an octave below it.
  let lag = bestLag
  for (let candidate = minLag + 4; candidate < bestLag; candidate += 4) {
    const value = correlation(candidate)
    if (value < best * 0.9) continue
    if (value >= correlation(candidate - 4) && value >= correlation(candidate + 4)) {
      lag = candidate
      break
    }
  }
  // Refine around that peak, then interpolate between samples for cents accuracy.
  let peakLag = lag
  let peakValue = correlation(lag)
  for (let candidate = Math.max(minLag, lag - 4); candidate <= Math.min(maxLag, lag + 4); candidate++) {
    const value = correlation(candidate)
    if (value > peakValue) {
      peakValue = value
      peakLag = candidate
    }
  }
  const y1 = correlation(Math.max(minLag, peakLag - 1))
  const y3 = correlation(Math.min(maxLag, peakLag + 1))
  const denom = y1 - 2 * peakValue + y3
  const offset = denom !== 0 ? (0.5 * (y1 - y3)) / denom : 0
  lag = peakLag + (Math.abs(offset) < 1 ? offset : 0)

  const freq = sampleRate / lag
  if (!Number.isFinite(freq) || freq < 55 || freq > 1300) return null
  return { freq, rms, ...noteForFrequency(freq) }
}
