import { useState } from 'react'
import { MISSIONS } from '@/features/auth/missions'
import { money, num } from '@/lib/format'
import { ButtonLink, CountUp, Curtain, depth, FaceReveal, Marquee, PlayerPhoto, Reveal, Scene, TacticalLines, WipeLines, cx } from '@/ui'
import { PAIRS } from './pairs'
import { SearchStory } from './SearchStory'

/** Public page: a star everybody knows, and under the pointer the kid who plays like him. */
export function Landing() {
  return (
    <>
      <Curtain trigger="landing" />
      <Hero />
      <Triggers />
      <SearchStory />
      <Numbers />
      <Roles />
      <Closing />
    </>
  )
}

function Hero() {
  const [index, setIndex] = useState(0)
  const { star, twin, score } = PAIRS[index]
  return (
    <Scene as="section" className="relative isolate flex min-h-dvh flex-col justify-end overflow-hidden pt-20">
      <span className="sh-depth absolute -inset-10 -z-20" style={depth(34)}><TacticalLines className="text-line/25" /></span>
      <FaceReveal key={star.id} front={star} back={twin}
        className="!absolute inset-x-0 top-0 -z-10 h-[62dvh] md:inset-y-0 md:left-auto md:right-0 md:h-full md:w-[56vw]">
        <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-bg via-bg/10 to-bg/40 md:bg-gradient-to-r md:from-bg md:via-bg/20 md:to-transparent" />
        <span className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-bg to-transparent" />
      </FaceReveal>

      <div className="pointer-events-none relative px-5 pb-8 sm:px-8 lg:px-12">
        <h1 className="is-in font-black leading-[0.84] tracking-[-0.045em]">
          <span className="sh-depth block text-[clamp(3.1rem,15vw,17rem)] [font-stretch:125%]" style={depth(22)}><WipeLines lines={['Votre star.']} delay={420} /></span>
          <span className="sh-depth block text-[clamp(2.8rem,12.5vw,14rem)] text-accent [font-stretch:62%]" style={depth(40)}><WipeLines lines={['Sa relève.']} delay={600} /></span>
        </h1>

        <div className="mt-7 grid items-end gap-8 md:grid-cols-[minmax(0,1fr)_auto]">
          <div>
            <p className="max-w-[46ch] text-base leading-relaxed sm:text-xl sm:leading-snug">
              Quelque part, un jeune que personne ne connaît joue déjà comme lui. ScoutHub le trouve. À vous de le suivre <strong>avant tout le monde</strong>.
            </p>
            <div className="pointer-events-auto mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <ButtonLink to="/register?next=/releve" size="lg" className="w-full justify-center sm:w-auto">Trouver sa relève</ButtonLink>
              <ButtonLink to="/login" size="lg" variant="secondary" className="w-full justify-center sm:w-auto">Se connecter</ButtonLink>
            </div>
          </div>

          <div className="pointer-events-auto md:text-right">
            <div aria-live="polite" className="text-[0.95rem] leading-relaxed sm:text-lg sm:leading-snug">
              <p><strong>{star.name}</strong>, {money(star.value)}</p>
              <p className="mt-1 text-accent"><strong>{twin.name}</strong>, {twin.age} ans{twin.value != null ? `, ${money(twin.value)}` : ''}</p>
              <p className="text-accent">{num(score)} % de jeu en commun</p>
            </div>
            <div className="mt-3 flex gap-2 md:justify-end" role="group" aria-label="Changer d’exemple">
              {PAIRS.map((p, i) => (
                <button key={p.star.id} type="button" onClick={() => setIndex(i)} aria-pressed={i === index} aria-label={`${p.star.name} et ${p.twin.name}`}
                  className="group rounded-full">
                  <PlayerPhoto id={p.star.id} name={p.star.name} className={cx('!h-12 !w-12 ring-2 transition-[transform,box-shadow] duration-200 group-hover:-translate-y-1', i === index ? 'ring-accent' : 'ring-line/40 grayscale group-hover:grayscale-0')} />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </Scene>
  )
}

/** What a fan says when he was right. */
function Triggers() {
  const words = ['Vu avant tout le monde', 'Retenez son nom', 'Il a 17 ans', 'Je vous l’avais dit']
  const row = (outline: boolean) => words.map((w) => (
    <span key={w} className={cx('flex items-center whitespace-nowrap pr-[0.35em]', outline && 'text-transparent [-webkit-text-stroke:2px_rgb(var(--sh-bg))]')}>
      {w}<span className="ml-[0.35em] inline-block h-[0.55em] w-[0.14em] -skew-x-12 bg-bg" />
    </span>
  ))
  return (
    <section className="-rotate-1 scale-[1.02] bg-accent py-5 text-bg" aria-label={words.join(', ')}>
      <div aria-hidden="true" className="font-display text-[clamp(2.75rem,8vw,7.5rem)] font-black leading-[1.02] tracking-[-0.04em]">
        <Marquee seconds={34}>{row(false)}</Marquee>
        <Marquee seconds={44} reverse className="[font-stretch:70%]">{row(true)}</Marquee>
      </div>
    </section>
  )
}

function Numbers() {
  const items = [
    { n: 3014, label: 'joueurs' }, { n: 96, label: 'clubs' }, { n: 5, label: 'grands championnats' }, { n: 8, label: 'mesures par 90 minutes' },
  ]
  return (
    <section className="bg-fg px-5 py-16 text-bg sm:px-8 lg:px-12 lg:py-24">
      <Reveal>
        <h2 className="text-[clamp(2.25rem,6vw,5.5rem)] font-black leading-[0.92]"><WipeLines lines={['Une intuition,', 'c’est bien. Vérifiée,', 'c’est du flair.']} /></h2>
      </Reveal>
      <dl className="mt-14 grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-4">
        {items.map((i) => (
          <div key={i.label} className="flex flex-col-reverse border-t-2 border-bg pt-3">
            <dt className="text-lg font-semibold">{i.label}</dt>
            <dd className="font-display text-[clamp(3.25rem,8vw,7.5rem)] font-black leading-none [font-stretch:62%]"><CountUp value={i.n} /></dd>
          </div>
        ))}
      </dl>
      <p className="mt-10 max-w-[62ch]">Saisons 2024–25 à 2026–27, sources Transfermarkt, FBref et PitchAPI. Les statistiques d’un joueur mal identifié ne sont pas affichées.</p>
    </section>
  )
}

/** Who does what: the panel under the pointer opens. */
function Roles() {
  const [open, setOpen] = useState(0)
  return (
    <section className="px-5 py-16 sm:px-8 lg:px-12 lg:py-28">
      <Reveal><h2 className="text-[clamp(2.25rem,6vw,5.5rem)] font-black leading-[0.92]"><WipeLines lines={['Du canapé', 'au club.']} /></h2></Reveal>
      <div className="mt-12 grid gap-2 lg:flex lg:h-[26rem]">
        {MISSIONS.map((m, i) => {
          const on = i === open
          return (
            <button key={m.value} type="button" aria-expanded={on} onClick={() => setOpen(i)} onPointerEnter={(e) => e.pointerType === 'mouse' && setOpen(i)} onFocus={() => setOpen(i)}
              className={cx('relative flex min-w-0 flex-col justify-between overflow-hidden rounded-panel p-6 text-left transition-[flex-grow,background-color,color] duration-500 ease-out lg:basis-0',
                on ? 'bg-accent text-bg lg:grow-[3.2]' : 'bg-mist text-fg lg:grow')}>
              <span className={cx('font-display text-[clamp(2rem,3.4vw,3.25rem)] font-black leading-none transition-[font-stretch] duration-500', on ? '[font-stretch:115%]' : '[font-stretch:62%]')}>{m.role}</span>
              <span className={cx('mt-4 block text-lg transition-opacity duration-300 lg:w-[26rem] lg:max-w-none', on ? 'opacity-100 lg:delay-200' : 'hidden opacity-0 lg:block')}>
                <span className="block font-semibold">{m.title}</span>
                <span className="mt-1 block">{m.does}</span>
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

function Closing() {
  return (
    <Scene as="section" className="relative isolate overflow-hidden bg-mist px-5 py-24 sm:px-8 lg:px-12 lg:py-36">
      <span className="sh-depth absolute -inset-10 -z-10" style={depth(-38)}><TacticalLines className="text-accent/35" /></span>
      <Reveal><h2 style={depth(18)} className="sh-depth text-[clamp(2.75rem,10.5vw,10.5rem)] font-black leading-[0.86] tracking-[-0.045em]"><WipeLines lines={['La prochaine', 'star joue', 'déjà quelque part.']} /></h2></Reveal>
      <div className="mt-10 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <ButtonLink to="/register?next=/releve" size="lg" className="w-full justify-center sm:w-auto">La trouver</ButtonLink>
        <ButtonLink to="/login" size="lg" variant="secondary" className="w-full justify-center sm:w-auto">J’ai déjà un compte</ButtonLink>
      </div>
    </Scene>
  )
}
