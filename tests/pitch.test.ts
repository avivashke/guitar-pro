import { expect, test } from 'bun:test'
import { detectPitch, noteForFrequency } from '../src/shared/pitch'

// The tuner analyses a 4096-sample window (~85 ms at 48 kHz).
function sine(freq: number, sampleRate = 48000, length = 4096, amplitude = 0.4) {
  const samples = new Float32Array(length)
  for (let i = 0; i < length; i++)
    samples[i] = amplitude * Math.sin((2 * Math.PI * freq * i) / sampleRate)
  return samples
}

test('a guitar low E is detected as E2 within a few cents', () => {
  const reading = detectPitch(sine(82.41), 48000)
  expect(reading).not.toBeNull()
  expect(reading!.note).toBe('E')
  expect(reading!.octave).toBe(2)
  expect(reading!.freq).toBeCloseTo(82.41, 0)
  expect(Math.abs(reading!.cents)).toBeLessThanOrEqual(12)
})

test('concert A is detected as A4', () => {
  const reading = detectPitch(sine(440), 48000)
  expect(reading).not.toBeNull()
  expect(reading!.note).toBe('A')
  expect(reading!.octave).toBe(4)
  expect(reading!.freq).toBeCloseTo(440, 0)
  expect(Math.abs(reading!.cents)).toBeLessThanOrEqual(10)
})

test('an open A string is not reported an octave low', () => {
  const reading = detectPitch(sine(110), 48000)
  expect(reading).not.toBeNull()
  expect(reading!.note).toBe('A')
  expect(reading!.octave).toBe(2)
})

test('silence and room noise report nothing', () => {
  expect(detectPitch(new Float32Array(4096), 48000)).toBeNull()
  const quiet = sine(440, 48000, 4096, 0.001)
  expect(detectPitch(quiet, 48000)).toBeNull()
})

test('frequency to note conversion names octaves and cents', () => {
  expect(noteForFrequency(261.63)).toMatchObject({ note: 'C', octave: 4, cents: 0 })
  const sharp = noteForFrequency(445)
  expect(sharp.note).toBe('A')
  expect(sharp.cents).toBeGreaterThan(15)
})
