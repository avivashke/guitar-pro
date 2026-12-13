// Built-in jazz repertoire: chord changes only (no lyrics), because the changes are
// what you practise and the lyrics of these standards are still in copyright.
// Charts are standard lead-sheet changes, sometimes reduced to the common
// gig version, so compare against your reference recording when it matters.

export type JazzCategory = 'bossa' | 'songbook' | 'bebop' | 'latin' | 'jarocho' | 'huayno' | 'folklore' | 'pop'

export type JazzSong = {
  slug: string
  title: string
  composer: string
  key: string
  bpm: number
  style: string
  form: string
  category: JazzCategory
  body: string
  // Where the changes come from. "no published chart" marks a song that only has
  // machine-made transcriptions, so its bars are an approximation, not a source.
  source?: string
  // Words, only for anonymous folk songs. In-copyright words are looked up at run time.
  lyrics?: string
  // A plain sentence shown on the chart and with the song, e.g. why it carries no words.
  note?: string
  // How to play it more easily, e.g. a capo and open shapes. Shown above the chart.
  tip?: string
}

export const JAZZ_CATEGORIES: { id: JazzCategory | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'bossa', label: 'Bossa nova & samba' },
  { id: 'songbook', label: 'American songbook' },
  { id: 'bebop', label: 'Bebop & blues' },
  { id: 'latin', label: 'Son cubano & bolero' },
  { id: 'jarocho', label: 'Son jarocho' },
  { id: 'huayno', label: 'Huayno & Andean' },
  { id: 'folklore', label: 'Folklore & nueva canción' },
  { id: 'pop', label: 'Pop & rock' },
]

