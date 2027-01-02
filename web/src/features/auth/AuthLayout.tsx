import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { BallPitch } from './BallPitch'
import type { Mood } from './pitch'
import { PAIRS } from '@/features/home/pairs'
import { money, num } from '@/lib/format'
import { Curtain, cx, FaceReveal, Ground, Logo, PHONE, useMedia, WipeLines } from '@/ui'

// One screen, two halves: a player who becomes his Statistical Twin under the pointer, and the form.
// Height tiers (tailwind.config.js): `short:` ≤ 860px, `tiny:` ≤ 700px, so the page fits a laptop window without scrolling.
type Mode = 'login' | 'register' | 'forgot'

export function AuthLayout({ mode, mood = 'play', step = 0, title, intro, lead, footer, children }: {
  mode: Mode
  /** What the ball does while the form is sent. */
  mood?: Mood
  /** Sign-up wizard: index of the current onboarding step. */
  step?: number
  title: string
  intro: ReactNode
  /** Above the title, e.g. the sign-up progress. */
  lead?: ReactNode
  /** Under the form, e.g. the link to the other screen. */
  footer?: ReactNode
  children: ReactNode
}) {
  // When the wizard moves to another step, move keyboard and screen-reader focus to the new title.
  const titleRef = useRef<HTMLHeadingElement>(null)
  const firstRender = useRef(true)
  const phone = useMedia(PHONE)
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    titleRef.current?.focus()
  }, [title])

  return (
    <div className="grid min-h-dvh md:grid-cols-[minmax(0,1.15fr)_minmax(26rem,0.85fr)] md:[@media(min-height:600px)]:h-dvh md:[@media(min-height:600px)]:overflow-hidden">
      <Curtain trigger="auth" />
      {phone ? null : mode === 'register' ? <BrandPane step={step} /> : <PlayPane mood={mood} />}

      <div className="relative isolate flex min-h-0 flex-col bg-bg">
      <Ground className="absolute" />
      <main className="flex min-h-0 flex-1 flex-col px-5 sm:px-10 md:overflow-y-auto xl:px-16">
        <div className="flex h-16 shrink-0 items-center justify-between pt-3 md:h-20 md:justify-end md:pt-0 short:md:h-14">
          <Link to="/" aria-label="Accueil ScoutHub" className="rounded-lg md:hidden"><Logo size="lg" inverse /></Link>
          <Link to="/" className="sh-stretch rounded py-2 font-semibold text-muted hover:text-accent">Accueil</Link>
        </div>
        <div className="flex flex-1 items-start justify-center py-9 md:items-center md:py-6 short:md:py-2">
          <div className={cx('w-full', mode === 'register' ? 'max-w-[29rem]' : 'max-w-[25rem]')}>
            {lead && <div className="mb-8 short:mb-4">{lead}</div>}
            <h1 ref={titleRef} tabIndex={-1} className="text-[clamp(2.75rem,5vw,4.5rem)] font-black leading-[0.9] focus:outline-none short:text-[2.5rem]">
              <span className="is-in block"><WipeLines key={title} lines={[title]} delay={350} /></span>
            </h1>
            <p className="mt-4 text-lg text-muted short:mt-2 short:text-base">{intro}</p>
            <div className="mt-8 short:mt-5">{children}</div>
            {footer && <p className="mt-6 text-muted short:mt-4">{footer}</p>}
          </div>
        </div>
        <p className="flex h-14 shrink-0 items-center text-note text-muted short:h-11">Un souci d’accès ? Contactez l’administrateur.</p>
      </main>
      </div>
    </div>
  )
}

/** Link to the other auth screen that keeps ?next=, so the user still lands where they were going. */
export function AuthSwitchLink({ to, children, className = 'sh-link' }: {
  to: '/login' | '/register'
  children: ReactNode
  className?: string
}) {
  const [params] = useSearchParams()
  const next = params.get('next')
  return <Link to={next ? `${to}?next=${encodeURIComponent(next)}` : to} className={className}>{children}</Link>
}

