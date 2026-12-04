import { useEffect, useRef } from 'react'

export type LegalTab = 'a11y' | 'privacy' | 'terms'

const CONSENT_KEY = 'gp_privacy_consent_v1'
const YT_CONSENT_KEY = 'gp_youtube_embed_consent_v1'

export function hasStorageConsent(): boolean {
  try {
    return localStorage.getItem(CONSENT_KEY) === 'accepted'
  } catch {
    return false
  }
}

export function hasYoutubeConsent(): boolean {
  try {
    return localStorage.getItem(YT_CONSENT_KEY) === 'accepted'
  } catch {
    return false
  }
}

export function saveYoutubeConsent(accepted: boolean) {
  try {
    localStorage.setItem(YT_CONSENT_KEY, accepted ? 'accepted' : 'declined')
  } catch {}
}

export function PrivacyStorageBanner({
  ytConsent,
  onYoutubeConsentChange,
  onOpenLegal,
}: {
  ytConsent: boolean
  onYoutubeConsentChange: (v: boolean) => void
  onOpenLegal: (tab: LegalTab) => void
}) {
  const dismissed = hasStorageConsent()
  if (dismissed) return null

  return (
    <aside className="consent-banner" role="region" aria-label="הודעת פרטיות ואחסון" dir="rtl" lang="he">
      <div className="consent-body">
        <p>
          <strong>Guitar Pro — שקיפות פרטיות (תיקון 13):</strong> האתר משתמש באחסון מקומי חיוני (התאמות נגישות)
          ובעוגיית הפעלה מאובטחת (<code>HttpOnly</code>) לשמירת ספריית השירים שלך. הטמעת נגני YouTube נטענת רק בהסכמה מפורשת.
        </p>
        <div className="consent-actions">
          <button
            type="button"
            onClick={() => {
              try {
                localStorage.setItem(CONSENT_KEY, 'accepted')
              } catch {}
              onYoutubeConsentChange(true)
              saveYoutubeConsent(true)
            }}
          >
            אישור מלא (כולל נגני YouTube)
          </button>
          <button
            type="button"
            className="quiet"
            onClick={() => {
              try {
                localStorage.setItem(CONSENT_KEY, 'accepted')
              } catch {}
              onYoutubeConsentChange(false)
              saveYoutubeConsent(false)
            }}
          >
            חיוני בלבד (ללא YouTube)
          </button>
          <button type="button" className="quiet" onClick={() => onOpenLegal('privacy')}>
            מדיניות פרטיות וזכויות יוצרים
          </button>
        </div>
        {ytConsent && <span className="muted" style={{ fontSize: 12 }}>נגני YouTube מופעלים בהסכמה.</span>}
      </div>
    </aside>
  )
}

