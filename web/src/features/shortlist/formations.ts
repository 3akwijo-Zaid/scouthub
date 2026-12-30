import type { WatchItem } from './api'

/** A place of the eleven. Coordinates are those of src/ui/Pitch.tsx: x = depth, y = left to right. */
export type Place = { role: string; accepts: string[]; x: number; y: number }

type Kind = keyof typeof KINDS

/** The role a place asks for first, then the roles that can hold it. */
const KINDS = {
  GB: ['Goalkeeper'],
  DG: ['Left-Back'],
  DC: ['Centre-Back', 'Defender'],
  DD: ['Right-Back'],
  // wing-backs: a full-back or a wide midfielder
  PG: ['Left-Back', 'Left Midfield'],
  PD: ['Right-Back', 'Right Midfield'],
  MDF: ['Defensive Midfield', 'Central Midfield'],
  MC: ['Central Midfield', 'Midfield', 'Defensive Midfield'],
  MO: ['Attacking Midfield', 'Second Striker'],
  MG: ['Left Midfield', 'Left Winger'],
  MD: ['Right Midfield', 'Right Winger'],
  AG: ['Left Winger', 'Left Midfield'],
  AD: ['Right Winger', 'Right Midfield'],
  BU: ['Centre-Forward', 'Second Striker', 'Attack'],
}

const at = (kind: Kind, x: number, y: number): Place => ({ role: KINDS[kind][0], accepts: KINDS[kind], x, y })

const keeper = at('GB', 8, 50)
const four = [at('DG', 28, 13), at('DC', 26, 37), at('DC', 26, 63), at('DD', 28, 87)]
const three = [at('DC', 28, 24), at('DC', 26, 50), at('DC', 28, 76)]
const five = [at('PG', 37, 11), at('DC', 28, 29), at('DC', 26, 50), at('DC', 28, 71), at('PD', 37, 89)]
const pistons = (x: number) => [at('PG', x, 11), at('PD', x, 89)]
const pair = [at('BU', 85, 35), at('BU', 85, 65)]
const trident = [at('AG', 80, 14), at('BU', 89, 50), at('AD', 80, 86)]

export const FORMATIONS: Record<string, Place[]> = {
  '4-3-3': [keeper, ...four, at('MDF', 45, 50), at('MC', 57, 27), at('MC', 57, 73), ...trident],
  '4-2-3-1': [keeper, ...four, at('MDF', 44, 35), at('MDF', 44, 65), at('AG', 67, 14), at('MO', 65, 50), at('AD', 67, 86), at('BU', 88, 50)],
  '4-4-2': [keeper, ...four, at('MG', 55, 13), at('MC', 49, 37), at('MC', 49, 63), at('MD', 55, 87), ...pair],
  '4-1-4-1': [keeper, ...four, at('MDF', 44.5, 50), at('MG', 65, 13), at('MC', 62.5, 37), at('MC', 62.5, 63), at('MD', 65, 87), at('BU', 88, 50)],
  '4-3-1-2': [keeper, ...four, at('MC', 50, 24), at('MDF', 45, 50), at('MC', 50, 76), at('MO', 65, 50), ...pair],
  '4-3-2-1': [keeper, ...four, at('MC', 49, 24), at('MDF', 45, 50), at('MC', 49, 76), at('MO', 69, 32), at('MO', 69, 68), at('BU', 89, 50)],
  '4-4-1-1': [keeper, ...four, at('MG', 55, 13), at('MC', 48.5, 37), at('MC', 48.5, 63), at('MD', 55, 87), at('MO', 71, 50), at('BU', 89, 50)],
  '4-5-1': [keeper, ...four, at('MG', 62, 10), at('MC', 55, 30), at('MDF', 46, 50), at('MC', 55, 70), at('MD', 62, 90), at('BU', 86, 50)],
  '4-2-4': [keeper, ...four, at('MC', 51, 35), at('MC', 51, 65), at('AG', 77, 13), at('BU', 86, 37), at('BU', 86, 63), at('AD', 77, 87)],
  '3-5-2': [keeper, ...three, ...pistons(55), at('MC', 54, 30), at('MDF', 45, 50), at('MC', 54, 70), ...pair],
  '3-4-3': [keeper, ...three, ...pistons(57), at('MC', 51, 37), at('MC', 51, 63), ...trident],
  '3-4-2-1': [keeper, ...three, ...pistons(57), at('MC', 51, 37), at('MC', 51, 63), at('MO', 72, 30), at('MO', 72, 70), at('BU', 89, 50)],
  '3-4-1-2': [keeper, ...three, ...pistons(56), at('MC', 51, 37), at('MC', 51, 63), at('MO', 67, 50), ...pair],
  '5-3-2': [keeper, ...five, at('MC', 58, 24), at('MDF', 49, 50), at('MC', 58, 76), ...pair],
  '5-4-1': [keeper, ...five, at('MG', 60, 14), at('MC', 52, 37), at('MC', 52, 63), at('MD', 60, 86), at('BU', 86, 50)],
  '5-2-3': [keeper, ...five, at('MC', 55, 36), at('MC', 55, 64), ...trident],
}

export const DEFAULT_FORMATION = '4-3-3'

/** The formations by size of the back line, in the order coaches name them. */
export const BACK_LINES = [
  { label: 'Défense à 4', keys: Object.keys(FORMATIONS).filter((k) => k.startsWith('4')) },
  { label: 'Défense à 3', keys: Object.keys(FORMATIONS).filter((k) => k.startsWith('3')) },
  { label: 'Défense à 5', keys: Object.keys(FORMATIONS).filter((k) => k.startsWith('5')) },
]

export type Candidate<T = WatchItem> = { item: T; role: string }

/**
 * Puts the followed players on the places of a formation. Everyone first goes to his own role;
 * then a player is moved to another place he can hold when that lets one more player in.
 */
export function lineUp<T>(places: Place[], candidates: Candidate<T>[]): (T | undefined)[] {
  const holder: number[] = places.map(() => -1)
  const used = new Set<number>()
  places.forEach((place, p) => {
    const c = candidates.findIndex((x, i) => !used.has(i) && x.role === place.role)
    if (c >= 0) { holder[p] = c; used.add(c) }
  })
  const seat = (p: number, seen: Set<number>): boolean => {
    for (let c = 0; c < candidates.length; c++) {
      if (seen.has(c) || !places[p].accepts.includes(candidates[c].role)) continue
      seen.add(c)
      const current = holder.indexOf(c)
      if (current < 0 || seat(current, seen)) { holder[p] = c; return true }
    }
    return false
  }
  places.forEach((_, p) => { if (holder[p] < 0) seat(p, new Set()) })
  return holder.map((c) => (c < 0 ? undefined : candidates[c].item))
}

/** The formation the shortlist fills best. `current` wins a tie, so the hint never nags. */
export function bestFormation<T>(candidates: Candidate<T>[], current: string): { key: string; covered: number } {
  const covered = (key: string) => lineUp(FORMATIONS[key], candidates).filter(Boolean).length
  let best = { key: current, covered: covered(current) }
  for (const key of Object.keys(FORMATIONS)) {
    const n = covered(key)
    if (n > best.covered) best = { key, covered: n }
  }
  return best
}