/** Signing in: the pitch, and a ball that is yours. */
function PlayPane({ mood }: { mood: Mood }) {
  return (
    <BallPitch mood={mood} className="h-dvh">
      {(goals) => (
        <>
          <span className="pointer-events-none absolute inset-0 bg-[radial-gradient(90%_62%_at_0%_100%,rgb(var(--sh-bg)/0.97)_35%,transparent),radial-gradient(16rem_7rem_at_0%_0%,rgb(var(--sh-bg)/0.95)_45%,transparent)]" />
          <Link to="/" aria-label="Accueil ScoutHub" className="absolute left-5 top-5 rounded-lg sm:left-8 md:left-10 md:top-8"><Logo size="lg" inverse /></Link>
          <div className="pointer-events-none absolute inset-x-5 bottom-4 sm:inset-x-8 md:inset-x-10 md:bottom-9">
            <p className="is-in font-display text-[clamp(2rem,5.6vw,6rem)] font-black leading-[0.86] tracking-[-0.045em]">
              <span className="block [font-stretch:122%]"><WipeLines lines={['Le ballon']} delay={350} /></span>
              <span key={goals} className="block text-accent [font-stretch:68%] [word-spacing:0.14em]"><WipeLines lines={[goals === 0 ? 'est à vous.' : goals === 1 ? 'est au fond.' : `est au fond, ${goals} fois.`]} delay={goals ? 0 : 500} /></span>
            </p>
            <p className="mt-3 text-note text-muted md:mt-5 md:text-base"><span className="hidden md:inline">Il suit votre souris. Cliquez pour tirer.</span><span className="md:hidden">Lancez-le du doigt.</span></p>
          </div>
        </>
      )}
    </BallPitch>
  )
}

function BrandPane({ step }: { step: number }) {
  const [pair] = useState(() => PAIRS[Math.floor(Math.random() * PAIRS.length)])
  const { star, twin, score } = pair
  return (
    <FaceReveal front={star} back={twin} radius={0.24} className="h-[38dvh] md:h-dvh">
      <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-bg via-bg/25 to-bg/50" />
      <Link to="/" aria-label="Accueil ScoutHub" className="absolute left-5 top-5 rounded-lg sm:left-8 md:left-10 md:top-8"><Logo size="lg" inverse /></Link>
      <div className="pointer-events-none absolute inset-x-5 bottom-5 sm:inset-x-8 md:inset-x-10 md:bottom-9">
        <OnboardingPanel step={step} />
        <div className="mt-6 hidden flex-wrap items-end justify-between gap-x-8 gap-y-2 md:flex">
          <p className="leading-snug">
            <strong>{star.name}</strong>, {money(star.value)}<br />
            <span className="text-accent"><strong>{twin.name}</strong>, {twin.value != null && `${money(twin.value)}, `}{num(score, 1)} % de profil commun</span>
          </p>
        </div>
      </div>
    </FaceReveal>
  )
}

/** The sign-up wizard's steps, all done on /register; numbered because it is a sequence. */
export const ONBOARDING_STEPS = [
  { title: 'Votre compte', text: 'Votre e-mail et un mot de passe pour vous connecter.' },
  { title: 'Votre profil', text: 'Votre nom et ce que vous ferez surtout sur ScoutHub.' },
  { title: 'Bienvenue', text: 'Votre rôle et par où commencer.' },
] as const

function OnboardingPanel({ step }: { step: number }) {
  return (
    <ol aria-label="Étapes de l’inscription" className="font-display text-[clamp(1.75rem,4.6vw,5rem)] font-black leading-[0.95] tracking-[-0.04em]">
      {ONBOARDING_STEPS.map((item, i) => (
        <li key={item.title} aria-current={i === step ? 'step' : undefined}
          className={cx('transition-[font-stretch,color] duration-500', i === step ? 'text-accent [font-stretch:122%]' : i < step ? 'text-fg [font-stretch:66%]' : 'text-fg/55 [font-stretch:66%]')}>
          {item.title}{i < step && <span className="sr-only">, terminé</span>}
        </li>
      ))}
    </ol>
  )
}
