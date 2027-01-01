import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { PlayerSearch } from '@/features/players/PlayerSearch'
import { ageOf, isGoalkeeper } from '@/features/players/stats'
import { useStatsSeason } from '@/features/players/seasons'
import { usePlayers } from '@/features/players/store'
import { ShortlistButton } from '@/features/shortlist/ShortlistButton'
import type { MetricGap, TwinMatch } from '@/features/twins/types'
import { toApiError } from '@/lib/api'
import { inline, money, num, plural, roleLabel } from '@/lib/format'
import { remember } from '@/lib/recent'
import { Button, ButtonLink, CountUp, cx, CutOut, EmptyState, Icon, initials, LoadingRows, Marquee, showToast, WipeLines } from '@/ui'
import { photoUrl } from '@/ui/Picture'
import { DISCOVERY_VALUE, heirsOf, STAR_AGE, type Heirs } from './heirs'

/** The torn edge between the star's side and the heir's: one zigzag shared by both halves,
 *  so the tear is seamless and slices the names printed on each poster. */
const SEAM = Array.from({ length: 15 }, (_, k) => `${k % 2 === 0 ? 48 : 56},${((k * 100) / 14).toFixed(2)}%`)
const SEAM_POINTS = SEAM.join(' ')
const LEFT_CLIP = `polygon(0% 0%, ${SEAM_POINTS}, 0% 100%)`
const RIGHT_CLIP = `polygon(100% 0%, 100% 100%, ${[...SEAM].reverse().join(' ')})`

/** "La relève": a star everybody knows, and the kid who already plays like him. */
export function HeirsPage() {
  const [params, setParams] = useSearchParams()
  const id = Number(params.get('player')) || null
  const pick = (next: number) => { setParams({ player: String(next) }); window.scrollTo({ top: 0 }) }
  return id ? <Succession key={id} id={id} onPick={pick} /> : <Choose onPick={pick} />
}

/** Which star? The best known ones walk past. */
function Choose({ onPick }: { onPick: (id: number) => void }) {
  const { players, load } = usePlayers()
  useEffect(() => load(), [load])
  const rows = useMemo(() => {
    const stars = players.filter((p) => !isGoalkeeper(p) && p.goalsP90 != null && (ageOf(p) ?? 0) >= STAR_AGE).sort((a, b) => (b.marketValue ?? 0) - (a.marketValue ?? 0)).slice(0, 36)
    return [stars.filter((_, i) => i % 2 === 0), stars.filter((_, i) => i % 2 === 1)]
  }, [players])
  return (
    <>
      <header>
        <h1 className="is-in font-black leading-[0.85] tracking-[-0.05em]">
          <span className="block text-[clamp(2.7rem,9vw,9rem)] [font-stretch:116%]"><WipeLines lines={['Qui est']} /></span>
          <span className="block text-[clamp(3.4rem,13vw,13rem)] text-accent [font-stretch:66%]"><WipeLines lines={['votre star ?']} delay={140} /></span>
        </h1>
        <p className="mt-5 max-w-[46ch] text-lg text-muted">Donnez son nom. ScoutHub cherche, chez les jeunes des cinq grands championnats, celui qui joue déjà comme lui.</p>
        <div className="mt-6 max-w-md"><PlayerSearch label="Votre star" onPick={(p) => onPick(p.id)} /></div>
      </header>
      {rows[0].length > 0 && (
        <section aria-label="Ou choisissez parmi les plus connus" className="-mx-4 mt-10 grid gap-2 sm:-mx-8 lg:-mx-10">
          {rows.map((row, i) => (
            <Marquee key={i} seconds={95 + i * 20} reverse={i === 1}>
              {row.map((p) => (
                <button key={p.id} type="button" onClick={() => onPick(p.id)} className="group relative mr-3 h-52 w-40 p-4 sm:h-64 sm:w-48 hover:z-10">
                  <span aria-hidden="true" className="absolute inset-x-3 bottom-9 h-9 rounded-[50%] border-2 border-line/30 bg-[radial-gradient(closest-side,rgb(var(--sh-accent)/0.0),transparent)] transition-colors duration-300 group-hover:border-accent group-hover:shadow-[0_0_36px_8px_rgb(var(--sh-accent)/.22)] z-0" />
                  <CutOut id={p.id} name={p.name} className="!bottom-12 !h-36 !w-36 z-10 pointer-events-none sm:!h-48 sm:!w-48 sh-pop" />
                  <span className="absolute inset-x-0 bottom-0 truncate text-center font-display text-lg font-black tracking-[-0.03em] [font-stretch:80%] transition-[font-stretch,color] duration-300 group-hover:text-accent group-hover:[font-stretch:95%]">{p.name}</span>
                </button>
              ))}
            </Marquee>
          ))}
        </section>
      )}
    </>
  )
}

