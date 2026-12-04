// The OneNote import buttons in the library. A page exported from OneNote to disk
// is read here, turned into a song by the same builder the CLI uses, and saved
// through POST /api/onenote/export — no Microsoft token, no Graph, no browser session.
//
// It lives in its own component so the buttons can be driven the way a user drives
// them (real File objects, a real change event) in a test.

import { useRef, useState } from 'react'
import type { Song } from '../shared/types'
import { oneNotePackageMessage } from '../shared/onenote-export'
import { request } from './api'
import { songsFromOneNoteHtml, songsFromPdfPages } from './onenote-import'
import { readPdfPageTexts } from './pdf'

type ImportableSong = {
  title: string
  notebook: string | null
  body: string
  sourceKey: string
}

type OneNoteImportPanelProps = {
  folderId?: string | null
  /** Replaces the library list after a successful import. */
  onImported?: (songs: Song[]) => void
  /** Tests inject their own reader; the app uses the bundled pdf.js path. */
  readPdf?: (file: File) => Promise<string[]>
}

export function OneNoteImportPanel({ folderId, onImported, readPdf }: OneNoteImportPanelProps) {
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const filesRef = useRef<HTMLInputElement>(null)
  const folderRef = useRef<HTMLInputElement>(null)

  async function importFiles(list: FileList | null) {
    if (!list || list.length === 0) return
    setBusy(true)
    setNote('')
    const found: ImportableSong[] = []
    const problems: string[] = []
    try {
      for (const file of Array.from(list)) {
        if (file.name.startsWith('.')) continue
        const name = file.name.toLowerCase()
        const relative =
          (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name
        const notebook = relative.includes('/') ? relative.split('/')[0] : undefined
        if (name.endsWith('.one')) {
          problems.push(oneNotePackageMessage(file.name))
          continue
        }
        if (name.endsWith('.pdf')) {
          setNote(`קורא את ${file.name}…`)
          const pages = await (readPdf ?? readPdfPageTexts)(file)
          found.push(...songsFromPdfPages(pages, file.name))
          continue
        }
        if (name.endsWith('.html') || name.endsWith('.htm')) {
          const html = await file.text()
          found.push(...songsFromOneNoteHtml(html, { filePath: relative, notebook }))
          continue
        }
        problems.push(`${file.name}: לא קובץ שיוצא מ-OneNote (HTML, PDF או .one).`)
      }

      if (found.length === 0) {
        setNote(problems.join('\n') || 'לא נמצאו בייצוא עמודים עם אקורדים.')
        return
      }

      setNote(`מעלה ${found.length} עמודים…`)
      const result = await request<{ imported: number; updated: number; skipped: number }>(
        '/api/onenote/export',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            folderId: folderId ?? undefined,
            pages: found.map((song) => ({
              title: song.title,
              notebook: song.notebook,
              body: song.body,
              sourceKey: song.sourceKey,
            })),
          }),
        },
      )
      const fresh = await request<{ songs: Song[] }>('/api/songs')
      onImported?.(fresh.songs)
      setNote(
        `✦ נוספו ${result.imported} שירים · עודכנו ${result.updated}` +
          (result.skipped ? ` · דולגו ${result.skipped}` : '') +
          (problems.length ? `\n${problems.join('\n')}` : ''),
      )
    } catch (error) {
      setNote(`הייבוא נכשל: ${error instanceof Error ? error.message : 'שגיאה לא ידועה'}`)
    } finally {
      setBusy(false)
      if (filesRef.current) filesRef.current.value = ''
      if (folderRef.current) folderRef.current.value = ''
    }
  }

  return (
    <div className="onenote-import">
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button
          className="quiet"
          type="button"
          onClick={() => filesRef.current?.click()}
          disabled={busy}
        >
          📄 Import OneNote export files
        </button>
        <button
          className="quiet"
          type="button"
          onClick={() => folderRef.current?.click()}
          disabled={busy}
        >
          📂 Import a OneNote export folder
        </button>
        <input
          ref={filesRef}
          type="file"
          multiple
          accept=".html,.htm,.pdf,.one"
          aria-label="OneNote export files"
          style={{ display: 'none' }}
          onChange={(e) => void importFiles(e.target.files)}
        />
        <input
          ref={folderRef}
          type="file"
          multiple
          aria-label="OneNote export folder"
          style={{ display: 'none' }}
          {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
          onChange={(e) => void importFiles(e.target.files)}
        />
      </div>
      <p className="muted" dir="rtl" lang="he">
        ייבוא OneNote בלי התחברות: ב-OneNote בחרו File &gt; Export, ייצאו מחברת/מקטע/עמוד ל-HTML
        (או PDF), ואז בחרו כאן את הקבצים או את התיקייה. כל עמוד הופך לשיר, וייבוא חוזר מעדכן את
        אותו שיר במקום לשכפל.
      </p>
      {busy && <p className="muted">מייבא…</p>}
      {note && (
        <p className="muted" dir="rtl" lang="he" style={{ whiteSpace: 'pre-line' }} role="status">
          {note}
        </p>
      )}
    </div>
  )
}
