import type { Face } from '@/ui'

export interface Pair {
  star: Face & { id: number; club: string; value: number }
  twin: Face & { id: number; club: string; value: number; age: number }
  /** Share of common profile given by GET /twins/players/{id} on the season being played, 21 years old at most. */
  score: number
}

/** Real results of the twin engine, shown to visitors who have no access to the API yet. */
export const PAIRS: Pair[] = [
  { star: { id: 495666, name: 'William Saliba', club: 'Arsenal FC', value: 80e6 }, twin: { id: 1006411, name: 'Jaydee Canvot', club: 'Crystal Palace', value: 4e6, age: 20 }, score: 86.6 },
  { star: { id: 687626, name: 'Moisés Caicedo', club: 'Chelsea FC', value: 90e6 }, twin: { id: 1178474, name: 'Amadou Koné', club: 'Stade de Reims', value: 4e6, age: 21 }, score: 89.8 },
  { star: { id: 434675, name: 'Cody Gakpo', club: 'Liverpool FC', value: 70e6 }, twin: { id: 1061282, name: 'Assane Diao', club: 'Como 1907', value: 30e6, age: 21 }, score: 85.9 },
  { star: { id: 357119, name: 'Ibrahima Konaté', club: 'Real Madrid', value: 60e6 }, twin: { id: 1018938, name: 'Jon Martín', club: 'Real Sociedad', value: 8e6, age: 20 }, score: 87.8 },
  { star: { id: 411975, name: 'Jules Koundé', club: 'FC Barcelona', value: 65e6 }, twin: { id: 951579, name: 'Saël Kumbedi', club: 'Olympique Lyonnais', value: 7e6, age: 21 }, score: 75.6 },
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
