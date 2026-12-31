import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ShortlistButton } from '@/features/shortlist/ShortlistButton'
import { toApiError } from '@/lib/api'
import { inline, leagueLabel, money, num, plural, roleLabel } from '@/lib/format'
import { ButtonLink, Crest, cx, EmptyState, ErrorState, FaceReveal, LoadingRows, PageHeader, PlayerPhoto, Portrait, Segmented, Select, useFlip } from '@/ui'
import { AgeDial, AGES } from './AgeDial'
import { getTalents, type Talent, type TalentPage } from './api'

const LINES = [
  { value: '', label: 'Tous' },
  { value: 'Attack', label: 'Attaquants' },
  { value: 'Midfield', label: 'Milieux' },
  { value: 'Defender', label: 'Défenseurs' },
  { value: 'Goalkeeper', label: 'Gardiens' },
]
const LEAGUES = ['GB1', 'ES1', 'IT1', 'L1', 'FR1']

/** What he does better than most players of his line, in words. */
function reason(t: Talent): string {
  const best = t.strengths.map((key) => t.figures.find((f) => f.key === key)).filter((f) => f !== undefined)
  const line = { Attack: 'attaquants', Midfield: 'milieux', Defender: 'défenseurs' }[t.position] ?? 'joueurs'
  if (best.length > 0) return `Devant ${num(best[0].percentile)} % des ${line} des cinq championnats pour les ${inline(best[0].label)}.`
  if (t.playingShare >= 50) return `Son entraîneur lui a donné ${num(t.playingShare)} % des minutes du club.`
  return `${plural(t.starts, 'titularisation')} cette saison.`
}

/** "One to watch": young players already playing this season. The age and filters live in the URL. */
export function TalentsPage() {
  const [params, setParams] = useSearchParams()
  const age = AGES.includes(Number(params.get('age'))) ? Number(params.get('age')) : 18
  const position = LINES.some((l) => l.value === params.get('poste')) ? params.get('poste')! : ''
  const league = LEAGUES.includes(params.get('ligue') ?? '') ? params.get('ligue')! : ''
  const [page, setPage] = useState<TalentPage | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let live = true
    setError('')
    getTalents(age, { position, league, exact: true }).then((p) => live && setPage(p)).catch((e) => live && setError(toApiError(e).message))
    return () => { live = false }
  }, [age, position, league, attempt])

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  const talents = useMemo(() => page?.talents ?? [], [page])
  const [first, ...others] = talents
  const list = useFlip<HTMLUListElement>(others.map((t) => t.id).join())

  return (
    <>
      <PageHeader title="One to watch" lead={`Ils ont ${age} ans et jouent déjà dans les cinq grands championnats${page?.season ? `, saison ${page.season.replace('-', '–')}` : ''}.`} />
      <div className="mb-8 grid grid-cols-[minmax(0,1fr)] gap-5">
        <AgeDial value={age} onChange={(a) => set('age', a === 18 ? '' : String(a))} />
        <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
          <Segmented label="Ligne" showLabel options={LINES} value={position} onChange={(v) => set('poste', v)} />
          <Select label="Championnat" value={league} onChange={(v) => set('ligue', v)}>
            <option value="">Tous les championnats</option>
            {LEAGUES.map((l) => <option key={l} value={l}>{leagueLabel(l)}</option>)}
          </Select>
        </div>
      </div>

      {error ? <ErrorState onRetry={() => setAttempt((a) => a + 1)}>{error}</ErrorState>
        : !page ? <LoadingRows rows={6} className="h-24" label="Chargement des jeunes joueurs" />
          : page.season === null ? (
            <EmptyState title="La saison en cours n’est pas encore chargée">
              L’administrateur peut l’ajouter avec la commande update_season décrite dans le README.
            </EmptyState>
          ) : !first ? (
            <EmptyState title="Personne avec ces critères">Choisissez un autre âge ou tous les championnats.</EmptyState>
          ) : (
            <>
              <First key={first.id} talent={first} />
              <ul ref={list} className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 xl:grid-cols-4">
                {others.map((t, i) => <li key={t.id} data-flip={t.id}><Card talent={t} rank={i + 2} /></li>)}
              </ul>
              <p className="mt-8 max-w-[75ch] text-note text-muted">
                Note sur 100. Production, 50 points : ses chiffres par 90 minutes, classés parmi tous les joueurs de sa ligne, et ramenés vers la moyenne quand il a peu joué.
                Temps de jeu, 35 points : sa part des minutes de son club. Précocité, 15 points. {age < 18 ? 'Au moins une minute jouée' : 'Au moins 180 minutes jouées'}. L’âge est calculé chaque jour. Source : FBref ; les gardiens n’ont pas de production.
              </p>
            </>
          )}
    </>
  )
}

