import { money } from '@/lib/format'
import type { Player } from '../api'

const SIGNAL: Record<string, { label: string; className: string }> = {
  UNDERVALUED: { label: 'sous-évalué', className: 'text-up' },
  OVERVALUED: { label: 'surévalué', className: 'text-down' },
}

/** Estimated fair value; the signal is written out only when it departs from the market value. */
export function FairValue({ player }: { player: Pick<Player, 'fairValue' | 'signal'> }) {
  if (typeof player.fairValue !== 'number') return <span className="text-muted">–</span>
  const signal = player.signal ? SIGNAL[player.signal] : undefined
  return (
    <>
      <span className="block">{money(player.fairValue)}</span>
      {signal && <span className={`block text-note font-medium leading-tight ${signal.className}`}>{signal.label}</span>}
    </>
  )
}
