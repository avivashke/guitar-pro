// Built-in Israeli songbook. The catalogue carries titles and performers only:
// the chord sheet and lyrics are fetched from the web when a song is opened, so
// the app never ships unverified changes or in-copyright lyrics. Chords people
// publish for these songs are often transposed, so always compare with the record.

export type IsraeliCategory = 'caspi' | 'ravitz' | 'jazz'

export type IsraeliSong = {
  slug: string
  title: string
  artist: string
  style: string
  category: IsraeliCategory
}

export const ISRAELI_CATEGORIES: { id: IsraeliCategory | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'caspi', label: 'מתי כספי' },
  { id: 'ravitz', label: 'יהודית רביץ' },
  { id: 'jazz', label: "ג'אז ישראלי" },
]

export const ISRAELI_SONGS: IsraeliSong[] = [
  // ---------- מתי כספי ----------
  { slug: 'brit-olam', title: 'ברית עולם', artist: 'מתי כספי', style: 'בלדה', category: 'caspi' },
  { slug: 'yalduti-hashniya', title: 'ילדותי השנייה', artist: 'מתי כספי', style: 'פופ', category: 'caspi' },
  { slug: 'nahlieli', title: 'נחליאלי', artist: 'מתי כספי', style: 'בלדה', category: 'caspi' },
  { slug: 'ein-makom-aher', title: 'אין מקום אחר', artist: 'מתי כספי', style: 'פופ', category: 'caspi' },
  { slug: 'shir-lelo-shem', title: 'שיר ללא שם', artist: 'מתי כספי', style: 'בלדה', category: 'caspi' },
  { slug: 'pgisha-lein-ketz', title: 'פגישה לאין קץ', artist: 'מתי כספי', style: 'בלדה', category: 'caspi' },
  { slug: 'im-taazveni', title: 'אם תעזבני', artist: 'מתי כספי', style: 'בלדה', category: 'caspi' },
  { slug: 'shiro-shel-haabir', title: 'שירו של האביר', artist: 'מתי כספי', style: 'פופ', category: 'caspi' },
  { slug: 'michtav', title: 'מכתב', artist: 'מתי כספי', style: 'בלדה', category: 'caspi' },
  { slug: 'do-re-mi', title: 'דו רה מי', artist: 'מתי כספי', style: 'פופ', category: 'caspi' },

  // ---------- יהודית רביץ ----------
  { slug: 'milion', title: 'מיליון', artist: 'יהודית רביץ', style: 'פופ', category: 'ravitz' },
  { slug: 'yalda-yafa-sheli', title: 'ילדה יפה שלי', artist: 'יהודית רביץ', style: 'בלדה', category: 'ravitz' },
  { slug: 'kmo-tzipor', title: 'כמו ציפור', artist: 'יהודית רביץ', style: 'בלדה', category: 'ravitz' },
  { slug: 'pitom-biladav', title: 'פתאום בלעדיו', artist: 'יהודית רביץ', style: 'בלדה', category: 'ravitz' },
  { slug: 'shir-aroch', title: 'שיר ארוך', artist: 'יהודית רביץ', style: 'פופ', category: 'ravitz' },
  { slug: 'bein-haetzbaot', title: 'בין האצבעות', artist: 'יהודית רביץ', style: 'בלדה', category: 'ravitz' },

  // ---------- ג'אז ישראלי / סטנדרטים ישראליים ----------
  { slug: 'yerushalayim-shel-zahav', title: 'ירושלים של זהב', artist: 'נעמי שמר', style: "ג'אז / בלדה", category: 'jazz' },
  { slug: 'al-kol-ele', title: 'על כל אלה', artist: 'נעמי שמר', style: "ג'אז / בלדה", category: 'jazz' },
  { slug: 'shir-ahava-yashan', title: 'שיר אהבה ישן', artist: 'נורית הירש', style: "ג'אז / בלדה", category: 'jazz' },
  { slug: 'blues-knaani', title: 'בלוז כנעני', artist: 'יוסף מילוא', style: 'בלוז', category: 'jazz' },
  { slug: 'hagesher', title: 'הגשר', artist: 'מתי כספי', style: "ג'אז / בלדה", category: 'jazz' },
  { slug: 'shir-eresh', title: 'שיר ערש', artist: 'סשה ארגוב', style: "ג'אז / בלדה", category: 'jazz' },
]
