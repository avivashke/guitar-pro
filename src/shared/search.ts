// Ranking for online chord searches. The results page embeds one JSON object per
// tab; objects run long, so each result is read from its own `song_name` up to the
// next one rather than by a single pattern across the page.

export type SearchResult = {
  title: string
  url: string
  snippet: string
  type: string
  rating: number
  votes: number
}

const TAB_URL = /&quot;tab_url&quot;:&quot;(https:\/\/tabs\.ultimate-guitar\.com\/tab\/[^&]+)&quot;/

export function parseUgResults(html: string): SearchResult[] {
  const starts = [...html.matchAll(/&quot;song_name&quot;:&quot;([^&]+)&quot;/g)]
  const ranked: SearchResult[] = []
  const seen = new Set<string>()
  starts.forEach((start, index) => {
    const from = start.index ?? 0
    const next = starts[index + 1]?.index ?? from + 9000
    const chunk = html.slice(from, Math.min(next, from + 9000))
    const song = start[1].trim()
    const artist = chunk.match(/&quot;artist_name&quot;:&quot;([^&]+)&quot;/)?.[1]?.trim() ?? ''
    const type = chunk.match(/&quot;type&quot;:&quot;([^&]+)&quot;/)?.[1]?.trim() ?? ''
    const votes = Number(chunk.match(/&quot;votes&quot;:(\d+)/)?.[1] ?? 0)
    const rating = Number(chunk.match(/&quot;rating&quot;:([\d.]+)/)?.[1] ?? 0)
    const url = chunk.match(TAB_URL)?.[1]
    // Guitar chord sheets only: skip official "pro" rows (they point elsewhere),
    // ukulele versions and other instruments that also call themselves chords.
    if (!url || !/chord/i.test(type) || seen.has(url)) return
    if (/ukulele|bass|drum|power|video/i.test(type)) return
    seen.add(url)
    ranked.push({
      title: [song, artist].filter(Boolean).join(' - '),
      url,
      snippet: [type, rating ? `★${rating.toFixed(1)}` : '', votes ? `${votes} votes` : '']
        .filter(Boolean)
        .join(' · '),
      type,
      rating,
      votes,
    })
  })
  // Keep the three strongest versions of each song: the app compares them and opens
  // the fullest, so one entry per title would leave it nothing to compare.
  const perSong = new Map<string, (SearchResult & { score: number })[]>()
  for (const item of ranked) {
    const key = item.title.toLowerCase()
    const score = item.rating * 12 + Math.log10(item.votes + 1) * 8
    const list = perSong.get(key) ?? []
    list.push({ ...item, score })
    perSong.set(key, list)
  }
  return [...perSong.values()]
    .flatMap((list) => list.sort((a, b) => b.score - a.score).slice(0, 3))
    .sort((a, b) => b.score - a.score)
    .slice(0, 20)
    .map(({ score: _score, ...rest }) => rest)
}
