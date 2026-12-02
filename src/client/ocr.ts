// OCR for the documents that carry no text layer: photos, screenshots and scanned
// PDFs. The image is cleaned up (upscale, greyscale, contrast, deskew) and then read
// in the browser, and the recognised words are handed back in the same shape pdf.js
// produces, so every chord rule in `import.ts` keeps working unchanged.
//
// tesseract.js is imported lazily, so the initial bundle stays as small as before and
// a normal text PDF or TXT never downloads the OCR engine.

import { composeOcrLines, ocrBlocksToLines } from './import'
import type { PdfTextItem } from './import'

export type OcrProgress = (label: string, ratio: number) => void

// ---------- Drawing helpers (browser only) ----------

function makeCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  return canvas
}

function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('canvas 2d context unavailable')
  return ctx
}

export async function canvasFromImage(blob: Blob | string): Promise<HTMLCanvasElement> {
  const source = typeof blob === 'string' ? blob : URL.createObjectURL(blob)
  try {
    const image = new Image()
    image.decoding = 'async'
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('image could not be decoded'))
      image.src = source
    })
    const canvas = makeCanvas(image.naturalWidth, image.naturalHeight)
    context2d(canvas).drawImage(image, 0, 0)
    return canvas
  } finally {
    if (typeof blob !== 'string') URL.revokeObjectURL(source)
  }
}

/** Render one PDF page to a canvas big enough for OCR. */
export async function renderPdfPageToCanvas(page: any, scale = 2): Promise<HTMLCanvasElement> {
  const viewport = page.getViewport({ scale })
  const canvas = makeCanvas(viewport.width, viewport.height)
  await page.render({ canvas, viewport, canvasContext: context2d(canvas) }).promise
  return canvas
}

/**
 * Upscale, greyscale, stretch the contrast and sharpen. Printed chord sheets are
 * low-contrast photos often taken at an angle; this makes the letters solid black
 * on white, which is what the recogniser wants.
 */
export function enhanceCanvas(source: HTMLCanvasElement, targetWidth = 2400): HTMLCanvasElement {
  const ratio = source.width > 0 ? targetWidth / source.width : 1
  const width = Math.max(source.width, Math.min(targetWidth, Math.round(source.width * Math.min(3, ratio))))
  const height = Math.round((source.height / Math.max(1, source.width)) * width)
  const canvas = makeCanvas(width, height)
  const ctx = context2d(canvas)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, 0, 0, width, height)

  const frame = ctx.getImageData(0, 0, width, height)
  const data = frame.data
  const pixels = width * height
  const grey = new Float32Array(pixels)
  const histogram = new Uint32Array(256)

  for (let i = 0; i < pixels; i++) {
    const value = (data[i * 4] * 299 + data[i * 4 + 1] * 587 + data[i * 4 + 2] * 114) / 1000
    grey[i] = value
    histogram[Math.min(255, Math.max(0, Math.round(value)))]++
  }

  // 2nd..98th percentile stretch: ignores a dark photo border and blown highlights.
  const lowTarget = pixels * 0.02
  const highTarget = pixels * 0.98
  let low = 0
  let high = 255
  let running = 0
  for (let value = 0; value < 256; value++) {
    running += histogram[value]
    if (running >= lowTarget) {
      low = value
      break
    }
  }
  running = 0
  for (let value = 0; value < 256; value++) {
    running += histogram[value]
    if (running >= highTarget) {
      high = value
      break
    }
  }
  const span = Math.max(16, high - low)
  let threshold = 128

  // Sharpen with a light unsharp kernel, clamped to the byte range.
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = y * width + x
      const center = grey[index]
      let value = center
      if (x > 0 && y > 0 && x < width - 1 && y < height - 1) {
        const around =
          grey[index - 1] + grey[index + 1] + grey[index - width] + grey[index + width]
        value = center * 1.6 - around * 0.15
      }
      value = ((value - low) / span) * 255
      value = value < 0 ? 0 : value > 255 ? 255 : value
      const offset = index * 4
      data[offset] = value
      data[offset + 1] = value
      data[offset + 2] = value
      data[offset + 3] = 255
    }
  }
  // Otsu: the threshold that splits ink from paper with the least mixing, so the
  // letters are solid black and the page is white before recognition.
  const histogramStretched = new Uint32Array(256)
  for (let i = 0; i < pixels; i++) histogramStretched[data[i * 4]]++
  let total = 0
  for (let value = 0; value < 256; value++) total += value * histogramStretched[value]
  let sumBack = 0
  let weightBack = 0
  let best = 0
  for (let value = 0; value < 256; value++) {
    weightBack += histogramStretched[value]
    if (weightBack === 0) continue
    const weightFore = pixels - weightBack
    if (weightFore === 0) break
    sumBack += value * histogramStretched[value]
    const meanBack = sumBack / weightBack
    const meanFore = (total - sumBack) / weightFore
    const between = weightBack * weightFore * (meanBack - meanFore) ** 2
    if (between > best) {
      best = between
      threshold = value
    }
  }
  for (let i = 0; i < pixels; i++) {
    const offset = i * 4
    const value = data[offset] < threshold ? 0 : 255
    data[offset] = value
    data[offset + 1] = value
    data[offset + 2] = value
  }
  ctx.putImageData(frame, 0, 0)
  return canvas
}

