import { getTalents, type Talent } from '@/features/talents/api'
import { twinsForPlayer } from '@/features/twins/api'
import type { TwinMatch, TwinResponse } from '@/features/twins/types'

/** Above this he is no longer a discovery. A player whose value nobody has written down yet still is one. */
export const DISCOVERY_VALUE = 40_000_000
export const HEIR_AGE = 21
/** From this age on, a player is looked at for the one who comes after him. */
export const STAR_AGE = 24

export interface Heirs {
  star: TwinResponse
  heirs: TwinMatch[]
  /** The age that had to be allowed to find somebody. */
  maxAge: number
  /** Teenagers of this season whose own closest model is the star. */
  kids: Talent[]
}

/** The young players who already play like him: 21 at most, 23 when nobody younger does. */
export async function heirsOf(id: number): Promise<Heirs> {
  const kids = getTalents(19).then((p) => p.talents.filter((t) => t.playsLike?.id === id)).catch(() => [])
  for (const maxAge of [HEIR_AGE, 23]) {
    const star = await twinsForPlayer(id, { maxAge, maxValue: DISCOVERY_VALUE, unknownValue: true, excludeOwnClub: true }, 6)
    if (star.twins.length > 0 || maxAge === 23) return { star, heirs: star.twins, maxAge, kids: await kids }
  }
  throw new Error('unreachable')
}
