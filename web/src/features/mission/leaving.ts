import type { Player } from '@/features/players/api'
import { isGoalkeeper } from '@/features/players/stats'

/** The most valuable outfield players whose contract ends within 18 months. */
export function leavingSoon(players: Player[], count = 12): Player[] {
  const now = Date.now()
  const limit = now + 18 * 30.44 * 864e5
  return players
    .filter((p) => {
      const end = p.contractExpiration ? new Date(p.contractExpiration).getTime() : NaN
      return end > now && end < limit && !isGoalkeeper(p) && p.goalsP90 != null
    })
    .sort((a, b) => (b.marketValue ?? 0) - (a.marketValue ?? 0))
    .slice(0, count)
}
