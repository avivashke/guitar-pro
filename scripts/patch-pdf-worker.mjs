import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

const polyfill = 'if (typeof Uint8Array.prototype.toHex !== "function") { Uint8Array.prototype.toHex = function() { var s = ""; for (var i = 0; i < this.length; i++) s += this[i].toString(16).padStart(2, "0"); return s; }; }\n'

const files = [
  'node_modules/pdfjs-dist/build/pdf.worker.min.mjs',
  'node_modules/pdfjs-dist/build/pdf.worker.mjs',
]

for (const rel of files) {
  const path = resolve(process.cwd(), rel)
  if (!existsSync(path)) continue
  const src = readFileSync(path, 'utf8')
  if (src.startsWith(polyfill.trimStart().slice(0, 40))) continue
  if (src.includes('Uint8Array.prototype.toHex = function()')) continue
  writeFileSync(path, polyfill + src)
  console.log('patched', rel)
}
