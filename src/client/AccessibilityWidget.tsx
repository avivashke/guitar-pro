import { useEffect, useRef, useState } from 'react'

export interface A11yPrefs {
  fontScale: number
  highContrast: boolean
  highlightLinks: boolean
  reduceMotion: boolean
  readableFont: boolean
}

const STORAGE_KEY = 'gp_a11y_prefs'
const DEFAULT_PREFS: A11yPrefs = {
  fontScale: 100,
  highContrast: false,
  highlightLinks: false,
  reduceMotion: false,
  readableFont: false,
}

function loadPrefs(): A11yPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_PREFS
    const parsed = JSON.parse(raw) as Partial<A11yPrefs>
    return {
      fontScale: typeof parsed.fontScale === 'number' ? Math.min(140, Math.max(90, parsed.fontScale)) : 100,
      highContrast: Boolean(parsed.highContrast),
      highlightLinks: Boolean(parsed.highlightLinks),
      reduceMotion: Boolean(parsed.reduceMotion),
      readableFont: Boolean(parsed.readableFont),
    }
  } catch {
    return DEFAULT_PREFS
  }
}

export function applyA11yPrefs(prefs: A11yPrefs) {
  const root = document.documentElement
  root.style.fontSize = `${prefs.fontScale}%`
  root.setAttribute('data-a11y-contrast', String(prefs.highContrast))
  root.setAttribute('data-a11y-links', String(prefs.highlightLinks))
  root.setAttribute('data-a11y-motion', String(prefs.reduceMotion))
  root.setAttribute('data-a11y-font', String(prefs.readableFont))
}

export function AccessibilityWidget({ onOpenStatement }: { onOpenStatement: () => void }) {
  const [open, setOpen] = useState(false)
  const [prefs, setPrefs] = useState<A11yPrefs>(loadPrefs)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    applyA11yPrefs(prefs)
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs))
    } catch {}
  }, [prefs])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && (e.key === 'a' || e.key === 'A')) {
        e.preventDefault()
        setOpen((v) => !v)
      } else if (e.key === 'Escape' && open) {
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  useEffect(() => {
    if (open) {
      const first = panelRef.current?.querySelector<HTMLElement>('button, a, [tabindex]')
      first?.focus()
    }
  }, [open])

  return (
    <div className="a11y-widget" dir="rtl" lang="he">
      <button
        ref={triggerRef}
        type="button"
        className="a11y-fab"
        aria-label="תפריט נגישות (Alt+A)"
        aria-expanded={open}
        aria-controls="gp-a11y-panel"
        onClick={() => setOpen((v) => !v)}
      >
        ♿ נגישות
      </button>
      {open && (
        <div
          id="gp-a11y-panel"
          ref={panelRef}
          role="dialog"
          aria-modal="false"
          aria-label="התאמות נגישות לפי ת״י 5568"
          className="a11y-panel"
        >
          <div className="a11y-panel-head">
            <h2>התאמות נגישות (ת&quot;י 5568)</h2>
            <button
              type="button"
              className="quiet"
              aria-label="סגור תפריט נגישות"
              onClick={() => {
                setOpen(false)
                triggerRef.current?.focus()
              }}
            >
              ✕
            </button>
          </div>
          <div className="a11y-controls">
            <div className="a11y-row">
              <span>גודל טקסט ({prefs.fontScale}%)</span>
              <div>
                <button
                  type="button"
                  className="quiet"
                  aria-label="הקטן טקסט"
                  onClick={() => setPrefs((p) => ({ ...p, fontScale: Math.max(90, p.fontScale - 10) }))}
                >
                  A−
                </button>
                <button
                  type="button"
                  className="quiet"
                  aria-label="הגדל טקסט"
                  onClick={() => setPrefs((p) => ({ ...p, fontScale: Math.min(140, p.fontScale + 10) }))}
                >
                  A+
                </button>
              </div>
            </div>
            <button
              type="button"
              className={prefs.highContrast ? 'active' : 'quiet'}
              aria-pressed={prefs.highContrast}
              onClick={() => setPrefs((p) => ({ ...p, highContrast: !p.highContrast }))}
            >
              ניגודיות גבוהה
            </button>
            <button
              type="button"
              className={prefs.highlightLinks ? 'active' : 'quiet'}
              aria-pressed={prefs.highlightLinks}
              onClick={() => setPrefs((p) => ({ ...p, highlightLinks: !p.highlightLinks }))}
            >
              הדגשת קישורים וכפתורים
            </button>
            <button
              type="button"
              className={prefs.reduceMotion ? 'active' : 'quiet'}
              aria-pressed={prefs.reduceMotion}
              onClick={() => setPrefs((p) => ({ ...p, reduceMotion: !p.reduceMotion }))}
            >
              עצירת אנימציות ותנועה
            </button>
            <button
              type="button"
              className={prefs.readableFont ? 'active' : 'quiet'}
              aria-pressed={prefs.readableFont}
              onClick={() => setPrefs((p) => ({ ...p, readableFont: !p.readableFont }))}
            >
              גופן קריא
            </button>
            <button
              type="button"
              className="quiet"
              onClick={() => {
                setPrefs(DEFAULT_PREFS)
                applyA11yPrefs(DEFAULT_PREFS)
              }}
            >
              איפוס הגדרות
            </button>
            <button
              type="button"
              className="quiet"
              onClick={() => {
                setOpen(false)
                onOpenStatement()
              }}
            >
              הצהרת נגישות
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
