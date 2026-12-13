export type Note = {
  id: string
  content: string
  createdAt: number
  updatedAt: number
}

export type ChordVoicing = {
  frets: (number | 'x')[] // 6 strings low->high, -1 mute? use 'x' for mute, 0 open
  fingers?: (number | null)[]
  baseFret?: number
  barres?: { fret: number; from: number; to: number }[]
  label?: string
}

export type LyricVersion = {
  lang: string // ISO language code, e.g. 'en', 'es', 'he'
  text: string
  source?: 'web' | 'sheet' // where these words came from, for the language buttons
}

export type Song = {
  id: string
  title: string
  artist?: string
  key?: string
  capo?: number
  bpm?: number
  timeSignature?: string
  body: string // chord sheet text (ChordPro or plain)
  lyrics?: LyricVersion[] // lyrics in one or more languages
  note?: string // a plain note shown with the song, e.g. why it has no words
  tip?: string // an easier way to play it, e.g. a capo and open shapes
  source?: string
  sourceUrl?: string
  audioUrl?: string
  youtubeId?: string
  folderId?: string
  createdAt: number
  updatedAt: number
  ownerSub?: string
}

export type ChordInfo = {
  name: string
  root: string
  quality: string
  notes: string[]
  intervals: string[]
  voicings: ChordVoicing[]
  theory: string
}

export type Session = {
  user: { sub: string; name?: string; email?: string } | null
  mode: 'local' | 'freebuff' | 'guest' | 'setup'
  database: boolean
}