function Succession({ id, onPick }: { id: number; onPick: (id: number) => void }) {
  const season = useStatsSeason()
  const [data, setData] = useState<Heirs | null>(null)
  const [error, setError] = useState('')
  const [index, setIndex] = useState(0)
  const [starFront, setStarFront] = useState(false)
  useEffect(() => {
    let live = true
    heirsOf(id).then((d) => {
      if (!live) return
      setData(d)
      remember({ kind: 'twins', to: `/releve?player=${id}`, label: `La relève de ${d.star.target.name}`, detail: d.heirs[0]?.player.name ?? '' })
    }).catch((e) => live && setError(toApiError(e).message))
    return () => { live = false }
  }, [id])

  if (error) return <EmptyState title="Pas de relève à montrer" action={<ButtonLink to="/releve">Choisir une autre star</ButtonLink>}>{error}</EmptyState>
  if (!data) return <LoadingRows rows={4} className="h-24" label="Recherche de sa relève" />
  const { target } = data.star, heir = data.heirs[index]
  const star = { id: target.id!, name: target.name }

  if (!heir) {
    return (
      <>
        <div className="relative">
          <h1 className="is-in text-[clamp(3rem,11vw,11rem)] font-black leading-[0.86] tracking-[-0.05em]"><WipeLines lines={['Personne.', 'Pas encore.']} /></h1>
          <p className="mt-5 max-w-[50ch] text-lg text-muted">Aucun joueur de 23 ans ou moins, à moins de {money(DISCOVERY_VALUE)}, n’atteint la moitié des chiffres de <strong className="text-fg">{target.name}</strong> là où il est fort. C’est aussi à ça qu’on reconnaît une star.</p>
        </div>
        {data.kids.length > 0 && <Kids kids={data.kids} star={target.name} />}
        <div className="mt-8 flex flex-wrap gap-3"><ButtonLink to="/releve">Choisir une autre star</ButtonLink><ButtonLink variant="secondary" to="/talents">Voir les moins de 18 ans</ButtonLink></div>
      </>
    )
  }

  const kid = { id: heir.player.id!, name: heir.player.name }
  const share = async () => {
    const url = window.location.href
    try {
      if (navigator.share) await navigator.share({ title: `La relève de ${star.name}`, text: `${kid.name}, ${heir.player.age} ans, joue déjà comme ${star.name}.`, url })
      else { await navigator.clipboard.writeText(url); showToast('Lien copié.') }
    } catch { /* closed */ }
  }

  return (
    <>
      <Link to="/releve" className="-ml-1 mb-3 inline-flex items-center gap-1 rounded text-note font-medium text-muted hover:text-fg"><Icon name="back" className="h-4 w-4" />Changer de star</Link>
      <header className="relative -mx-4 sm:-mx-8 lg:-mx-10">
        <div className="relative h-[32rem] overflow-hidden rounded-[2rem] border border-white/10 bg-[#0A101D] shadow-[0_24px_70px_rgba(0,0,0,0.38)] sm:h-[46rem] sm:rounded-[2.2rem]">
          {/* Two posters torn apart: the star's side on the left, the heir's on the right. */}
          <div className="absolute inset-0" style={{ clipPath: LEFT_CLIP }}>
            <span aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(135deg,rgba(32,56,104,0.96),rgba(10,16,29,0.98))]" />
            <span aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(75%_70%_at_22%_28%,rgba(111,157,255,0.42),transparent_72%)]" />
            <span aria-hidden="true" className="absolute left-[4%] top-[5%] inline-flex rounded-full border border-[#93b3ff]/20 bg-black/15 px-3 py-1 text-[0.62rem] font-black uppercase tracking-[0.2em] text-[#93b3ff]/85">La star</span>
            <span aria-hidden="true" className="absolute bottom-[17%] left-[3%] whitespace-nowrap font-display text-[clamp(2.6rem,6.5vw,5.8rem)] font-black leading-[0.88] tracking-[-0.045em] text-[#8faeff]/25 [font-stretch:68%]">{star.name}</span>
          </div>
          <div className="absolute inset-0" style={{ clipPath: RIGHT_CLIP }}>
            <span aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(225deg,rgba(16,54,33,0.96),rgba(10,16,29,0.98))]" />
            <span aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(75%_70%_at_78%_28%,rgba(34,197,94,0.34),transparent_72%)]" />
            <span aria-hidden="true" className="absolute right-[4%] top-[5%] inline-flex rounded-full border border-accent/20 bg-black/15 px-3 py-1 text-[0.62rem] font-black uppercase tracking-[0.2em] text-accent/85">La relève</span>
            <span aria-hidden="true" className="absolute bottom-[17%] right-[2%] whitespace-nowrap font-display text-[clamp(2.6rem,6.5vw,5.8rem)] font-black leading-[0.88] tracking-[-0.045em] text-accent/25 [font-stretch:68%]">{kid.name}</span>
          </div>

          {/* The tear: a pale gap under a dark score line, then the accent edge. */}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 z-10 h-full w-full" aria-hidden="true">
            <polyline points={SEAM_POINTS} fill="none" stroke="rgb(var(--sh-bg))" strokeWidth="7" strokeLinejoin="round" vectorEffect="non-scaling-stroke" opacity="0.92" />
            <polyline points={SEAM_POINTS} fill="none" stroke="rgb(var(--sh-line))" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" opacity="0.9" />
            <polyline points={SEAM_POINTS} fill="none" stroke="rgb(var(--sh-accent))" strokeWidth="1" strokeLinejoin="round" strokeDasharray="2 5" vectorEffect="non-scaling-stroke" opacity="0.55" className="sh-dash" />
            {/* One long arc star → heir, discontinued by the score badge at its apex. */}
            <path d="M16 36 Q50 -8 80 36" fill="none" stroke="rgb(var(--sh-bg))" strokeWidth="6" strokeLinecap="round" vectorEffect="non-scaling-stroke" opacity="0.72" />
            <path d="M16 36 Q50 -8 80 36" fill="none" stroke="rgb(var(--sh-accent))" strokeWidth="1.8" strokeLinecap="round" strokeDasharray="3 6" vectorEffect="non-scaling-stroke" opacity="0.82" className="sh-dash" />
          </svg>

          {/* Flow: chevrons crossing the tear toward the heir. */}
          {[30, 50, 70].map((top, i) => (
            <span key={top} aria-hidden="true" className="sh-flow pointer-events-none absolute z-10 h-0 w-0 border-y-[7px] border-y-transparent border-l-[12px] border-l-accent/70"
              style={{ left: `${54 + i * 3}%`, top: `${top}%`, animationDelay: `${i * 0.35}s` }} />
          ))}

          <RelayFigure id={star.id} name={star.name} front={starFront}
            spot="bottom-0 left-[3%] aspect-[3/4] h-[70%] sm:left-[9%] sm:h-[96%]"
            onToggle={() => setStarFront(true)} />
          <RelayFigure id={kid.id} name={kid.name} front={!starFront} delay
            spot="bottom-0 right-[1%] aspect-[3/4] h-[84%] sm:right-[7%] sm:h-[112%]"
            onToggle={() => setStarFront(false)} />

          <div className="pointer-events-none absolute left-1/2 top-[6%] z-40 -translate-x-1/2">
            <div className="sh-badge-float grid h-[4.5rem] w-[4.5rem] place-items-center rounded-full border-[3px] border-[#0A101D] bg-[linear-gradient(135deg,#6EF2A2,#22C55E)] text-[#072012] shadow-[0_16px_44px_rgba(34,197,94,0.42)] sm:h-24 sm:w-24">
              <p className="text-center font-display font-black leading-none tracking-[-0.04em]">
                <CountUp value={heir.score} format={(n) => `${Math.round(n)}`} className="text-2xl sm:text-3xl" /><span className="text-xs font-bold sm:text-sm"> %</span>
              </p>
            </div>
            <p className="mt-2 text-center text-[0.6rem] font-bold uppercase tracking-[0.16em] text-fg/70">de jeu<br />en commun</p>
          </div>

          <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-[#0A101D]/95 via-[#0A101D]/55 to-transparent" />
          <span aria-hidden="true" className="pointer-events-none absolute inset-0 shadow-[inset_0_0_120px_rgba(0,0,0,0.45)]" />

          <div className="pointer-events-none absolute inset-x-5 bottom-0 pb-7 pt-3 sm:inset-x-10 sm:pb-10 lg:inset-x-12">
            <p className="text-[0.95rem] font-semibold tracking-[-0.01em] text-fg/80 sm:text-lg">La relève de {star.name}</p>
            <h1 key={kid.id} className="is-in mt-1 text-[clamp(3.1rem,11vw,11rem)] font-black leading-[0.82] tracking-[-0.055em] text-[#62E89A]"><WipeLines lines={kid.name.includes(' ') ? [kid.name.slice(0, kid.name.indexOf(' ')), kid.name.slice(kid.name.indexOf(' ') + 1)] : [kid.name]} /></h1>
            <div className="mt-7 flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
              <dl className="flex flex-wrap gap-x-10 gap-y-3">
                <Fact value={heir.player.age ?? 0} unit="ans" label={[roleLabel(heir.player.subPosition ?? heir.player.position), heir.player.club].filter(Boolean).join(', ')} />
                <Fact value={heir.score} unit="%" label="de jeu en commun" />
                {heir.player.marketValue != null && target.marketValue != null && target.marketValue / heir.player.marketValue >= 1.5 && <Fact value={target.marketValue / heir.player.marketValue} unit="fois" label={`moins cher : ${money(heir.player.marketValue)} contre ${money(target.marketValue)}`} />}
              </dl>
              <div className="pointer-events-auto relative z-40 flex max-w-full flex-wrap items-center gap-1 rounded-2xl border border-white/10 bg-[#0A101D]/72 p-1.5 shadow-[0_12px_30px_rgba(0,0,0,0.35)] backdrop-blur-md">
                <ShortlistButton player={kid} compact />
                <span aria-hidden="true" className="mx-1 h-5 w-px bg-white/15" />
                <Button variant="ghost" size="sm" onClick={() => void share()} aria-label="Partager" className="font-bold text-fg/85">
                  <Icon name="share" className="h-4 w-4" /><span className="hidden min-[430px]:inline">Partager</span>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </header>

      <Common star={star.name} heir={heir} strengths={data.star.strengths} />

      {data.heirs.length > 1 && (
        <section aria-labelledby="autres" className="mt-16">
          <h2 id="autres" className="text-section">{data.maxAge > 21 ? 'Aucun de moins de 21 ans : voici les moins de 23' : 'Ils jouent aussi comme lui'}</h2>
          <ul className="mt-2 flex flex-wrap items-end gap-x-3 gap-y-6">
            {data.heirs.map((h, i) => (
              <li key={h.player.id}>
                <button type="button" aria-pressed={i === index} onClick={() => { setIndex(i); setStarFront(false); window.scrollTo({ top: 0, behavior: 'smooth' }) }} className="group relative h-60 w-44 text-center sm:w-52">
                  <span aria-hidden="true" className={cx('absolute inset-x-6 bottom-[3.6rem] h-9 rounded-[50%] border-2 transition-all duration-300 group-hover:border-accent group-hover:shadow-[0_0_36px_8px_rgb(var(--sh-accent)/.22)] z-0', i === index ? 'border-accent shadow-[0_0_36px_8px_rgb(var(--sh-accent)/.22)]' : 'border-line/30')} />
                  <CutOut id={h.player.id!} name={h.player.name} className="!bottom-[4.6rem] !h-36 !w-36 z-10 pointer-events-none sh-pop" />
                  <span className="absolute inset-x-0 bottom-0">
                    <span className={cx('block truncate font-display text-xl font-black tracking-[-0.03em] transition-[font-stretch,color] duration-300 [font-stretch:80%]', i === index ? 'text-accent' : 'group-hover:text-accent group-hover:[font-stretch:95%]')}>{h.player.name}</span>
                    <span className="block text-note text-muted">{h.player.age} ans, {num(h.score)} % en commun</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {data.kids.length > 0 && <Kids kids={data.kids} star={target.name} />}

      <div className="mt-16 flex flex-wrap items-end justify-between gap-6 border-t border-line/20 pt-8">
        <div className="w-full max-w-md"><PlayerSearch label="Une autre star ?" clearOnPick onPick={(p) => onPick(p.id)} /></div>
        <div className="flex flex-wrap gap-2"><ButtonLink variant="secondary" to={`/players/${kid.id}`}>La fiche de {kid.name}</ButtonLink><ButtonLink variant="ghost" to={`/twins?player=${star.id}&twin=${kid.id}`}>Les mettre face à face</ButtonLink></div>
      </div>
      <p className="mt-6 max-w-[72ch] text-note text-muted">Comparés sur huit gestes par 90 minutes{season && `, saison ${season}`}. Un jeune qui joue comme lui n’est pas promis à la même carrière : c’est une bonne raison d’aller le voir. Les équipes de jeunes et les académies n’ont pas de statistiques publiques, on part donc de ceux qui jouent déjà avec les pros.</p>
    </>
  )
}

/** One figure of the relay: cut-out photo, initials when there is none. The one behind is dimmed and smaller. */
function RelayFigure({ id, name, front, delay = false, onToggle, spot }: {
  id: number
  name: string
  front: boolean
  delay?: boolean
  onToggle: () => void
  spot: string
}) {
  const [failed, setFailed] = useState<number | null>(null)
  const photo = id != null && failed !== id
  return (
    <button type="button" onClick={onToggle} aria-pressed={front}
      className={cx('sh-relay-photo group absolute bottom-0 cursor-pointer transition-all duration-500',
        delay && 'late', front ? 'z-20' : 'z-10 -translate-y-3 scale-[.92] opacity-55 saturate-[.45] brightness-[.72]', spot)}>
      <span className={cx('absolute inset-0 grid place-items-center overflow-hidden rounded-t-[50%]', !photo && 'bg-[radial-gradient(90%_70%_at_50%_35%,#34487a,#18233f)]')}>
        {!photo && <span aria-hidden="true" className="font-display text-[clamp(3rem,9vw,6rem)] font-black text-line/25 [font-stretch:62%]">{initials(name)}</span>}
        {photo && <img src={photoUrl(id, true)} alt="" draggable={false} decoding="async" referrerPolicy="no-referrer"
          onError={() => setFailed(id)}
          className="absolute inset-0 h-full w-full object-contain object-bottom [filter:brightness(1.06)_contrast(1.1)_saturate(1.08)_drop-shadow(0_20px_36px_rgb(0_0_0/.55))] [mask-image:radial-gradient(ellipse_78%_88%_at_50%_42%,black_58%,rgba(0,0,0,0.88)_74%,transparent_100%)] [-webkit-mask-image:radial-gradient(ellipse_78%_88%_at_50%_42%,black_58%,rgba(0,0,0,0.88)_74%,transparent_100%)] transition-transform duration-500 group-hover:scale-[1.03]" />}
      </span>
      <span aria-hidden="true" className={cx('absolute -bottom-1 left-1/2 h-7 w-[62%] -translate-x-1/2 rounded-[50%] bg-black/55 blur-lg transition-opacity duration-500', front ? 'opacity-100' : 'opacity-60')} />
    </button>
  )
}

function Fact({ value, unit, label }: { value: number; unit: string; label: string }) {
  return (
    <div>
      <dd className="font-display text-[clamp(2.2rem,5vw,4.4rem)] font-black leading-[0.9] tracking-[-0.05em]"><CountUp value={value} /> <span className="text-[0.45em]">{unit}</span></dd>
      <dt className="mt-1 max-w-[26ch] text-note text-muted">{label}</dt>
    </div>
  )
}

/** The two of them on the same gestures: two bars that grow from the middle, his on the left, the kid's on the right. */
function Common({ star, heir, strengths }: { star: string; heir: TwinMatch; strengths: string[] }) {
  const gaps = heir.breakdown.filter((g) => !flat(g)).sort((a, b) => Number(strengths.includes(b.key)) - Number(strengths.includes(a.key)) || a.lost - b.lost).slice(0, 5)
  const special = gaps.filter((g) => strengths.includes(g.key)).map((g) => inline(g.label))
  return (
    <section aria-labelledby="commun" className="mt-14">
      <h2 id="commun" className="max-w-[24ch] text-[clamp(1.8rem,4.4vw,3.8rem)] font-black leading-[0.95] tracking-[-0.04em]">{special.length ? `Même force : ${special.slice(0, 2).join(' et ')}.` : 'Le même jeu, geste par geste.'}</h2>
      <div className="mt-6 grid grid-cols-2 text-note font-semibold"><span className="text-blue">{star}</span><span className="text-right text-accent">{heir.player.name}</span></div>
      <ul key={heir.player.id} className="mt-1 divide-y divide-line/15">{gaps.map((g, i) => <Gesture key={g.key} gap={g} order={i} />)}</ul>
      <p className="mt-2 text-note text-muted">Par 90 minutes. La longueur dit leur rang parmi les joueurs de leur poste.</p>
    </section>
  )
}

/** Nothing to compare: neither of them does it. */
const flat = (g: MetricGap) => g.targetValue < 0.05 && g.twinValue < 0.05

function Gesture({ gap: g, order }: { gap: MetricGap; order: number }) {
  const bar = 'block h-3 rounded-full motion-safe:animate-[sh-page_500ms_both]'
  return (
    <li className="grid grid-cols-[1fr_auto_1fr] items-center gap-x-4 py-3.5 sm:gap-x-6">
      <span className="flex items-center justify-end gap-3"><span className="font-display text-xl font-black">{num(g.targetValue, 1)}</span><span className="flex w-full justify-end"><i className={cx(bar, 'bg-blue')} style={{ width: `${Math.max(4, g.targetPercentile)}%`, animationDelay: `${order * 70}ms` }} /></span></span>
      <span className="w-28 text-center font-semibold leading-tight sm:w-44">{g.label}</span>
      <span className="flex items-center gap-3"><span className="flex w-full"><i className={cx(bar, 'bg-accent')} style={{ width: `${Math.max(4, g.twinPercentile)}%`, animationDelay: `${order * 70 + 40}ms` }} /></span><span className="font-display text-xl font-black">{num(g.twinValue, 1)}</span></span>
    </li>
  )
}

function Kids({ kids, star }: { kids: Heirs['kids']; star: string }) {
  return (
    <section aria-labelledby="ados" className="mt-16">
      <h2 id="ados" className="text-section">Encore plus jeunes : {plural(kids.length, 'ado')} dont le modèle le plus proche est {star}</h2>
      <ul className="mt-3 flex flex-wrap gap-x-8 gap-y-2">
        {kids.slice(0, 6).map((k) => <li key={k.id}><Link to={`/players/${k.id}`} className="sh-stretch font-display text-[clamp(1.5rem,3.4vw,2.6rem)] font-black tracking-[-0.035em] hover:text-accent">{k.name}</Link> <span className="text-note text-muted">{k.age} ans, {k.club}</span></li>)}
      </ul>
    </section>
  )
}
