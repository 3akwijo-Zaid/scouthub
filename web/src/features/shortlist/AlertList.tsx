import { Link } from 'react-router-dom'
import { NewsIcon } from '@/features/matches/NewsIcon'
import { dayName, sentence as matchSentence } from '@/features/matches/words'
import { ago, clubLabel, money, num } from '@/lib/format'
import { Crest, cx, Delta, PlayerPhoto } from '@/ui'
import type { AlertItem } from './api'
import { useShortlist } from './store'

/** What moved, in words: "Valeur passée de 20 M€ à 25 M€". */
function sentence(a: AlertItem): string {
  if (a.match) return matchSentence(a)
  const value = a.kind.startsWith('VALUE')
  const show = (v?: number) => (value ? money(v) : num(v, 2))
  return value
    ? `Valeur passée de ${show(a.oldValue)} à ${show(a.newValue)}`
    : `Buts et passes par 90 min passés de ${show(a.oldValue)} à ${show(a.newValue)}`
}

export function AlertList({ alerts, onOpen }: { alerts: AlertItem[]; onOpen?: () => void }) {
  const markRead = useShortlist((s) => s.markRead)
  const play = useShortlist((s) => s.play)
  return (
    <ul className="divide-y divide-line/20">
      {alerts.map((a) => (
        <li key={a.id}>
          <Link to={a.playerId ? `/players/${a.playerId}` : '/matchs'} onClick={(e) => {
            onOpen?.()
            if (a.match?.minute == null) { void markRead(a.id); return }
            e.preventDefault() // a goal or a card: seen again first, his page is one button away
            play([a])
          }}
            className="grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-x-3 rounded px-1 py-3 hover:bg-mist">
            <span className="relative row-span-2">
              {a.playerId ? <PlayerPhoto id={a.playerId} name={a.playerName ?? ''} /> : <Crest clubId={a.match?.atHome ? a.match.homeClubId : a.match?.awayClubId} className="h-10 w-10 !rounded-full !p-1.5" />}
              {!a.read && <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-bg bg-accent"><span className="sr-only">Non lue</span></span>}
            </span>
            <span className={cx('truncate', a.read ? 'font-medium' : 'font-bold')}>{a.playerName ?? clubLabel(a.club)}</span>
            {a.match ? <span className="row-span-2 justify-self-end"><NewsIcon kind={a.kind} /></span> : <Delta pct={a.changePct} className="text-right" />}
            <span className="text-note leading-snug text-muted">{sentence(a)}{a.match?.minute != null && `, ${dayName(new Date(`${a.match.day}T12:00`))}`}</span>
            {!a.match && <span className="text-right text-note text-muted">{ago(a.createdAt)}</span>}
          </Link>
        </li>
      ))}
    </ul>
  )
}
