import { pdfItemsToText } from './import'

/**
 * Text of each PDF page, in reading order.
 *
 * The worker script has to be set before `getDocument` or pdf.js throws
 * "No GlobalWorkerOptions.workerSrc specified" in the browser — the page also sets
 * it, but this module must work on its own (the OneNote panel loads without it).
 * In Node/Bun pdf.js uses its own fake worker, so the URL is only a hint there.
 */
function configureWorker(pdfjs: any): void {
  if (pdfjs.GlobalWorkerOptions?.workerSrc) return
  try {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url,
    ).href
  } catch {
    // A bundler that cannot resolve the worker leaves pdf.js to its own fallback.
  }
}

export async function readPdfPageTexts(file: File, maxPages = 60): Promise<string[]> {
  const pdfjs: any = await import('pdfjs-dist')
  configureWorker(pdfjs)
  const data = new Uint8Array(await file.arrayBuffer())
  const pdf = await pdfjs.getDocument({
    data,
    useSystemFonts: false,
    isEvalSupported: false,
  }).promise
  const total = Math.min(pdf.numPages, maxPages)
  const pages: string[] = []
  for (let index = 1; index <= total; index++) {
    const page = await pdf.getPage(index)
    const content = await page.getTextContent()
    pages.push(pdfItemsToText(content.items as any))
  }
  return pages
}
