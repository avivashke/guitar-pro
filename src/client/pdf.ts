import { pdfItemsToText } from './import'

/**
 * Text of each PDF page, in reading order. The legacy build is used so the same
 * code runs in the browser, in the CLI and in tests without a worker file.
 */
export async function readPdfPageTexts(file: File, maxPages = 60): Promise<string[]> {
  const pdfjs: any = await import('pdfjs-dist/legacy/build/pdf.mjs')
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