export function LegalComplianceModal({
  tab,
  onTabChange,
  onClose,
  ytConsent,
  onYoutubeConsentChange,
  onDataCleared,
}: {
  tab: LegalTab | null
  onTabChange: (t: LegalTab) => void
  onClose: () => void
  ytConsent: boolean
  onYoutubeConsentChange: (v: boolean) => void
  onDataCleared: () => void
}) {
  const modalRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!tab) return
    const prev = document.activeElement as HTMLElement | null
    const focusables = modalRef.current?.querySelectorAll<HTMLElement>(
      'button, a[href], input, [tabindex]:not([tabindex="-1"])',
    )
    focusables?.[0]?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      } else if (e.key === 'Tab' && focusables && focusables.length > 0) {
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      prev?.focus()
    }
  }, [tab, onClose])

  if (!tab) return null

  async function handleExport() {
    const res = await fetch('/api/account/export')
    if (!res.ok) return
    const data = await res.json()
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `guitar-pro-export-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  async function handleDeleteAll() {
    if (!confirm('למחוק לצמיתות את כל השירים, התיקיות ואסימון OneDrive המשויכים אליך?')) return
    const res = await fetch('/api/account/data', { method: 'DELETE' })
    try {
      localStorage.removeItem('gp_a11y_prefs')
      localStorage.removeItem(CONSENT_KEY)
      localStorage.removeItem(YT_CONSENT_KEY)
    } catch {}
    if (res.ok) {
      onDataCleared()
      onClose()
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="gp-legal-title"
        className="modal-card legal-modal"
        dir="rtl"
        lang="he"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <h2 id="gp-legal-title">מידע משפטי, פרטיות ונגישות</h2>
          <button type="button" className="quiet" aria-label="סגור חלון מידע משפטי" onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="legal-tabs" role="tablist" aria-label="קטגוריות מידע משפטי">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'a11y'}
            className={tab === 'a11y' ? 'active' : 'quiet'}
            onClick={() => onTabChange('a11y')}
          >
            הצהרת נגישות (ת&quot;י 5568)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'privacy'}
            className={tab === 'privacy' ? 'active' : 'quiet'}
            onClick={() => onTabChange('privacy')}
          >
            מדיניות פרטיות (תיקון 13)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'terms'}
            className={tab === 'terms' ? 'active' : 'quiet'}
            onClick={() => onTabChange('terms')}
          >
            תנאי שימוש וזכויות יוצרים
          </button>
        </div>

        <div className="legal-content" role="tabpanel">
          {tab === 'a11y' && (
            <section>
              <h3>הצהרת נגישות — תקן ישראלי ת&quot;י 5568 / WCAG 2.1 AA</h3>
              <p>
                אפליקציית <strong>Guitar Pro</strong> הותאמה לדרישות תקנות שוויון זכויות לאנשים עם מוגבלות
                (התאמות נגישות לשירות), התשע&quot;ג–2013 ותקן ישראלי ת&quot;י 5568 (רמה AA):
              </p>
              <ul>
                <li>קישור דילוג לתוכן הראשי (Skip to Content), מבנה כותרות ואזורי ARIA תקינים.</li>
                <li>תפעול מלא במקלדת, כולל דיאגרמות אקורדים, מודלים (לכידת מוקד ו־Escape) ורשימות שירים.</li>
                <li>תפריט נגישות ייעודי (<code>Alt+A</code>) להגדלת טקסט, ניגודיות גבוהה, עצירת אנימציות וגופן קריא.</li>
                <li>שמירה על ניגודיות צבעים תקנית (לפחות 4.5:1) ותמיכה ב־<code>prefers-reduced-motion</code>.</li>
              </ul>
              <p>
                <strong>רכז נגישות לפניות והצעות שיפור:</strong> אביב אשכנזי ·{' '}
                <a href="mailto:avivashke95@gmail.com">avivashke95@gmail.com</a>
              </p>
              <p className="muted">תאריך עדכון אחרון של ההצהרה: 04.12.2026</p>
            </section>
          )}

          {tab === 'privacy' && (
            <section>
              <h3>מדיניות פרטיות — חוק הגנת הפרטיות (תיקון 13, 2025)</h3>
              <p>
                <strong>בעל השליטה במאגר:</strong> אביב אשכנזי (<code>avivashke95@gmail.com</code>).
              </p>
              <ul>
                <li>
                  <strong>המידע הנאסף ומטרותיו (סעיף 11):</strong> ספריית שירים ותיקיות שאתה יוצר, אסימון חיבור ל־OneDrive/OneNote
                  (אם בחרת לחבר), ועוגיית הפעלה מאובטחת (<code>gp_guest</code> או חשבון Freebuff) לשיוך הספרייה.
                </li>
                <li>
                  <strong>האם קיימת חובה חוקית למסור מידע:</strong> לא. ניתן להשתמש בכוונן, במטרונום ובסיפריית האקורדים ללא שמירת מידע.
                </li>
                <li>
                  <strong>העברת מידע לצד ג׳:</strong> חיפושי מילים/שירים ונגני <code>youtube-nocookie.com</code> פועלים מול ספקים
                  חיצוניים רק בעת הפעלתם ובהתאם לבחירת ההסכמה שלך.
                </li>
                <li>
                  <strong>זכויות עיון, תיקון ומחיקה (סעיפים 13–14):</strong> באפשרותך לייצא או למחוק לצמיתות את כל המידע שלך בכל עת:
                </li>
              </ul>
              <div className="legal-actions-row">
                <button type="button" onClick={() => void handleExport()}>
                  ייצוא הספרייה והנתונים שלי (JSON)
                </button>
                <button type="button" className="quiet danger-btn" onClick={() => void handleDeleteAll()}>
                  מחיקת כל הנתונים שלי מהשרת
                </button>
                <label className="toggle-control">
                  <input
                    type="checkbox"
                    checked={ytConsent}
                    onChange={(e) => {
                      onYoutubeConsentChange(e.target.checked)
                      saveYoutubeConsent(e.target.checked)
                    }}
                  />
                  הרשאה לטעינת נגני YouTube מוטמעים
                </label>
              </div>
              <p className="muted">תאריך עדכון אחרון: 04.12.2026</p>
            </section>
          )}

          {tab === 'terms' && (
            <section>
              <h3>תנאי שימוש וזכויות יוצרים (חוק זכות יוצרים, התשס&quot;ח–2007)</h3>
              <ul>
                <li>
                  האפליקציה מיועדת ללימוד ותרגול מוזיקלי אישי (שימוש הוגן לפי סעיף 19 לחוק זכות יוצרים).
                </li>
                <li>
                  המשתמש מצהיר כי כל קובץ או כתובת URL שהוא מעלה או מייבא הם לשימוש אישי מורשה או בעלי רישיון מתאים.
                </li>
                <li>
                  <strong>נוהל הודעה והסרה (Notice &amp; Takedown):</strong> אם הנך בעל זכויות יוצרים וסבור כי תוכן כלשהו מפר זכויות,
                  פנה אל <a href="mailto:avivashke95@gmail.com">avivashke95@gmail.com</a> עם פירוט היצירה ונפעל להסרה מיידית.
                </li>
              </ul>
              <p className="muted">השימוש באפליקציה כפוף לדין הישראלי ולסמכות השיפוט בבתי המשפט בתל אביב–יפו.</p>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
