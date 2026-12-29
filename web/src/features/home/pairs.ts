import type { Face } from '@/ui'

export interface Pair {
  star: Face & { id: number; club: string; value: number }
  twin: Face & { id: number; club: string; value: number }
  /** Share of common profile given by GET /twins/players/{id} on the 2024–25 season. */
  score: number
}

/** Real results of the twin engine, shown to visitors who have no access to the API yet. */
export const PAIRS: Pair[] = [
  { star: { id: 418560, name: 'Erling Haaland', club: 'Manchester City', value: 180e6 }, twin: { id: 270541, name: 'Serhou Guirassy', club: 'Borussia Dortmund', value: 45e6 }, score: 95.1 },
  { star: { id: 342229, name: 'Kylian Mbappé', club: 'Real Madrid', value: 180e6 }, twin: { id: 288230, name: 'Ousmane Dembélé', club: 'Paris Saint-Germain', value: 90e6 }, score: 73.4 },
  { star: { id: 411295, name: 'Raphinha', club: 'FC Barcelona', value: 90e6 }, twin: { id: 192565, name: 'Leroy Sané', club: 'Bayern Munich', value: 32e6 }, score: 90.5 },
  { star: { id: 398073, name: 'Achraf Hakimi', club: 'Paris Saint-Germain', value: 80e6 }, twin: { id: 711969, name: 'Lorenz Assignon', club: 'Stade Rennais', value: 9e6 }, score: 68.8 },
  { star: { id: 314353, name: 'Trent Alexander-Arnold', club: 'Liverpool FC', value: 75e6 }, twin: { id: 95810, name: 'Kieran Trippier', club: 'Newcastle United', value: 4e6 }, score: 85.1 },
]

/** One search told step by step on the public page: the right-back leaves, 30 M€ at most. */
export const STORY = {
  leaving: { id: 398073, name: 'Achraf Hakimi', x: 4.17, y: 7.505 },
  found: [
    { id: 711969, name: 'Lorenz Assignon', value: 9e6, x: 4.591, y: 5.544 },
    { id: 331505, name: 'Óscar Mingueza', value: 20e6, x: 4.493, y: 7.419, dy: -64 },
    { id: 203746, name: 'Ruben Aguilar', value: 3.5e6, x: 2.822, y: 7.029, dy: -34 },
    { id: 477758, name: 'Aaron Wan-Bissaka', value: 24e6, x: 2.273, y: 7.061, dy: 22 },
    { id: 175639, name: 'Jonathan Clauss', value: 5e6, x: 2.994, y: 7.311, dy: 52 },
  ],
}