/** The best one, over the established player he resembles: the mouse uncovers him. */
function First({ talent: t }: { talent: Talent }) {
  return (
    <article className="relative overflow-hidden rounded-[1.75rem] bg-mist">
      <FaceReveal photo front={t} back={t.playsLike} className="min-h-[37rem] sm:min-h-[31rem]" radius={0.17}>
        <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-bg via-bg/25 to-transparent" />
      </FaceReveal>
      <span aria-hidden="true" className="pointer-events-none absolute right-5 top-3 font-display text-[clamp(6rem,17vw,15rem)] font-black leading-none tracking-[-0.07em] text-accent mix-blend-screen">{t.age}</span>
      <div className="pointer-events-none absolute inset-x-5 bottom-5 sm:inset-x-8 sm:bottom-8">
        <h2 className="text-[clamp(2.5rem,7vw,6.5rem)] font-black leading-[0.86] tracking-[-0.05em]">
          <Link to={`/players/${t.id}`} className="pointer-events-auto hover:text-accent">{t.name}</Link>
        </h2>
        <p className="mt-3 text-lg">{roleLabel(t.subPosition ?? t.position)}, {t.age} ans, <Crest clubId={t.clubId} className="h-7 w-7" /> {t.club}</p>
        <div className="mt-5 grid items-end gap-5 lg:grid-cols-[minmax(0,1fr)_auto]">
          <div>
            <p className="max-w-[60ch] text-fg/90">{reason(t)}{t.playsLike && <> Cette saison, son aîné le plus proche est <strong className="text-accent">{t.playsLike.name}</strong>.</>}</p>
            <Bars talent={t} className="mt-4 max-w-md" />
          </div>
          <div className="pointer-events-auto flex flex-wrap gap-2"><ShortlistButton player={t} /><ButtonLink variant="secondary" to={`/players/${t.id}`}>Ouvrir sa fiche</ButtonLink></div>
        </div>
      </div>
    </article>
  )
}

function Card({ talent: t, rank }: { talent: Talent; rank: number }) {
  return (
    <article className="group relative isolate flex h-full flex-col overflow-hidden rounded-2xl bg-mist outline outline-0 outline-accent transition-[outline-width] duration-150 focus-within:outline-[3px] hover:outline-[3px]">
      <div className="relative aspect-square overflow-hidden">
        <Portrait id={t.id} name={t.name} className="transition-transform duration-700 ease-out group-hover:scale-110" />
        <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-mist to-transparent to-45%" />
        <span className="absolute left-3 top-3 grid h-10 min-w-10 place-items-center rounded-full bg-bg/85 px-2 font-bold tabular-nums"><span className="sr-only">Rang </span>{rank}</span>
        <span className="absolute right-2 top-2 z-20 rounded-full bg-bg/85"><ShortlistButton compact player={t} /></span>
        <span aria-hidden="true" className="sh-stretch absolute bottom-0 right-3 font-display text-6xl font-black tracking-[-0.06em] text-accent">{t.age}</span>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-3 pt-2 sm:p-4 sm:pt-2">
        <div>
          <h3 className="text-[clamp(1.1rem,1.8vw,1.5rem)] font-black leading-[0.98] tracking-[-0.03em]">
            <Link to={`/players/${t.id}`} className="after:absolute after:inset-0 after:z-10 focus-visible:outline-none">{t.name}</Link>
          </h3>
          <p className="mt-1.5 text-note leading-snug text-muted"><Crest clubId={t.clubId} className="h-5 w-5" /> {[t.club, roleLabel(t.subPosition ?? t.position), `${t.age} ans`].filter(Boolean).join(', ')}</p>
        </div>
        <p className="text-note tabular-nums">{plural(t.goals, 'but')}, {plural(t.assists, 'passe')} en {num(t.minutes)} min{t.marketValue ? `, ${money(t.marketValue)}` : ''}</p>
        <Bars talent={t} />
        {t.playsLike && (
          <p className="mt-auto flex items-center gap-2 text-note leading-snug text-muted">
            <PlayerPhoto id={t.playsLike.id} name={t.playsLike.name} size="sm" /><span>Des chiffres à la <span className="font-semibold text-fg">{t.playsLike.name}</span></span>
          </p>
        )}
      </div>
    </article>
  )
}

function Bars({ talent: t, className }: { talent: Talent; className?: string }) {
  const rows = [t.production != null && { label: 'Production', value: t.production }, { label: 'Temps de jeu', value: t.playingShare }].filter((r) => r !== false)
  return (
    <dl className={cx('grid grid-cols-[auto_minmax(0,1fr)_2rem] items-center gap-x-3 gap-y-1.5 text-note', className)}>
      {rows.map((r) => (
        <div key={r.label} className="contents">
          <dt className="text-muted">{r.label}</dt>
          <dd className="col-span-2 grid grid-cols-subgrid items-center">
            <span aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-raised"><span className="block h-full rounded-full bg-accent" style={{ width: `${r.value}%` }} /></span>
            <span className="text-right font-bold tabular-nums">{num(r.value)}</span>
          </dd>
        </div>
      ))}
    </dl>
  )
}
