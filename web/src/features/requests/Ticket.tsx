import { useRef, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { VERDICTS } from '@/features/observations/api'
import { inline, roleLabel } from '@/lib/format'
import { cx, Portrait, Tilt, useCalm } from '@/ui'
import { countdown, daysLeft, type ObservationRequest } from './api'

/**
 * A request is a match ticket: the player on it, the date on the stub. When it is answered, the stub is torn off.
 * `actions` gets the function that tears it, to be called once the server has said yes.
 */
export function Ticket({ request: r, actions }: { request: ObservationRequest; actions?: (tear: () => Promise<void>) => ReactNode }) {
  const open = r.status === 'OPEN'
  const stub = useRef<HTMLDivElement>(null)
  const calm = useCalm()
  const tear = async () => {
    if (calm || !stub.current) return
    await stub.current.animate([
      { transform: 'none' },
      { transform: 'rotate(5deg) translate(6px, 2px)', offset: 0.25 },
      { transform: 'rotate(24deg) translate(90px, 190px)', opacity: 0 },
    ], { duration: 720, easing: 'cubic-bezier(.5,.05,.7,.4)', fill: 'forwards' }).finished.catch(() => undefined)
  }
  const late = open && !!r.dueOn && daysLeft(r.dueOn) < 0
  const date = r.dueOn ? new Date(`${r.dueOn}T00:00`) : null

  return (
    <Tilt max={4} className="h-full">
      <article className="flex h-full drop-shadow-[0_10px_18px_rgb(0_0_0/.35)]">
        <div className="sh-ticket-body flex min-w-0 flex-1 flex-col sm:flex-row">
          <Link to={`/players/${r.playerId}`} tabIndex={-1} aria-hidden="true" className="relative h-36 shrink-0 overflow-hidden sm:h-auto sm:w-36">
            <Portrait id={r.playerId} name={r.playerName} grain />
          </Link>
          <div className="flex min-w-0 flex-1 flex-col gap-3 p-4 sm:p-5">
            <div>
              <p className="text-note text-muted">{r.received ? `${r.requester} vous ${open ? 'demande' : 'a demandé'} d’observer` : r.status === 'DONE' ? `${r.scout} a observé` : open ? `${r.scout} doit observer` : `Demandé à ${r.scout}`}</p>
              <h3 className="font-display text-2xl font-black leading-[0.95] tracking-[-0.035em]"><Link to={`/players/${r.playerId}`} className="hover:text-accent">{r.playerName}</Link></h3>
              <p className="mt-1 text-note text-muted">{[roleLabel(r.playerRole), r.club].filter(Boolean).join(', ')}</p>
            </div>
            {r.matchLabel && <p className="font-semibold">{r.matchLabel}</p>}
            {r.question && <p className="border-l-[3px] border-accent pl-3">{r.question}</p>}
            {r.status === 'DECLINED' && <p className="text-note text-down">{r.received ? 'Vous avez refusé' : `${r.scout} ne peut pas y aller`}{r.reason ? ` : ${inline(r.reason)}` : '.'}</p>}
            {r.status === 'DONE' && r.note && <p className="line-clamp-4 whitespace-pre-line text-muted">{r.note}</p>}
            {actions && <div className="mt-auto flex flex-wrap gap-2 pt-1">{actions(tear)}</div>}
          </div>
        </div>
        <div ref={stub} className={cx('sh-ticket-stub flex w-[5.5rem] shrink-0 origin-top-right flex-col items-center justify-center px-2 text-center sm:w-28',
          late ? 'bg-down text-bg' : open ? 'bg-accent text-bg' : 'bg-raised text-fg')}>
          {!open ? (
            <span className={cx('font-display text-lg font-black leading-[1.05] tracking-[-0.03em]', r.verdict === 'SIGN' ? 'text-up' : r.verdict === 'PASS' || r.status === 'DECLINED' ? 'text-down' : 'text-warn')}>
              {r.status === 'DECLINED' ? 'Refusé' : r.verdict ? VERDICTS[r.verdict] : 'Vu'}
            </span>
          ) : date ? (
            <>
              <span className="font-display text-[2.6rem] font-black leading-[0.85] tracking-[-0.06em] sm:text-5xl">{date.getDate()}</span>
              <span className="mt-1 font-bold">{date.toLocaleDateString('fr-FR', { month: 'short' })}</span>
              <span className="mt-2 text-note font-semibold">{countdown(r.dueOn!)}</span>
            </>
          ) : <span className="font-display text-lg font-black leading-[1.05]">Dès que possible</span>}
        </div>
      </article>
    </Tilt>
  )
}
