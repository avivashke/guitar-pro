// Built-in jazz repertoire: chord changes only (no lyrics), because the changes are
// what you practise and the lyrics of these standards are still in copyright.
// Charts are standard lead-sheet changes, sometimes reduced to the common
// gig version, so compare against your reference recording when it matters.

export type JazzCategory = 'bossa' | 'songbook' | 'bebop'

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
}

export const JAZZ_CATEGORIES: { id: JazzCategory | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'bossa', label: 'Bossa nova & samba' },
  { id: 'songbook', label: 'American songbook' },
  { id: 'bebop', label: 'Bebop & blues' },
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
]
