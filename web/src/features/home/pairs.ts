import type { Face } from '@/ui'

export interface Pair {
  star: Face & { id: number; club: string; value: number }
  twin: Face & { id: number; club: string; value: number }
  /** Share of common profile given by GET /twins/players/{id} on the 2024–25 season. */
  score: number
}

/** Real results of the twin engine, shown to visitors who have no access to the API yet. */
export const PAIRS: Pair[] = [
  { star: { id: 398073, name: 'Achraf Hakimi', club: 'Paris Saint-Germain', value: 80e6 }, twin: { id: 711969, name: 'Lorenz Assignon', club: 'Stade Rennais', value: 9e6 }, score: 87.5 },
  { star: { id: 342229, name: 'Kylian Mbappé', club: 'Real Madrid', value: 180e6 }, twin: { id: 496857, name: 'Edon Zhegrova', club: 'LOSC Lille', value: 25e6 }, score: 90.7 },
  { star: { id: 148455, name: 'Mohamed Salah', club: 'Liverpool FC', value: 50e6 }, twin: { id: 729814, name: 'Georges Mikautadze', club: 'Olympique Lyon', value: 22e6 }, score: 93.9 },
  { star: { id: 937958, name: 'Lamine Yamal', club: 'FC Barcelona', value: 200e6 }, twin: { id: 668951, name: 'Matías Soulé', club: 'AS Roma', value: 30e6 }, score: 93.2 },
  { star: { id: 314678, name: 'Brahim Díaz', club: 'Real Madrid', value: 40e6 }, twin: { id: 353404, name: 'Gaëtan Perrin', club: 'AJ Auxerre', value: 8e6 }, score: 91.2 },
]

/** The first pair's search, told step by step on the public page: right side of defence, 30 M€ at most. */
export const STORY = {
  leaving: { id: 398073, name: 'Achraf Hakimi', x: 4.17, y: 7.505 },
  found: [
    { id: 711969, name: 'Lorenz Assignon', value: 9e6, score: 87.5, x: 4.591, y: 5.544, dy: 26 },
    { id: 119211, name: 'Mitchell Weiser', value: 5e6, score: 84.6, x: 4.939, y: 6.731 },
    { id: 485585, name: 'Ian Maatsen', value: 28e6, score: 84.5, x: 2.757, y: 6.709 },
    { id: 203746, name: 'Ruben Aguilar', value: 3.5e6, score: 83.7, x: 2.822, y: 7.029 },
    { id: 223967, name: 'Konrad Laimer', value: 25e6, score: 83.2, x: 4.888, y: 5.497, dy: -26 },
  ],
}
