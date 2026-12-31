import type { Face } from '@/ui'

export interface Pair {
  star: Face & { id: number; club: string; value: number }
  twin: Face & { id: number; club: string; /** Unknown for most of those who came up this season. */ value: number | null; age: number }
  /** Share of common profile given by GET /twins/players/{id} on the season being played, 21 years old at most. */
  score: number
}

/** Real results of the twin engine, shown to visitors who have no access to the API yet. */
export const PAIRS: Pair[] = [
  { star: { id: 418560, name: 'Erling Haaland', club: 'Manchester City', value: 180e6 }, twin: { id: 9318101068, name: 'Francesco Esposito', club: 'Inter Milan', value: null, age: 21 }, score: 87 },
  { star: { id: 433177, name: 'Bukayo Saka', club: 'Arsenal FC', value: 150e6 }, twin: { id: 13178677070, name: 'Charalampos Kostoulas', club: 'Brighton & Hove Albion', value: null, age: 19 }, score: 86.9 },
  { star: { id: 369081, name: 'Federico Valverde', club: 'Real Madrid', value: 130e6 }, twin: { id: 9608481804, name: 'Lewis Miley', club: 'Newcastle United', value: null, age: 20 }, score: 87.1 },
  { star: { id: 670681, name: 'João Neves', club: 'Paris Saint-Germain', value: 80e6 }, twin: { id: 13226107654, name: 'Jobe Bellingham', club: 'Borussia Dortmund', value: null, age: 21 }, score: 84.6 },
  { star: { id: 139208, name: 'Virgil van Dijk', club: 'Liverpool FC', value: 23e6 }, twin: { id: 12977014241, name: 'Luka Vušković', club: 'Brighton & Hove Albion', value: null, age: 19 }, score: 87.9 },
]

/** One search told step by step on the public page: the right-back leaves, 30 M€ at most. */
export const STORY = {
  leaving: { id: 398073, name: 'Achraf Hakimi', x: 3.339, y: 8.229 },
  found: [
    { id: 627228, name: 'Yan Couto', value: 20e6, x: 1.474, y: 7.669, dy: -14 },
    { id: 175639, name: 'Jonathan Clauss', value: 5e6, x: 2.242, y: 7.721, dy: -40 },
    { id: 741257, name: 'Álex Jiménez', value: 15e6, x: 1.469, y: 8.411, dy: 16 },
    { id: 789082, name: 'Vanderson', value: 20e6, x: 0.303, y: 7.583 },
  ],
}