export const JAZZ_SONGS: JazzSong[] = [
  // ---------- Bossa nova & samba ----------
  {
    slug: 'girl-from-ipanema',
    title: 'The Girl from Ipanema',
    composer: 'Antônio Carlos Jobim',
    key: 'F',
    bpm: 132,
    style: 'Bossa nova',
    form: 'AABA 32 bars',
    category: 'bossa',
    body: `A1
| [Fmaj7] | [Fmaj7] | [G7] | [G7] |
| [Gm7] | [Gb7] | [Fmaj7] | [Gb7] |

A2
| [Fmaj7] | [Fmaj7] | [G7] | [G7] |
| [Gm7] | [Gb7] | [Fmaj7] | [Fmaj7] |

B
| [Gbmaj7] | [Gbmaj7] | [B7] | [B7] |
| [F#m7] | [F#m7] | [D7] | [D7] |
| [Gm7] | [Gm7] | [Eb7] | [Eb7] |
| [Am7] | [D7b9] | [Gm7] | [C7b9] |

A3
| [Fmaj7] | [Fmaj7] | [G7] | [G7] |
| [Gm7] | [Gb7] | [Fmaj7] | [Gb7] |`,
  },
  {
    slug: 'corcovado',
    title: 'Corcovado (Quiet Nights)',
    composer: 'Antônio Carlos Jobim',
    key: 'Am',
    bpm: 128,
    style: 'Bossa nova',
    form: 'ABAC 34 bars',
    category: 'bossa',
    body: `A1
| [Am6] | [Am6] | [Abdim7] | [Abdim7] |
| [Gm7] | [C7] | [Fdim7] | [Fmaj7] |

A2
| [Fm7] | [Bb7] | [E7] | [A7] |
| [D7] | [D7] | [Abdim7] | [Abdim7] |

A3
| [Am6] | [Am6] | [Abdim7] | [Abdim7] |
| [Gm7] | [C7] | [Fdim7] | [Fmaj7] |

B
| [Fm7] | [Bb7] | [Em7] | [A7] |
| [Dm7] | [G7] | [Em7] | [A7] |

C
| [Dm7] | [G7] | [Cmaj7] |`,
  },
  {
    slug: 'desafinado',
    title: 'Desafinado (Slightly Out of Tune)',
    composer: 'Antônio Carlos Jobim',
    key: 'F',
    bpm: 136,
    style: 'Bossa nova',
    form: 'AABA 32 bars',
    category: 'bossa',
    body: `A
| [Fmaj7] | [Fmaj7] | [G7#11] | [G7#11] |
| [Gm7] | [C7] | [Am7b5] | [D7b9] |
| [Gm7] | [Bbm6] | [Fmaj7] | [E7#9] |
| [Amaj7] | [Bb07] | [Bm7] | [E7] |

A
| [Fmaj7] | [Fmaj7] | [G7#11] | [G7#11] |
| [Gm7] | [C7] | [Am7b5] | [D7b9] |
| [Gm7] | [Bbm6] | [Fmaj7] | [Dm7] |
| [G7] | [G7] | [Eb7] | [Eb7] |
| [G7] | [Gm7] [C7] | [F6] | [C7] |

B
| [Amaj7] | [Bb07] | [Bm7] | [E7] |
| [Amaj7] | [F#m7] | [Bm7] | [E7] |
| [Cmaj7] | [C#07] | [Dm7] | [G7] |
| [Gm7] | [Ebm6] | [G7] | [C7b9] |`,
  },
  {
    slug: 'wave',
    title: 'Wave',
    composer: 'Antônio Carlos Jobim',
    key: 'D',
    bpm: 138,
    style: 'Bossa nova',
    form: 'AABA 32 bars',
    category: 'bossa',
    body: `A
| [Dmaj7] | [Bm7] | [Em7] | [A7] |
| [Dmaj7] | [Dm7] | [G7] | [Cmaj7] |
| [Cm7] | [F7] | [Bbmaj7] | [Bbmaj7] |

A
| [Dmaj7] | [Bm7] | [Em7] | [A7] |
| [Dmaj7] | [Dm7] | [G7] | [Cmaj7] |
| [Cm7] | [F7] | [Bbmaj7] | [Bbmaj7] |

B
| [Em7] | [A7] | [Dmaj7] | [Dmaj7] |
| [F] | [B7] | [Em7] | [A7] |
| [Dmaj7] | [Dmaj7] | [C7sus4] | [C7sus4] |

A
| [Dmaj7] | [Bm7] | [Em7] | [A7] |
| [Dmaj7] | [Dm7] | [G7] | [Cmaj7] |
| [Cm7] | [F7] | [Bbmaj7] | [Dmaj7] |`,
  },
  {
    slug: 'how-insensitive',
    title: 'Insensatez (How Insensitive)',
    composer: 'Antônio Carlos Jobim',
    key: 'Dm',
    bpm: 120,
    style: 'Bossa nova',
    form: 'AABA 32 bars',
    category: 'bossa',
    body: `A
| [Dm7] | [C#dim7] | [Cm6] | [Bm7b5] |
| [Bbmaj7] | [Ebmaj7] | [Em7b5] | [A7#5] |

A
| [Dm7] | [C#dim7] | [Cm6] | [Bm7b5] |
| [Bbmaj7] | [Ebmaj7] | [Em7b5] | [A7#5] |

B
| [Bbmaj7] | [Bbmaj7] | [Ebmaj7] | [Ebmaj7] |
| [Em7b5] | [A7b9] | [Dm7] | [G7#5] |

A
| [Dm7] | [C#dim7] | [Cm6] | [Bm7b5] |
| [Bbmaj7] | [Ebmaj7] | [Em7b5] | [A7#5] |`,
  },
  {
    slug: 'chega-de-saudade',
    title: 'Chega de Saudade (No More Blues)',
    composer: 'Antônio Carlos Jobim / Vinícius de Moraes',
    key: 'Dm',
    bpm: 140,
    style: 'Samba canção',
    form: 'AABA 32 bars',
    category: 'bossa',
    body: `A
| [Dm] | [Dm/C] | [Bdim] | [Bbm6] |
| [A7b13] | [Dm7] | [Eb7/9] | [Dm7] |

A
| [E7] | [Am7] | [Bb6/9] | [A7] |
| [A7b13] | [Dm] | [Dm/C] | [Bdim] |

B
| [Dmaj7] | [B7] | [Em7] | [A7] |
| [D°] | [D6] | [D6] | [D6] |

A
| [Dm] | [Dm/C] | [Bdim] | [Bbm6] |
| [A7b13] | [Dm7] | [Eb7/9] | [Dm] |`,
  },
  {
    slug: 'one-note-samba',
    title: 'One Note Samba (Samba de Uma Nota Só)',
    composer: 'Antônio Carlos Jobim / Newton Mendonça',
    key: 'Bb',
    bpm: 144,
    style: 'Samba',
    form: 'AABA 32 bars',
    category: 'bossa',
    body: `A
| [Bb6] | [F7] | [Eb7] | [Eb7] |
| [Ebm7] | [Ab7] | [Bb6] | [F7] |

A
| [Bb6] | [F7] | [Eb7] | [Eb7] |
| [Ebm7] | [Ab7] | [Bb6] | [F7] |

B
| [Fm7] | [Bb7] | [Ebmaj7] | [Ebmaj7] |
| [Gm7] | [C7] | [F7] | [F7] |

A
| [Bb6] | [F7] | [Eb7] | [Eb7] |
| [Ebm7] | [Ab7] | [Bb6] | [F7] |`,
  },
  {
    slug: 'summer-samba',
    title: 'Summer Samba (Samba de Verão)',
    composer: 'Marcos Valle',
    key: 'F',
    bpm: 138,
    style: 'Bossa nova',
    form: 'AABA 32 bars',
    category: 'bossa',
    body: `A
| [Fmaj7] | [F6] | [Bm7] [E7(9-)] | [Bb7M] |
| [Bb6] | [Bbm6] [Eb7(9)] | [Am7] [D7(9-)] | [Gm7] |

A
| [Fmaj7] | [F6] | [Bm7] [E7(9-)] | [Bb7M] |
| [Bb6] | [Bbm6] [Eb7(9)] | [Am7] [D7(9-)] | [Gm7] |

B
| [Cmaj7] | [Cmaj7] | [Cm7] [F7] | [Bbmaj7] |
| [Bbmaj7] | [Am7] [D7] | [Dm7(9)] | [G7(13)] |

A
| [Fmaj7] | [F6] | [Bm7] [E7(9-)] | [Bb7M] |
| [Bb6] | [Bbm6] [Eb7(9)] | [Am7] [D7(9-)] | [Fmaj7] |`,
  },
  {
    slug: 'triste',
    title: 'Triste',
    composer: 'Antônio Carlos Jobim',
    key: 'Bb',
    bpm: 132,
    style: 'Bossa nova',
    form: 'AABA 32 bars',
    category: 'bossa',
    body: `A
| [Bbmaj7] | [Gbmaj7] | [B7b5] | [Bbmaj7] |
| [Eb7b5] | [Dm7] | [G7] | [Cm7] |

A
| [Am7] [D7] | [Gm7] | [Em7] [A7] | [Dmaj7] |
| [Em7] [A7] | [Dm7] [G7] | [Cm7] [F7] | [Bbmaj7] |

B
| [Bbm7] | [Fm7] [Bb7] | [Ebmaj7] | [Ab7b5] |
| [Dm7] [G7] | [C7] | [Cm7] [F7] | [Bbmaj7] |

A
| [Bbmaj7] | [Gbmaj7] | [B7b5] | [Bbmaj7] |
| [Eb7b5] | [Dm7] | [G7] | [Bbmaj7] |`,
  },
  {
    slug: 'dindi',
    title: 'Dindi',
    composer: 'Antônio Carlos Jobim / Aloysio de Oliveira',
    key: 'C',
    bpm: 122,
    style: 'Bossa nova',
    form: 'AABA 32 bars',
    category: 'bossa',
    body: `A
| [Cmaj7] | [Bbmaj7] | [Amaj7] | [F] |
| [Bm7] [E7(9-)] | [C7(4/9)] [F7M] | [Fm7M] [Gm7] | [F] [B7(9-)] |

A
| [Cmaj7] | [Bbmaj7] | [Amaj7] | [F] |
| [Bm7] [E7(9-)] | [C7(4/9)] [F7M] | [Fm7M] [Gm7] | [F] [B7(9-)] |

B
| [Em] | [Em] | [Cm6] | [Cm6] |
| [F/5-] | [B7(9-)] | [Em] | [Cm6] |

A
| [Cmaj7] | [Bbmaj7] | [Amaj7] | [F] |
| [Bm7] [E7(9-)] | [C7(4/9)] [F7M] | [Fm7M] [Gm7] | [Cmaj7] |`,
  },
  {
    slug: 'meditacao',
    title: 'Meditação (Meditation)',
    composer: 'Antônio Carlos Jobim / Newton Mendonça',
    key: 'C',
    bpm: 126,
    style: 'Bossa nova',
    form: 'AABA 32 bars',
    category: 'bossa',
    body: `A
| [C6] | [C6] | [B7sus4] [B7] | [C6] |
| [C6] | [Em7] [A7b13] | [Dm7] | [Dm7] |

A
| [Fm6] | [Fm6] | [Em7] [A7b13] | [Dm7] [G7#5] |
| [Fmaj7] | [Fmaj7] | [Fm6] | [Fm6] |

B
| [Em7] | [Eb°7] | [Dm7] | [G7#5] |
| [Em7] [A7b13] | [Dm7] [G7] | [C6] | [Dm7] [G7] |

A
| [C6] | [C6] | [B7sus4] [B7] | [C6] |
| [C6] | [Em7] [A7b13] | [Dm7] | [C6] |`,
  },
  {
    slug: 'so-danco-samba',
    title: 'Só Danço Samba',
    composer: 'Antônio Carlos Jobim / Vinícius de Moraes',
    key: 'C',
    bpm: 148,
    style: 'Samba',
    form: 'AABA 32 bars',
    category: 'bossa',
    body: `A
| [C6] | [F7] | [D7] | [D7] |
| [Dm7] | [G7] | [C6] | [F7] |

A
| [C6] | [F7] | [D7] | [D7] |
| [Dm7] | [G7] | [C6] | [F7] |

B
| [Gm7] | [C7] | [Fmaj7] | [Fmaj7] |
| [Am7] | [D7] | [G7] | [G7] |

A
| [C6] | [F7] | [D7] | [D7] |
| [Dm7] | [G7] | [C6] | [F7] |`,
  },
  {
    slug: 'manha-de-carnaval',
    title: 'Manhã de Carnaval (Black Orpheus)',
    composer: 'Luiz Bonfá / Antônio Maria',
    key: 'Am',
    bpm: 128,
    style: 'Bossa nova',
    form: 'ABAB 32 bars',
    category: 'bossa',
    body: `A
| [Am] | [Bm7b5] [E7b9] | [Am9] [Am] | [Bm7b5] [E7] |
| [Am] | [Dm7] [G7] | [Cmaj7] | [Em7b5] [A7b9] |

B
| [Dm7] | [G7] | [Cmaj7] | [Fmaj7] |
| [Bm7b5] | [E7] | [Am9] [Am] | [Bm7b5] [E7] |

A
| [Am] | [Bm7b5] [E7b9] | [Am9] [Am] | [Bm7b5] [E7] |
| [Am] | [Dm7] [G7] | [Cmaj7] | [Em7b5] [A7b9] |

B
| [Dm] | [Dm] | [Dm7] [Dm7/C] | [Bm7b5] [E7b9] |
| [Am] [Am7/G] | [Fmaj7] | [Bm7b5] [E7b9] | [Am] |`,
  },
  {
    slug: 'o-barquinho',
    title: 'O Barquinho (Little Boat)',
    composer: 'Roberto Menescal / Ronaldo Bôscoli',
    key: 'F',
    bpm: 134,
    style: 'Bossa nova',
    form: 'AABA 32 bars',
    category: 'bossa',
    body: `A
| [Fmaj7] | [F6] | [Gm7] | [C7] |
| [Fmaj7] | [F6] | [G°] | [Fmaj7] |
| [Ebmaj7] | [E6] | [Edim] | [Dbmaj7] |
| [Gm11] | [F#7b5] | [Am7] [D7b9] | [Gm7] [Gdim] |

A
| [Fmaj7] | [F6] | [Gm7] | [C7] |
| [Fmaj7] | [F6] | [G°] | [Fmaj7] |
| [Ebmaj7] | [E6] | [Edim] | [Dbmaj7] |
| [Gm11] | [F#7b5] | [Am7] [D7b9] | [Fmaj7] |`,
  },
  {
    slug: 'aguas-de-marco',
    title: 'Águas de Março (Waters of March)',
    composer: 'Antônio Carlos Jobim',
    key: 'Bb',
    bpm: 124,
    style: 'Bossa nova',
    form: 'AABA 32 bars',
    category: 'bossa',
    body: `A
| [Bb/Ab] | [Gm6] | [Ebm6/Gb] | [Bb7M/F] |
| [E7(9)] | [Eb7M(9)] | [Ab7(13)] | [Bb6(9)] |

A
| [Bb/Ab] | [Gm6] | [Ebm6/Gb] | [Bb7M/F] |
| [E7(9)] | [Eb7M(9)] | [Ab7(13)] | [Bb6(9)] |

B
| [Bbsus] [Bb7(9-)] | [Em7b5] | [Ebm6] | [Bb6(9)] |
| [Bbsus] [Bb7(9-)] | [Em7b5] | [Ebm6] | [Bb6(9)] |

A
| [Bb/Ab] | [Gm6] | [Ebm6/Gb] | [Bb7M/F] |
| [E7(9)] | [Eb7M(9)] | [Ab7(13)] | [Bb6(9)] |`,
  },
  {
    slug: 'berimbau',
    title: 'Berimbau',
    composer: 'Baden Powell / Vinícius de Moraes',
    key: 'F',
    bpm: 132,
    style: 'Samba',
    form: 'AABA 32 bars',
    category: 'bossa',
    body: `A
| [Dm7] | [Am7] | [Dm7] | [Am7] |
| [Dm7] | [Am7] | [Dm7] [G/D] | [Am7] |

A
| [Dm7] | [Am7] | [Dm7] | [Am7] |
| [Dm7] | [Am7] | [Dm7] [G/D] | [Am7] |

B
| [Gm7] | [C7] | [F7M] | [F7] |
| [Bb7] | [A7] | [Eb7M(9)] | [Ab7(5-)] |

A
| [Dm7] | [Am7] | [Dm7] | [Am7] |
| [Dm7] | [Am7] | [Dm7] [G/D] | [Dm7] |`,
  },
  {
    slug: 'samba-de-orfeu',
    title: 'Samba de Orfeu',
    composer: 'Luiz Bonfá / Antônio Maria',
    key: 'Bb',
    bpm: 150,
    style: 'Samba',
    form: 'AABA 32 bars',
    category: 'bossa',
    body: `A
| [Bbmaj7] | [Bbmaj7] | [Bbmaj7] | [Bbmaj7] |
| [Bbmaj7] | [Eb7#11] | [Dm7] | [G7] |

A
| [Cm7] | [F7] | [Cm7] | [F7] |
| [Cm7] | [F7] | [Bb7#11] | [A7] |

B
| [Dm7] | [G7] | [Bbmaj7] | [Bbmaj7] |
| [Ab7#11] | [G7] | [Cm7] | [F7] |

A
| [Bbmaj7] | [Bbmaj7] | [Bbmaj7] | [Bbmaj7] |
| [Bbmaj7] | [Eb7#11] | [Dm7] | [Bbmaj7] |`,
  },

  // ---------- American songbook ----------
  {
    slug: 'ill-be-seeing-you',
    title: "I'll Be Seeing You",
    composer: 'Sammy Fain / Irving Kahal',
    key: 'F',
    bpm: 96,
    style: 'Ballad',
    form: 'AABA 32 bars',
    category: 'songbook',
    body: `A
| [Fmaj7] | [A7b13] | [Gm7] | [D7b13] |
| [Gm7] | [C7] | [Fmaj7] | [C7#5] |

A
| [Fmaj7] | [A7b13] | [Gm7] | [D7b13] |
| [Gm7] | [C7] | [Fmaj7] | [Fmaj7] |

B
| [Gø7] | [C7b9] | [Bbmaj7] | [A7b9] |
| [Dm7] | [G7] | [Gm7] | [Bbm6] [C7b9] |

A
| [Fmaj7] | [A7b13] | [Gm7] | [D7b13] |
| [Gm7] | [C7] | [Fmaj7] | [Fmaj7] |`,
  },
  {
    slug: 'all-the-things-you-are',
    title: 'All the Things You Are',
    composer: 'Jerome Kern / Oscar Hammerstein II',
    key: 'Ab',
    bpm: 132,
    style: 'Swing',
    form: 'AABA 36 bars',
    category: 'songbook',
    body: `A1
| [Fm7] | [Bbm7] | [Eb7] | [Abmaj7] |
| [Dbmaj7] | [G7] | [Cmaj7] | [Cmaj7] |

A2
| [Cm7] | [Fm7] | [Bb7] | [Ebmaj7] |
| [Abmaj7] | [Am7b5] [D7] | [Gmaj7] | [Gmaj7] |

B
| [Am7] | [D7] | [Gmaj7] | [Gmaj7] |
| [F#m7b5] | [B7] | [Emaj7] | [C7b13] |

A3
| [Fm7] | [Bbm7] | [Eb7] | [Abmaj7] |
| [Dbmaj7] | [Dbm7] | [Cm7] | [Bdim7] |
| [Bbm7] | [Eb7] | [Abmaj7] | [Abmaj7] |`,
  },
  {
    slug: 'fly-me-to-the-moon',
    title: 'Fly Me to the Moon',
    composer: 'Bart Howard',
    key: 'C',
    bpm: 120,
    style: 'Swing',
    form: 'AABA 32 bars',
    category: 'songbook',
    body: `A1
| [Am7] | [Dm7] | [G7] | [Cmaj7] |
| [Fmaj7] | [Bm7b5] | [E7] | [Am7] [A7] |

A2
| [Am7] | [Dm7] | [G7] | [Cmaj7] |
| [Fmaj7] | [Bm7b5] | [E7] | [Am7] [A7] |

B
| [Dm7] | [G7] | [Cmaj7] | [Am7] |
| [Dm7] | [G7] | [Em7b5] [A7] | [Dm7] [G7] |

A3
| [Am7] | [Dm7] | [G7] | [Cmaj7] |
| [Fmaj7] | [Bm7b5] | [E7] | [Am7] |`,
  },
  {
    slug: 'autumn-leaves',
    title: 'Autumn Leaves (Les Feuilles mortes)',
    composer: 'Joseph Kosma / Jacques Prévert',
    key: 'Gm',
    bpm: 120,
    style: 'Medium swing',
    form: 'AABC 32 bars',
    category: 'songbook',
    body: `A1
| [Cm7] | [F7] | [Bbmaj7] | [Ebmaj7] |
| [Am7b5] | [D7] | [Gm7] | [Gm7] |

A2
| [Cm7] | [F7] | [Bbmaj7] | [Ebmaj7] |
| [Am7b5] | [D7] | [Gm7] | [Gm7] |

B
| [Am7b5] | [D7] | [Gm7] | [Gm7] |
| [Cm7] | [F7] | [Bbmaj7] | [Ebmaj7] |

C
| [Am7b5] | [D7] | [Gm7] | [Gm7] |
| [Cm7] | [F7] | [Bbmaj7] | [Ebmaj7] |

Tag
| [Am7b5] | [D7] | [Gm7] | [Gm7] |`,
  },
  {
    slug: 'misty',
    title: 'Misty',
    composer: 'Erroll Garner',
    key: 'Eb',
    bpm: 72,
    style: 'Ballad',
    form: 'AABA 32 bars',
    category: 'songbook',
    body: `A1
| [Ebmaj7] | [Bbm7] [Eb7] | [Abmaj7] | [Abm7] [Db7] |
| [Ebmaj7] [Cm7] | [Fm7] [Bb7] | [Gm7] [C7] | [Fm7] [Bb7] |

A2
| [Ebmaj7] | [Bbm7] [Eb7] | [Abmaj7] | [Abm7] [Db7] |
| [Ebmaj7] [Cm7] | [Fm7] [Bb7] | [Eb6] | [Eb6] |

B
| [Bbm7] | [Eb7b9] | [Abmaj7] | [Abmaj7] |
| [Am7] | [D7] [F7] | [Gm7b5] [C7b9] | [Fm7] [Bb7] |

A3
| [Ebmaj7] | [Bbm7] [Eb7] | [Abmaj7] | [Abm7] [Db7] |
| [Ebmaj7] [Cm7] | [Fm7] [Bb7] | [Eb6] | [Fm7] [Bb7] |`,
  },
  {
    slug: 'body-and-soul',
    title: 'Body and Soul',
    composer: 'Johnny Green',
    key: 'Db',
    bpm: 80,
    style: 'Ballad',
    form: 'AABA 32 bars',
    category: 'songbook',
    body: `A1
| [Ebm7] [Bb7b9] | [Ebm7] [Ab7] | [Dbmaj7] [Gb7] | [Fm7] [Edim7] |
| [Ebm7] | [Cm7b5] [F7] | [Bbm7] [Ebm7] [Ab7] | [Db6] [Bb7b9] |

A2
| [Ebm7] [Bb7b9] | [Ebm7] [Ab7] | [Dbmaj7] [Gb7] | [Fm7] [Edim7] |
| [Ebm7] | [Cm7b5] [F7] | [Bbm7] [Ebm7] [Ab7] | [Db6] [Em7] [A7] |

B
| [Dmaj7] [Em7] | [F#m7] [Gm7] [C7] | [F#m7] [Bm7] [Em7] [A7] | [Dmaj7] |
| [Dm7] [G7] | [Cmaj7] [Ebdim7] | [Dm7] [G7] | [C7] [B7] [Bb7] |

A3
| [Ebm7] [Bb7b9] | [Ebm7] [Ab7] | [Dbmaj7] [Gb7] | [Fm7] [Edim7] |
| [Ebm7] | [Cm7b5] [F7] | [Bbm7] [Ebm7] [Ab7] | [Db6] |`,
  },
  {
    slug: 'my-funny-valentine',
    title: 'My Funny Valentine',
    composer: 'Richard Rodgers / Lorenz Hart',
    key: 'Cm',
    bpm: 66,
    style: 'Ballad',
    form: 'AABA 32 bars',
    category: 'songbook',
    body: `A1
| [Cm] | [Cm] | [Cmmaj7] | [Cm7] |
| [Fm7] | [Fm7] | [Bbm7] | [Eb7] |

A2
| [Abmaj7] | [Abmaj7] | [Dm7b5] | [G7] |
| [Cm] | [Bbm7] [Eb7] | [Abmaj7] [Dm7b5] | [Cm] |

B
| [Am7b5] | [D7] | [Gm7] | [C7] |
| [Fm7] | [Bb7] | [Ebmaj7] | [G7] |

A3
| [Cm] | [Cm] | [Cmmaj7] | [Cm7] |
| [Fm7] | [Bbm7] [Eb7] | [Abmaj7] | [Cm] |`,
  },
  {
    slug: 'summertime',
    title: 'Summertime',
    composer: 'George Gershwin / DuBose Heyward',
    key: 'Am',
    bpm: 84,
    style: 'Ballad',
    form: 'ABA 16 bars',
    category: 'songbook',
    body: `A1
| [Am7] | [Am7] | [Am7] | [Am7] |
| [Dm7] | [Dm7] | [Am7] | [Am7] |

B
| [E7] | [E7] | [Am7] | [Am7] |

Tag
| [Dm7] | [Dm7] | [Am7] | [Am7] |`,
  },
  {
    slug: 'there-will-never-be-another-you',
    title: 'There Will Never Be Another You',
    composer: 'Harry Warren / Mack Gordon',
    key: 'Eb',
    bpm: 160,
    style: 'Swing',
    form: 'AABA 32 bars',
    category: 'songbook',
    body: `A1
| [Ebmaj7] | [Ebmaj7] | [Dm7b5] | [G7] |
| [Cm7] | [Cm7] | [Bbm7] | [Eb7] |

A2
| [Abmaj7] | [Abm7] [Db7] | [Gm7] | [C7] |
| [Fm7] | [Bb7] | [Ebmaj7] | [Fm7] [Bb7] |

B
| [Fm7] | [Fm7] | [Bb7] | [Bb7] |
| [Ebmaj7] | [Ebmaj7] | [Cm7] | [C7] |

A3
| [Abmaj7] | [Abm7] [Db7] | [Gm7] | [C7] |
| [Fm7] | [Bb7] | [Ebmaj7] | [Ebmaj7] |`,
  },
  {
    slug: 'all-of-me',
    title: 'All of Me',
    composer: 'Gerald Marks / Seymour Simons',
    key: 'C',
    bpm: 140,
    style: 'Medium swing',
    form: 'AB 32 bars',
    category: 'songbook',
    body: `A1
| [Cmaj7] | [Cmaj7] | [E7] | [E7] |
| [A7] | [A7] | [Dm7] | [Dm7] |

A2
| [E7] | [E7] | [Am7] | [Am7] |
| [D7] | [D7] | [Dm7] | [G7] |

B1
| [Cmaj7] | [Cmaj7] | [E7] | [E7] |
| [A7] | [A7] | [Dm7] | [Dm7] |

B2
| [Fmaj7] | [Fm6] | [Cmaj7] | [A7] |
| [Dm7] | [G7] | [Cmaj7] | [Cmaj7] |`,
  },
  {
    slug: 'night-and-day',
    title: 'Night and Day',
    composer: 'Cole Porter',
    key: 'Eb',
    bpm: 148,
    style: 'Swing',
    form: 'AABA 32 bars',
    category: 'songbook',
    body: `A1
| [Ebmaj7] | [Ebmaj7] | [C7] | [C7] |
| [Fm7] | [Bb7] | [Ebmaj7] | [Bb7] |

A2
| [Ebmaj7] | [Ebmaj7] | [C7] | [C7] |
| [Fm7] | [Bb7] | [Ebmaj7] | [Ebmaj7] |

B
| [Abmaj7] | [Abmaj7] | [Ebmaj7] | [Ebmaj7] |
| [Cm7] | [F7] | [Fm7] | [Bb7] |

A3
| [Ebmaj7] | [Ebmaj7] | [C7] | [C7] |
| [Fm7] | [Bb7] | [Ebmaj7] | [Ebmaj7] |`,
  },
  {
    slug: 'have-you-met-miss-jones',
    title: 'Have You Met Miss Jones?',
    composer: 'Richard Rodgers / Lorenz Hart',
    key: 'F',
    bpm: 152,
    style: 'Swing',
    form: 'AABA 32 bars',
    category: 'songbook',
    body: `A1
| [Fmaj7] | [F#dim7] | [Gm7] | [C7] |
| [Fmaj7] | [F#dim7] | [Gm7] | [C7] |

A2
| [Am7] | [D7] | [Gm7] | [C7] |
| [Fmaj7] | [D7] | [Gm7] | [C7] |

B (the famous cycle)
| [Bbmaj7] | [Bbmaj7] | [Abm7] [Db7] | [Gbmaj7] |
| [Em7] [A7] | [Dmaj7] | [Abm7] [Db7] | [Gm7] [C7] |

A3
| [Am7] | [D7] | [Gm7] | [C7] |
| [Fmaj7] | [D7] | [Gm7] [C7] | [Fmaj7] |`,
  },
  {
    slug: 'stella-by-starlight',
    title: 'Stella by Starlight',
    composer: 'Victor Young / Ned Washington',
    key: 'Bb',
    bpm: 112,
    style: 'Ballad',
    form: 'AB 32 bars',
    category: 'songbook',
    body: `A1
| [Em7b5] | [A7b9] | [Cm7] | [F7] |
| [Fm7] | [Bb7] | [Ebmaj7] | [Ab7] |

A2
| [Bbmaj7] | [Em7b5] [A7b9] | [Dm7b5] | [G7b9] |
| [Cm7] | [F7] | [Bbmaj7] | [Bbmaj7] |

B1
| [Em7b5] | [A7b9] | [Cm7] | [F7] |
| [Fm7] | [Bb7] | [Ebmaj7] | [Ab7] |

B2
| [Bbmaj7] | [Em7b5] [A7b9] | [Dm7b5] | [G7b9] |
| [Cm7] | [F7] | [Bbmaj7] | [Bbmaj7] |`,
  },
  {
    slug: 'it-could-happen-to-you',
    title: 'It Could Happen to You',
    composer: 'Jimmy Van Heusen / Johnny Burke',
    key: 'Eb',
    bpm: 138,
    style: 'Swing',
    form: 'AABA 32 bars',
    category: 'songbook',
    body: `A1
| [Ebmaj7] | [Cm7] | [Fm7] | [Bb7] |
| [Ebmaj7] | [Cm7] | [Fm7] | [Bb7] |

A2
| [Abm7] | [Db7] | [Gbmaj7] | [Gbmaj7] |
| [Fm7] | [Bb7] | [Ebmaj7] | [Ebmaj7] |

B
| [Abm7] | [Db7] | [Gbmaj7] | [Gbmaj7] |
| [Gm7] | [C7] | [Fm7] | [Bb7] |

A3
| [Ebmaj7] | [Cm7] | [Fm7] | [Bb7] |
| [Ebmaj7] | [Cm7] | [Fm7] [Bb7] | [Ebmaj7] |`,
  },
  {
    slug: 'satin-doll',
    title: 'Satin Doll',
    composer: 'Duke Ellington / Billy Strayhorn',
    key: 'C',
    bpm: 144,
    style: 'Swing',
    form: 'AABA 32 bars',
    category: 'songbook',
    body: `A1
| [Dm7] [G7] | [Dm7] [G7] | [Em7] [A7] | [Em7] [A7] |
| [Am7] [D7] | [Am7] [D7] | [Abm7] [Db7] | [Cmaj7] |

A2
| [Dm7] [G7] | [Dm7] [G7] | [Em7] [A7] | [Em7] [A7] |
| [Am7] [D7] | [Am7] [D7] | [Abm7] [Db7] | [Cmaj7] |

B
| [Gm7] | [C7] | [Fmaj7] | [Fmaj7] |
| [Am7] | [D7] | [Abm7] [Db7] | [Cmaj7] |

A3
| [Dm7] [G7] | [Dm7] [G7] | [Em7] [A7] | [Em7] [A7] |
| [Am7] [D7] | [Am7] [D7] | [Abm7] [Db7] | [Cmaj7] |`,
  },
  {
    slug: 'take-the-a-train',
    title: 'Take the "A" Train',
    composer: 'Billy Strayhorn',
    key: 'C',
    bpm: 168,
    style: 'Swing',
    form: 'AABA 32 bars',
    category: 'songbook',
    body: `A1
| [Cmaj7] | [Cmaj7] | [D7] [D#dim7] | [Em7] |
| [A7] [D7] | [Dm7] | [G7] | [Cmaj7] |

A2
| [Cmaj7] | [Cmaj7] | [D7] [D#dim7] | [Em7] |
| [A7] [D7] | [Dm7] | [G7] | [Cmaj7] |

B
| [Fmaj7] | [Fmaj7] | [Fm7] | [Bb7] |
| [Ebmaj7] | [Ebmaj7] | [Am7] | [D7] |

A3
| [Dm7] | [G7] | [Cmaj7] | [A7] |
| [Dm7] | [G7] | [Cmaj7] | [Dm7] [G7] |`,
  },
  {
    slug: 'autumn-in-new-york',
    title: 'Autumn in New York',
    composer: 'Vernon Duke',
    key: 'F',
    bpm: 84,
    style: 'Ballad',
    form: 'AABA 32 bars',
    category: 'songbook',
    body: `A1
| [Fmaj7] | [Fmaj7] | [Gm7] | [C7] |
| [Fmaj7] | [Fmaj7] | [Gm7] | [C7] |

A2
| [Fmaj7] | [Bbmaj7] | [Am7] | [D7] |
| [Gm7] | [C7] | [Fmaj7] | [C7] |

B
| [Bbm7] | [Eb7] | [Abmaj7] | [Abmaj7] |
| [Am7b5] | [D7] | [Gm7] | [C7] |

A3
| [Fmaj7] | [Fmaj7] | [Gm7] | [C7] |
| [Fmaj7] | [D7] | [Gm7] [C7] | [Fmaj7] |`,
  },

  // ---------- Bebop & blues ----------
  {
    slug: 'blue-bossa',
    title: 'Blue Bossa',
    composer: 'Kenny Dorham',
    key: 'Cm',
    bpm: 150,
    style: 'Bossa / swing',
    form: 'AB 16 bars',
    category: 'bebop',
    body: `A
| [Cm7] | [Cm7] | [Fm7] | [Fm7] |
| [Dm7b5] | [G7b9] | [Cm7] | [Cm7] |

B
| [Ebm7] | [Ab7] | [Dbmaj7] | [Dbmaj7] |
| [Dm7b5] | [G7b9] | [Cm7] | [Cm7] |`,
  },
  {
    slug: 'take-five',
    title: 'Take Five',
    composer: 'Paul Desmond',
    key: 'Ebm',
    bpm: 174,
    style: '5/4 groove',
    form: 'AAB 24 bars',
    category: 'bebop',
    body: `A1
| [Ebm7] | [Bbm7] | [Ebm7] | [Bbm7] |
| [Ebm7] | [Bbm7] | [Ebm7] | [Bbm7] |

A2
| [Ebm7] | [Bbm7] | [Ebm7] | [Bbm7] |
| [Ebm7] | [Bbm7] | [Ebm7] | [Bbm7] |

B
| [Abm7] | [Db7] | [Gbmaj7] | [Gbmaj7] |
| [Abm7] | [Db7] | [Ebm7] | [Bbm7] |`,
  },
  {
    slug: 'blue-monk',
    title: 'Blue Monk',
    composer: 'Thelonious Monk',
    key: 'Bb',
    bpm: 128,
    style: 'Jazz blues',
    form: '12-bar blues',
    category: 'bebop',
    body: `12-bar blues in Bb
| [Bb7] | [Eb7] | [Bb7] | [Bb7] |
| [Eb7] | [Eb7] | [Bb7] | [Bb7] |
| [F7] | [Eb7] | [Bb7] | [F7] |`,
  },
  {
    slug: 'c-jam-blues',
    title: 'C Jam Blues',
    composer: 'Duke Ellington',
    key: 'C',
    bpm: 132,
    style: 'Jazz blues',
    form: '12-bar blues',
    category: 'bebop',
    body: `12-bar blues in C
| [C7] | [C7] | [C7] | [C7] |
| [F7] | [F7] | [C7] | [C7] |
| [G7] | [F7] | [C7] | [G7] |`,
  },
  {
    slug: 'straight-no-chaser',
    title: 'Straight, No Chaser',
    composer: 'Thelonious Monk',
    key: 'F',
    bpm: 152,
    style: 'Jazz blues',
    form: '12-bar blues',
    category: 'bebop',
    body: `12-bar blues in F
| [F7] | [Bb7] | [F7] | [F7] |
| [Bb7] | [Bb7] | [F7] | [F7] |
| [Gm7] | [C7] | [F7] [D7] | [Gm7] [C7] |`,
  },
  {
    slug: 'freddie-freeloader',
    title: 'Freddie Freeloader',
    composer: 'Miles Davis',
    key: 'Bb',
    bpm: 138,
    style: 'Jazz blues',
    form: '12-bar blues',
    category: 'bebop',
    body: `12-bar blues in Bb
| [Bb7] | [Eb7] | [Bb7] | [Bb7] |
| [Eb7] | [Eb7] | [Bb7] | [Bb7] |
| [F7] | [Eb7] | [Bb7] | [F7] |`,
  },
  {
    slug: 'so-what',
    title: 'So What',
    composer: 'Miles Davis',
    key: 'Dm',
    bpm: 132,
    style: 'Modal',
    form: 'AABA 32 bars',
    category: 'bebop',
    body: `A1 (D dorian)
| [Dm7] | [Dm7] | [Dm7] | [Dm7] |

A2
| [Dm7] | [Dm7] | [Dm7] | [Dm7] |

B (up a half step)
| [Ebm7] | [Ebm7] | [Ebm7] | [Ebm7] |

A3
| [Dm7] | [Dm7] | [Dm7] | [Dm7] |`,
  },
  {
    slug: 'four',
    title: 'Four',
    composer: 'Miles Davis',
    key: 'Eb',
    bpm: 168,
    style: 'Bebop',
    form: 'AABA 32 bars',
    category: 'bebop',
    body: `A1
| [Ebmaj7] | [Ebmaj7] | [Fm7] | [Bb7] |
| [Ebmaj7] | [Ebmaj7] | [Fm7] | [Bb7] |

A2
| [Ebmaj7] | [Ebmaj7] | [Gm7] | [C7] |
| [Fm7] | [Bb7] | [Ebmaj7] | [Ebmaj7] |

B
| [Abmaj7] | [Abmaj7] | [Fm7] | [Bb7] |
| [Ebmaj7] | [Ebmaj7] | [Fm7] | [Bb7] |

A3
| [Ebmaj7] | [Ebmaj7] | [Gm7] | [C7] |
| [Fm7] | [Bb7] | [Ebmaj7] | [Ebmaj7] |`,
  },
  {
    slug: 'night-in-tunisia',
    title: 'A Night in Tunisia',
    composer: 'Dizzy Gillespie / Frank Paparelli',
    key: 'Dm',
    bpm: 156,
    style: 'Latin / bebop',
    form: 'AABA 32 bars',
    category: 'bebop',
    body: `A1
| [Eb7] | [Dm6] | [Eb7] | [Dm6] |
| [Eb7] | [Dm6] | [Em7b5] [A7] | [Dm] |

A2
| [Eb7] | [Dm6] | [Eb7] | [Dm6] |
| [Eb7] | [Dm6] | [Em7b5] [A7] | [Dm] |

B
| [Am7b5] | [D7b9] | [Gm7] | [Gm7] |
| [Gm7b5] | [C7b9] | [Fmaj7] | [Em7b5] [A7] |

A3
| [Eb7] | [Dm6] | [Eb7] | [Dm6] |
| [Eb7] | [Dm6] | [Em7b5] [A7] | [Dm] |`,
  },

  // ---------- Son cubano & bolero ----------
  {
    slug: 'lagrimas-negras',
    title: 'Lágrimas Negras',
    composer: 'Miguel Matamoros',
    key: 'Dm',
    bpm: 96,
    style: 'Son cubano / bolero',
    form: 'Intro + AAB 32 bars',
    category: 'latin',
    body: `Intro
| [Dm] | [D7] | [Gm] | [A7] |
| [Dm] | [A7] | [Dm] | [A7] |

A1
| [Dm] | [D7] | [Gm] | [Gm] |
| [C7] | [F] | [Dm] | [A7] |

A2
| [Dm] | [D7] | [Gm] | [Gm] |
| [C7] | [F] | [A7] | [Dm] |

B (coro)
| [Dm] | [A7] | [Gm] | [A7] |
| [Dm] | [A7] | [Gm] | [Dm] |
| [A7] | [Dm] | [A7] | [Dm] |

C (el jardinero)
| [Dm] | [A7] | [Dm] | [A7] |
| [Dm] | [Gm] | [A7] | [Dm] |`,
  },

  // ---------- American songbook ----------
  {
    slug: 'nature-boy',
    title: 'Nature Boy',
    composer: 'eden ahbez',
    key: 'Dm',
    bpm: 72,
    style: 'Ballad (Nat King Cole, 1961)',
    form: "A B A B' — 32 bars",
    category: 'songbook',
    body: `A1
| [A7] | [Dm] | [Gm] | [A7] |
| [Dm] | [Gm7] | [A] | [A7] |
| [Dm] | [Dm7] | [Dm7] | [Dm6] |
| [Gm7] | [Dm] | [A7] | [A7] |

A2
| [Dm] | [Gm] | [A7] | [Dm] |
| [Gm7] | [A] | [A7] | [Dm] |
| [Dm7] | [Dm7] | [Dm6] | [Gm7] |
| [Dm] | [A7] | [A7] | [A7] |

B
| [Cdim] | [Gm7] | [Em] | [Dm] |
| [Dm7] | [Em] | [A7] | [Em] |
| [A7] | [Em] | [A7] | [Aaug] |
| [Dm] | [A7] | [Dm] | [Dm] |`,
  },

  // ---------- Son jarocho (Veracruz) ----------
  // Fiddle-and-jarana music: a copla in minor or major, then a zapateado break on the
  // same two chords. The jarana carries the rhythm, so the chart stays very plain.
  {
    slug: 'la-bamba',
    title: 'La Bamba',
    composer: 'Traditional (Veracruz)',
    key: 'C',
    bpm: 105,
    style: 'Son jarocho',
    form: 'Intro + copla + zapateado',
    category: 'jarocho',
    source: 'LaCuerda (C–F–G)',
    body: `Intro
| [C] | [F] | [G] | [C] |
| [C] | [F] | [G] | [C] |

Copla
| [C] | [F] | [G] | [C] |
| [C] | [F] | [G] | [C] |

Zapateado
| [F] | [G] | [C] | [C] |
| [F] | [G] | [C] | [C] |`,
    lyrics: `Para bailar la bamba
para bailar la bamba
se necesita una poca de gracia
una poca de gracia pa' mí, pa' ti
ay, arriba y arriba
ay, arriba y arriba
por ti seré, por ti seré, por ti seré

Yo no soy marinero
yo no soy marinero
soy capitán, soy capitán
soy capitán

Bamba, bamba
bamba, bamba
bamba, bamba
bamba, bamba`,
  },
  {
    slug: 'el-cascabel',
    title: 'El Cascabel',
    composer: 'Lorenzo Barcelata',
    key: 'Am',
    bpm: 112,
    style: 'Son jarocho',
    form: 'Intro + copla + coro',
    category: 'jarocho',
    // The minor son: i and V7 the whole way, no other changes.
    source: 'LaCuerda / TunaEspaña (Am–E7)',
    note: 'Chords only: the words are Lorenzo Barcelata\u2019s (1933) and are not included.',
    body: `Intro
| [Am] | [E7] | [Am] | [E7] |

Copla
| [Am] | [Am] | [E7] | [E7] |
| [Am] | [E7] | [Am] | [E7] |

Coro
| [Am] | [Am] | [E7] | [E7] |
| [Am] | [E7] | [Am] | [Am] |

Jarana solo
| [Am] [E7] | [Am] [E7] | [Am] [E7] | [Am] [Am] |`,
  },
  {
    slug: 'la-bruja',
    title: 'La Bruja',
    composer: 'Traditional (Veracruz)',
    key: 'Am',
    bpm: 110,
    style: 'Son jarocho',
    form: 'Intro + copla + diálogo',
    category: 'jarocho',
    source: 'LaCuerda (Tlen Huicani): i–VII–VI–V7',
    body: `Intro
| [Am] | [A7] | [Dm] | [Am] |
| [E7] | [Am] | [Am] | [E7] |

Copla
| [Am] | [G] | [F] | [E7] |
| [Am] | [Am] | [G] | [F] |
| [E7] | [Am] | [Am] | [Am] |

Diálogo
| [A7] | [Dm] | [Am] | [Am] |
| [E7] | [Am] | [E7] | [Am] |`,
    lyrics: `Ay, qué bonito es volar
a las dos de la mañana
a las dos de la mañana
ay, qué bonito es volar, ay, mamá
volar y dejarse caer
en los brazos de una dama
ay, qué bonito es volar
a las dos de la mañana

Bruja, bruja, bruja
¿cuántas criaturitas se ha chupado usted?
ando en pretensiones de chuparme a usted`,
  },
  {
    slug: 'el-siquisiri',
    title: 'El Siquisirí',
    composer: 'Traditional (Veracruz)',
    key: 'C',
    bpm: 104,
    style: 'Son jarocho',
    form: 'Intro + copla + estribillo',
    category: 'jarocho',
    // A saludo son: the jarana method writes it in G (Sol–Do–Re7), the guitar books in C.
    source: 'LaCuerda (Tlen Huicani): G7–C–F',
    body: `Intro
| [G7] | [C] | [F] | [G7] |

Copla
| [C] | [C] | [F] | [G7] |
| [C] | [C] | [F] | [G7] |

Estribillo
| [C] | [F] | [G7] | [C] |
| [C] | [F] | [G7] | [C] |`,
    lyrics: `Muy buenas noches, señores
señoras y señoritas
muy buenas noches, señores
a todas las florecitas
de rostros cautivadores
para todas las bonitas
de estos pobres cantadores

Ay, que sí, que sí, que no
entre el arpa y la jarana
se armoniza un buen sonido
ahora sí, mañana no
con la grande sí, con la chica no
por tradición siempre gana
el aplauso merecido`,
  },
  {
    slug: 'balaju',
    title: 'Balajú',
    composer: 'Traditional (Veracruz)',
    key: 'C',
    bpm: 100,
    style: 'Son jarocho',
    form: 'Intro + copla + estribillo',
    category: 'jarocho',
    // The textbook Balajú turnaround: I–V7–I–I7–IV–D7–V7.
    source: 'LaCuerda (Tlen Huicani / Illapu)',
    body: `Intro
| [C] | [G7] | [C] | [C7] |
| [F] | [D7] | [G7] | [C] |

Copla
| [C] | [C] | [F] | [F] |
| [G7] | [G7] | [C] | [C] |

Estribillo
| [C] | [G7] | [C] | [C7] |
| [F] | [D7] | [G7] | [C] |`,
    lyrics: `Balajú se fue a la guerra
y no me quiso llevar
y no me quiso llevar
Balajú se fue a la guerra

Le dijo a su compañera
vámonos a navegar
a ver quién llega primero
al otro lado del mar

Balajú, balajú
balajú, balajú`,
  },
  // The sones below come from the "Como la brisa del viento" harmonic table (son,
  // mode, Roman-numeral progression). It gives one cycle per son and no letter-name
  // key, so the key here is the common guitar one, and the fuga repeats the cycle.
  {
    slug: 'la-morena',
    title: 'La Morena',
    composer: 'Traditional (Veracruz)',
    key: 'Am',
    bpm: 108,
    style: 'Son jarocho',
    form: 'Intro + copla',
    category: 'jarocho',
    source: 'harmonic table (i–V7–i–iv)',
    body: `Intro
| [Am] | [E7] | [Am] | [E7] |

Copla
| [Am] | [E7] | [Am] | [Dm] |
| [Am] | [E7] | [Am] | [Am] |`,
    // The third copla is the "no llores, hermana, no" verse, and the despedida after it
    // is the generic farewell used across the sones.
    lyrics: `Morena de labios rojos
y cabello ensortijado,
a cuántos habrás dejado
con el pecado en los ojos

Una morena me dijo
que la llevara a Jamapa,
y era mentira, señores,
que la llevaba a su casa

A la torre del olvido
me subieron con cadenas,
si usted me hubiera querido
no fueran tantas mis penas,
ni anduviera yo perdido
mirando caras ajenas

No llores, hermana, no,
por mala que sea la suerte,
que hasta ni la misma muerte
hará que te olvide yo

Ay, adiós, adiós, adiós,
hasta ni la misma muerte,
otra vuelta y más adiós,
hará que te olvide yo`,
  },
  {
    slug: 'chiles-verdes',
    title: 'Los Chiles Verdes',
    composer: 'Traditional (Veracruz)',
    key: 'Am',
    bpm: 112,
    style: 'Son jarocho',
    form: 'Intro + copla',
    category: 'jarocho',
    source: 'harmonic table (i–VII–III–V7)',
    body: `Intro
| [Am] | [G] | [C] | [E7] |

Copla
| [Am] | [G] | [C] | [E7] |
| [Am] | [G] | [C] | [E7] |`,
    lyrics: `Chiles verdes me pediste,
chiles verdes te he de dar,
para qué son chiles verdes
si no para enamorar

Chiles verdes me pediste,
chiles verdes te he de dar,
si te pican, no me culpes,
que tú los quisiste probar`,
  },
  {
    slug: 'el-chuchumbe',
    title: 'El Chuchumbé',
    composer: 'Traditional (18th century, Veracruz)',
    key: 'C',
    bpm: 116,
    style: 'Son jarocho',
    form: 'Intro + copla',
    category: 'jarocho',
    source: 'harmonic table (I–I7–IV–I–V7–I)',
    // The 1766 Inquisition file (AGN, Inquisición vol. 1052) holds these coplas. The text
    // below is the documented 18th-century text quoted by Deanda-Camacho, Mester 36.
    body: `Intro
| [C] | [C7] | [F] | [C] |
| [G7] | [C] | [G7] | [C] |

Copla
| [C] | [C7] | [F] | [C] |
| [G7] | [C] | [C] | [C] |`,
    lyrics: `En la esquina está parado
un fraile de la Merced,
con los hábitos alzados
enseñando el chuchumbé

Que te pongas bien,
que te pongas mal,
el chuchumbé te he de soplar

Me casé con un soldado,
lo hicieron cabo de escuadra,
y todas las noches quiere,
su merced, montar la guardia

Cuando se fue mi marido
no me dejó qué comer,
y yo lo busco mejor
bailando el chuchumbé

¿Qué te puede dar un fraile
por mucho amor que te tenga?
Un polvito de tabaco
y un responso cuando mueras`,
  },
  {
    slug: 'la-cana',
    title: 'La Caña',
    composer: 'Patricio Hidalgo',
    key: 'Am',
    bpm: 104,
    style: 'Son jarocho',
    form: 'Intro + copla',
    category: 'jarocho',
    source: 'harmonic table (i–V7–I, iv descending)',
    note: 'Chords only: the words are Patricio Hidalgo’s and are not included.',
    body: `Intro
| [Am] | [E7] | [A] | [A] |

Copla
| [Am] | [E7] | [A] | [A] |
| [Dm] | [Dm(maj7)] | [Dm7] | [Dm6] |
| [Am] | [E7] | [Am] | [Am] |`,
  },
  {
    slug: 'el-toro-zacamandu',
    title: 'El Toro Zacamandú',
    composer: 'Traditional (Veracruz)',
    key: 'C',
    bpm: 120,
    style: 'Son jarocho',
    form: 'Intro + copla',
    category: 'jarocho',
    source: 'harmonic table (I–V7–IV–V7)',
    body: `Intro
| [C] | [G7] | [F] | [G7] |

Copla
| [C] | [G7] | [F] | [G7] |
| [C] | [F] | [G7] | [C] |`,
    lyrics: `Allá viene el toro,
cuidado se te va,
si te coge la manga
no te vuelve a soltar

Soy hombre de soga y asa,
ay, dime cómo se laza
a un toro zacamandú`,
  },
  {
    slug: 'la-iguana',
    title: 'La Iguana',
    composer: 'Traditional (Veracruz)',
    key: 'C',
    bpm: 112,
    style: 'Son jarocho',
    form: 'Intro + copla',
    category: 'jarocho',
    source: 'harmonic table (I–I7–IV–V7)',
    body: `Intro
| [C] | [C7] | [F] | [G7] |

Copla
| [C] | [C7] | [F] | [G7] |
| [C] | [C7] | [F] | [G7] |`,
    lyrics: `Iguana mía,
¿para dónde vas?
Que voy pal pueblo
de Soledad

Dicen que la iguana es verde,
la verdad tienen razón,
verde son los ojos míos
cuando me dan un empujón`,
  },
  {
    slug: 'el-pajaro-cu',
    title: 'El Pájaro Cú',
    composer: 'Traditional (Veracruz)',
    key: 'C',
    bpm: 108,
    style: 'Son jarocho',
    form: 'Intro + copla',
    category: 'jarocho',
    source: 'harmonic table (I–V7–IV)',
    body: `Intro
| [C] | [G7] | [F] | [C] |

Copla
| [C] | [G7] | [F] | [C] |
| [C] | [G7] | [F] | [C] |`,
    lyrics: `Por ti, pajarito cú,
que fuiste mi buen amante,
vuela, vuela, pajarito,
que se te cae la tarde`,
  },
  {
    slug: 'la-manta',
    title: 'La Manta',
    composer: 'Traditional (Veracruz, 19th century)',
    key: 'G',
    bpm: 112,
    style: 'Son jarocho',
    form: 'Intro + coplas + fuga',
    category: 'jarocho',
    // A son de montón: the published cifra gives the whole cycle in G, one IV in the
    // middle of a I–V7 oscillation.
    source: 'fandangueros chord table (G: I–V7–I–V7–I–IV–I–V7–I)',
    body: `Intro
| [G] | [D7] | [G] | [D7] |

Copla
| [G] | [D7] | [G] | [D7] |
| [G] | [C] | [G] | [D7] |

Fuga
| [G] [D7] | [G] [D7] | [G] [C] | [G] [D7] |`,
    lyrics: `Para bordar la manta
se necesita,
una madeja de hilo
y una agujita

Ventanas a la calle
son peligrosas
para padres que tienen
hijas hermosas

A muchos no les gusta
la cinta negra,
porque dicen que es luto
y a mí me alegra

¿Cómo quieres que tenga
la ropa blanca,
si yo soy carbonero
de Tlacotalpan?

Ay, sí, Mariquita, sí,
ay, sí, Mariquita, no,
y tú llevarás la manta,
la manta, manta, para los dos`,
  },

  // ---------- Huayno & Andean ----------
  // Andean huayno sits on a galloping 2/4 with i - VII - VI - V7, and the coro lifts
  // to the relative major. The fuga is the same tune at double speed.
  // "Águila Andina" was removed: no huayno of that name is published. The only song
  // with the title is a 2023 Luiz Murá track, so the chart here was invented.
  {
    slug: 'ojos-azules',
    title: 'Ojos Azules',
    composer: 'Gilberto Rojas Enríquez (also credited to Manuel Casazola)',
    key: 'Am',
    bpm: 100,
    style: 'Huayno',
    form: 'Intro + copla + segunda',
    category: 'huayno',
    source: 'LaCuerda',
    body: `Intro
| [Am] | [G] | [C] | [E7] |

Copla
| [Am] | [G] | [C] | [G] |
| [C] | [E7] | [Am] | [Am] |

Segunda
| [G] | [C] | [G] | [C] |
| [G] | [E7] | [Am] | [Am] |

Fuga
| [Am] [G] | [C] [E7] | [Am] [G] | [C] [E7] |`,
  },
  {
    slug: 'valicha',
    title: 'Valicha',
    composer: 'Miguel Ángel Hurtado Delgado',
    key: 'Bm',
    bpm: 104,
    style: 'Huayno cusqueño',
    form: 'Intro + coplas + fuga',
    category: 'huayno',
    source: 'Cifra Club (key Bm)',
    body: `Intro
| [G] | [D] | [G] | [D] |
| [F#7] | [Bm] | [F#7] | [Bm] |

Copla
| [D] | [G] | [D] | [D] |
| [F#7] | [Bm] | [F#7] | [Bm] |

Copla 2
| [G] | [D] | [G] | [D] |
| [F#7] | [Bm] | [F#7] | [Bm] |

Fuga
| [D] | [G] | [D] | [G] |
| [Bm] | [Bm] | [F#7] | [Bm] |`,
  },
  {
    slug: 'carnaval-de-ayacucho',
    title: 'Carnaval de Ayacucho',
    composer: 'Traditional (Ayacucho)',
    key: 'Am',
    bpm: 116,
    style: 'Huayno / carnaval',
    form: 'Intro + copla + fuga',
    category: 'huayno',
    // No published cifra exists for this carnaval: the bars follow machine
    // transcriptions of the Dúo Ayacucho recording, so treat them as a guide.
    source: 'no published chart',
    body: `Intro
| [Am] | [G] | [F] | [E7] |

Copla
| [Am] | [Am] | [C] | [C] |
| [G] | [G] | [Am] | [Am] |

Fuga
| [Am] [C] | [G] [Am] | [Am] [C] | [G] [Am] |`,
  },
  {
    slug: 'el-condor-pasa',
    title: 'El Cóndor Pasa',
    composer: 'Daniel Alomía Robles',
    key: 'Am',
    bpm: 96,
    style: 'Sanjuanito / huayno',
    form: 'Intro + AABA',
    category: 'huayno',
    // Instrumental in Robles' 1913 zarzuela, so there are no words to ship.
    source: 'Cifra Club (key Am)',
    body: `Intro
| [Am] | [C] | [E7] | [Am] |

A1
| [Am] | [C] | [E7] | [Am] |
| [G] | [Am] | [E7] | [Am] |

A2
| [Am] | [C] | [E7] | [Am] |
| [G] | [Am] | [E7] | [Am] |

B
| [F] | [C] | [F] | [C] |
| [E7] | [Am] | [E7] | [Am] |`,
  },
  {
    slug: 'virgenes-del-sol',
    title: 'Vírgenes del Sol',
    composer: 'Jorge Bravo de Rueda',
    key: 'Am',
    bpm: 100,
    style: 'Sanjuanito / huayno',
    form: 'Intro + copla + coro',
    category: 'huayno',
    // Only a 1930s score and machine transcriptions survive; the chord pool below is
    // the one they share, but no human-edited cifra could be checked.
    source: 'no published chart',
    body: `Intro
| [Am] | [E7] | [F] | [Dm] |

Copla
| [Am] | [Am] | [F] | [F] |
| [Dm] | [Dm] | [E7] | [E7] |

Copla 2
| [Am] | [Am] | [F] | [F] |
| [Dm] | [E7] | [Am] | [Am] |

Coro
| [C] | [C] | [G] | [G] |
| [F] | [E7] | [Am] | [Am] |`,
  },

  // ---------- Folklore & nueva canción ----------
  {
    slug: 'mi-querencia',
    title: 'Mi Querencia',
    composer: 'Simón Díaz',
    key: 'Em',
    bpm: 96,
    style: 'Pasaje / joropo llanero',
    form: 'Copla + pasajes AABB',
    category: 'folklore',
    // Charts exist in Em (Cifra Club) and in Am (LaCuerda, which matches the audio).
    source: 'Cifra Club (key Em)',
    body: `A1
| [Em] [B7] | [Em] | [G] | [C] |
| [B7] | [Em] | [B7] | [Em] |

A2
| [D] | [G] | [F#] | [B7] |
| [Am] | [Em] | [B7] | [Em] |

B1
| [Em] [B7] | [Em] | [Am] | [Em] |
| [B7] | [Em] | [B7] | [Em] |

B2
| [D] | [G] | [F#] | [B7] |
| [Am] | [Em] | [B7] | [Em] [Bm] |`,
  },
  {
    slug: 'una-casita-bella',
    title: 'Una Casita Bella (Quiero comprar para ti)',
    composer: 'Juan Briceño Zapata / Germán Fleitas Beroes',
    key: 'Em',
    bpm: 108,
    style: 'Joropo / pasaje',
    form: 'Copla + estribillo',
    category: 'folklore',
    source: 'TuCuatro (Em–Bm–F–B7)',
    note: 'Chords only: the words are Juan Briceño Zapata\u2019s and the music Germán Fleitas Beroes\u2019, and are not included.',
    body: `Intro
| [Em] | [Bm] | [F] | [B7] |

Copla
| [Em] | [Bm] | [F] | [B7] |
| [Em] | [Bm] | [F] | [B7] |

Cierre
| [F] | [B7] | [Em] | [Em] |`,
  },
  {
    slug: 'gracias-a-la-vida',
    title: 'Gracias a la Vida',
    composer: 'Violeta Parra (Mercedes Sosa)',
    key: 'Am',
    bpm: 100,
    style: 'Nueva canción',
    form: 'Copla repetida',
    category: 'folklore',
    // The plain Am–Dm–G–C version is a simplification; iiø7–V7 is the real changes.
    source: 'Cifra Club (Violeta Parra)',
    body: `Copla
| [Am] | [Bm7b5] | [E7] | [Am] |
| [G] | [C] | [Gm7] | [F] |

Copla 2
| [Am] | [Bm7b5] | [E7] | [Am] |
| [G] | [C] | [Bm7b5] | [E7] |

Cierre
| [Bm7b5] | [E7] | [Am] | [Am] |`,
  },
  {
    slug: 'alfonsina-y-el-mar',
    title: 'Alfonsina y el Mar',
    composer: 'Ariel Ramírez / Félix Luna (Mercedes Sosa)',
    key: 'Am',
    bpm: 76,
    style: 'Zamba / canción',
    form: 'Intro + AAB',
    category: 'folklore',
    // The Cifra Club chart is in Fm; these are the same changes in Am. Bm7b5 is real.
    source: 'Cifra Club / LaCuerda',
    body: `Intro
| [Am] | [Bm7b5] | [E7] | [Am] |

A1
| [Am] | [Bm7b5] | [E7] | [Am] |
| [Dm7] | [G7] | [Cmaj7] | [Fmaj7] |

A2
| [Am] | [Bm7b5] | [E7] | [Am] |
| [Dm7] | [G7] | [Cmaj7] | [Am] |

Estribillo
| [Dm7] | [G7] | [Cmaj7] | [Cmaj7] |
| [Bm7b5] | [E7] | [Am] | [Am] |
| [Bm7b5] | [E7] | [Am] | [Am] |`,
  },
  {
    slug: 'todo-cambia',
    title: 'Todo Cambia',
    composer: 'Julio Numhauser (Mercedes Sosa)',
    key: 'C',
    bpm: 92,
    style: 'Nueva canción',
    form: 'Intro + copla + estribillo',
    category: 'folklore',
    source: 'Cifra Club (Mercedes Sosa)',
    body: `Intro
| [C] | [G] | [Dm] | [Am] [G] |

Copla
| [C] | [G] | [Dm] | [Am] [G] |
| [C] | [G] | [Dm] | [Am] [G] |

Estribillo
| [C] | [G] | [Dm] | [Am] [G] |
| [C] | [G] | [Dm] | [Am] [G] |`,
  },
  {
    slug: 'solo-le-pido-a-dios',
    title: 'Sólo le Pido a Dios',
    composer: 'León Gieco (Mercedes Sosa)',
    key: 'G',
    bpm: 84,
    style: 'Nueva canción',
    form: 'Intro + coplas',
    category: 'folklore',
    // Guitar shapes in G; with a capo on 4 the song sounds in B, as recorded.
    source: 'Cifra Club (G shapes, capo 4)',
    body: `Intro
| [Em] | [Em] | [Em] | [Em] |

Copla
| [G] | [C9] | [G] | [G] |
| [C] | [Bm] | [Am] | [Am] |
| [Bm] | [G] | [D] | [D] |
| [C] | [B7] | [Em] | [Em] |`,
  },
  {
    slug: 'como-la-cigarra',
    title: 'Como la Cigarra',
    composer: 'María Elena Walsh (Mercedes Sosa)',
    key: 'A',
    bpm: 92,
    style: 'Canción',
    form: 'Copla + estribillo',
    category: 'folklore',
    source: 'Cifra Club (key A, no capo)',
    body: `Copla
| [E] | [Emaj7] | [E7] | [A] |
| [A] | [G#m] | [F#m7] | [B7] |

Estribillo
| [A7] | [B7] | [G#m] | [C#m] |
| [F#m] | [B7] | [E] | [E] |`,
  },
  {
    slug: 'los-hermanos',
    title: 'Los Hermanos',
    composer: 'Atahualpa Yupanqui',
    key: 'Dm',
    bpm: 80,
    style: 'Milonga',
    form: 'Copla repetida',
    category: 'folklore',
    source: 'Cifra Club (key Dm)',
    body: `Copla
| [Dm] | [A7] | [Dm] | [A7] |
| [Gm] | [F] | [A7] | [Dm] |

Copla 2
| [Dm] | [A7] | [Dm] | [A7] |
| [Gm] | [F] | [A7] | [Dm] |`,
  },
  {
    slug: 'el-arriero',
    title: 'El Arriero',
    composer: 'Atahualpa Yupanqui',
    key: 'Em',
    bpm: 88,
    style: 'Canción / milonga',
    form: 'Copla + estribillo',
    category: 'folklore',
    source: 'Cifra Club / LaCuerda',
    body: `Copla
| [Em] | [B7] | [Em] | [Em] |
| [E7] | [Am] | [Em] [B7] | [Em] |

Estribillo
| [Am] | [Em] | [Am] | [Em] |
| [Am] | [Em] [B7] | [Em] | [Em] |`,
  },
  {
    slug: 'luna-tucumana',
    title: 'Luna Tucumana',
    composer: 'Atahualpa Yupanqui',
    key: 'Em',
    bpm: 96,
    style: 'Zamba',
    form: 'Copla + estribillo',
    category: 'folklore',
    source: 'Ultimate Guitar / Cifra Club',
    body: `Copla
| [Em] | [B7] | [Em] | [Em] |
| [Am] | [Em] | [B7] | [Em] |

Estribillo
| [G] | [D] | [G] | [D] |
| [Am] | [Em] | [B7] | [Em] |`,
  },
  {
    slug: 'caminito-del-indio',
    title: 'Caminito del Indio',
    composer: 'Atahualpa Yupanqui',
    key: 'Am',
    bpm: 84,
    style: 'Canción andina',
    form: 'Copla + estribillo',
    category: 'folklore',
    source: 'LaCuerda (am, 3/8)',
    body: `Copla
| [Am] | [E7] | [A] | [A] |
| [G7] | [C] | [C] | [C] |
| [C] | [E7] | [Am] | [E7] |

Estribillo
| [C] | [F] | [C] | [C] |
| [E7] | [Am] | [E7] | [Am] |`,
  },

  // ---------- Pop & rock ----------
  // Modern pop sits on one four-chord cell that repeats under every line. The bar
  // lines below follow the UG tab (B major / G#m); the D#7 is the chord that pulls
  // back to the minor tonic, so it is written as a dominant all through.
  {
    slug: 'stolen-dance',
    title: 'Stolen Dance',
    composer: 'Clemens Rehbein (Milky Chance)',
    key: 'G#m',
    bpm: 113,
    style: 'Pop',
    form: 'Intro + verse + chorus + bridge',
    category: 'pop',
    source: 'Ultimate Guitar tab in B major (G#m–F#–E–B–D#7)',
    note: 'Chords only: the words and music are Clemens Rehbein’s (Milky Chance, 2013) and are not included.',
    body: `Intro
| [G#m] | [F#] | [E] | [B] [D#7] |
| [G#m] | [F#] | [E] | [B] [D#7] |

Verse
| [G#m] | [F#] | [E] | [B] [D#7] |
| [G#m] | [F#] | [E] | [B] [D#7] |
| [G#m] | [F#] | [E] | [B] [D#7] |
| [G#m] | [F#] | [E] | [B] [D#7] |

Chorus
| [E] | [B] | [D#7] [G#m] | [F#] |
| [E] [B] | [D#7] [G#m] | [F#] | [F#] |
| [E] | [B] | [D#7] [G#m] | [F#] |
| [E] [B] | [D#7] [G#m] | [F#] | [F#] |

Bridge
| [G#m] | [F#] | [E] | [B] [D#7] |
| [G#m] | [F#] | [E] | [B] [D#7] |

Ending
| [G#m] | [G#m] |`,
  },

  {
    slug: 'tuyo-narcos',
    title: 'Tuyo (Narcos theme)',
    composer: 'Rodrigo Amarante',
    key: 'C#m',
    bpm: 111,
    style: 'Pop',
    form: 'Intro + verse + pre-chorus + chorus',
    category: 'pop',
    source: 'Ultimate Guitar / GuitarTuna tab in C#m (GuitarTuna also gives a capo-4 Em version)',
    note: 'Chords only: the words and music are Rodrigo Amarante’s (2015) and are not included.',
    tip: 'Beginner version: put a capo on fret 4 and play open Am–Dm–E7 shapes. You hear C#m–F#m–G#7, the same chords as the chart.',
    body: `Intro
| [C#m] | [D#m7b5] | [G#7] | [C#m] |
| [C#m] | [D#m7b5] | [G#7] | [C#m] |
| [G#7] | [C#m] | [C#m] | [C#m] |

Verse
| [C#m] | [D#m7b5] | [G#7] [C#m] | [C#m] |
| [C#m] | [D#m7b5] | [G#7] [C#m] | [C#7b9] |
| [F#m7] | [B7] [E] | [A] [D#m7b5] | [G#7] [C#m] |
| [F#m7] | [B7] [E] | [A] [D#m7b5] | [G#7] [C#m] |

Pre-chorus
| [A] | [G#7] | [A] | [G#7] |
| [A] | [G#7] | [G#7] | [G#7] |

Chorus
| [C#m] [B] | [A] [G#7] | [C#m] | [C#m] |
| [C#m] [B] | [A] [G#7] | [C#m] | [C#m] |

Ending
| [F#m7] | [G#7] | [C#m] | [C#m] |`,
  },

  // ---------- American songbook ----------
  {
    slug: 'goodnight-my-love',
    title: 'Goodnight My Love',
    composer: 'Harry Revel & Mack Gordon',
    key: 'F',
    bpm: 100,
    style: 'Swing ballad',
    form: 'AABA 32 bars',
    category: 'songbook',
    source: 'The standard G changes (Gordon/Revel, 1936) moved down a whole step to F; tempo is approximate for the Benny Goodman / Ella Fitzgerald take of 5 Nov 1936.',
    note: 'Chords only: the words and music are Harry Revel’s and Mack Gordon’s (1936) and are not included. Ella Fitzgerald sang it with Benny Goodman.',
    body: `Intro
| [F6] | [Gm7] | [C7] | [F6] |

A1
| [C9] [F6] [F6/9] [F6] | [Am7b5] [C7] |
| [Gm7] [C9] [Gm7] [Bbdim] | [F6] |
| [Fmaj7] [Am7] [Abm7] [Gm7] | [Bb] [Bbmaj7] [Bbm] [Bbm7] |
| [D] [Daug7] [D7] [G7] | [Fdim] [C7] |

A2
| [C9] [F6] [F6/9] [F6] | [Am7b5] [C7] |
| [Gm7] [C9] [Gm7] [Bbdim] | [Fdim] |
| [Bb] [Bbm] [F] [F/E] | [Am7] |
| [C9] [F6] [F6/9] [Am7b5] | [D7] |

Bridge
| [Bbmaj7] | [Bbm7] | [F] | [F] |
| [Gm7] | [C7] | [F6] | [C7] |

A3
| [C9] [F6] [F6/9] [F6] | [Am7b5] [C7] |
| [Gm7] [C9] [Gm7] [Bbdim] | [F6] |
| [Fmaj7] [Am7] [Abm7] [Gm7] | [Bb] [Bbmaj7] [Bbm] [Bbm7] |
| [D] [Daug7] [D7] [G7] | [Fdim] [C7] |

Ending
| [Bb] [Gm7] | [C9] [C7] | [F6] | [F6] |`,
  },
]