/**
 * Find the page's rotation by testing which shear angle lines up the most ink into
 * rows; returns the angle in degrees to rotate the page back by.
 */
export function detectSkew(source: HTMLCanvasElement): number {
  const width = Math.min(700, source.width)
  const scale = width / Math.max(1, source.width)
  const canvas = makeCanvas(width, source.height * scale)
  const ctx = context2d(canvas)
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height)

  const height = canvas.height
  const frame = ctx.getImageData(0, 0, width, height).data
  const ink = new Uint8Array(width * height)
  let total = 0
  for (let i = 0; i < width * height; i++) {
    total += (frame[i * 4] * 299 + frame[i * 4 + 1] * 587 + frame[i * 4 + 2] * 114) / 1000
  }
  const threshold = Math.max(45, (total / (width * height)) * 0.8)
  for (let i = 0; i < width * height; i++) {
    const value = (frame[i * 4] * 299 + frame[i * 4 + 1] * 587 + frame[i * 4 + 2] * 114) / 1000
    ink[i] = value < threshold ? 1 : 0
  }

  const score = (degrees: number): number => {
    const slope = Math.tan((degrees * Math.PI) / 180)
    const bins = new Float64Array(height + width * 2)
    for (let y = 0; y < height; y++) {
      const row = y * width
      for (let x = 0; x < width; x++) {
        if (ink[row + x]) bins[Math.round(y + x * slope) + width] += 1
      }
    }
    let sum = 0
    for (let i = 0; i < bins.length; i++) sum += bins[i] * bins[i]
    return sum
  }

  let best = 0
  let bestScore = -1
  for (let degrees = -8; degrees <= 8; degrees += 1) {
    const value = score(degrees)
    if (value > bestScore) {
      bestScore = value
      best = degrees
    }
  }
  for (let degrees = best - 1; degrees <= best + 1; degrees += 0.25) {
    const value = score(degrees)
    if (value > bestScore) {
      bestScore = value
      best = degrees
    }
  }
  return Math.abs(best) < 0.4 ? 0 : -best
}

export function rotateCanvas(source: HTMLCanvasElement, degrees: number): HTMLCanvasElement {
  if (!degrees) return source
  const radians = (degrees * Math.PI) / 180
  const sin = Math.abs(Math.sin(radians))
  const cos = Math.abs(Math.cos(radians))
  const width = Math.round(source.width * cos + source.height * sin)
  const height = Math.round(source.width * sin + source.height * cos)
  const canvas = makeCanvas(width, height)
  const ctx = context2d(canvas)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  ctx.translate(width / 2, height / 2)
  ctx.rotate(radians)
  ctx.drawImage(source, -source.width / 2, -source.height / 2)
  return canvas
}

// ---------- Recognition ----------

let workerPromise: Promise<any> | null = null
let workerProgress: OcrProgress | undefined

async function getWorker(onProgress?: OcrProgress): Promise<any> {
  workerProgress = onProgress ?? workerProgress
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker } = await import('tesseract.js')
      const worker = await createWorker('eng', 1, {
        logger: (message: any) => {
          if (message?.status && typeof message.progress === 'number') {
            workerProgress?.(String(message.status), message.progress)
          }
        },
      })
      // A chord sheet is one block of text with its own line breaks; PSM 6 keeps
      // those lines instead of guessing columns.
      await worker.setParameters({
        tessedit_pageseg_mode: '6' as any,
        preserve_interword_spaces: '1',
      } as any)
      return worker
    })()
    workerPromise.catch(() => {
      workerPromise = null
    })
  }
  return workerPromise
}

/** Recognise one prepared canvas and return pdf.js-shaped items. */
export async function ocrCanvas(
  canvas: HTMLCanvasElement,
  onProgress?: OcrProgress,
): Promise<PdfTextItem[]> {
  onProgress?.('loading the recogniser', 0)
  const worker = await getWorker(onProgress)
  onProgress?.('reading the text', 0.15)
  const { data } = await worker.recognize(canvas, {}, { blocks: true, text: true })
  onProgress?.('reading the text', 0.9)
  return composeOcrLines(ocrBlocksToLines((data as any)?.blocks))
}

/**
 * Photo/screenshot path: decode, straighten, clean up, recognise. Returns the same
 * text items a text-layer PDF would produce.
 */
export async function ocrImageFile(
  file: Blob,
  onProgress?: OcrProgress,
): Promise<PdfTextItem[]> {
  onProgress?.('opening the image', 0)
  const original = await canvasFromImage(file)
  onProgress?.('straightening the page', 0.05)
  const angle = detectSkew(original)
  const straightened = rotateCanvas(original, angle)
  onProgress?.('cleaning up the image', 0.1)
  const enhanced = enhanceCanvas(straightened)
  return ocrCanvas(enhanced, onProgress)
}

/** Free the recogniser once a document is finished. */
export async function releaseWorker(): Promise<void> {
  if (!workerPromise) return
  const worker = await workerPromise.catch(() => null)
  workerPromise = null
  workerProgress = undefined
  await worker?.terminate?.()
}
