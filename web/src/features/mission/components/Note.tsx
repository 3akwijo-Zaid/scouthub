import { ShortlistButton } from '@/features/shortlist/ShortlistButton'
import { useStatsSeason } from '@/features/players/seasons'
import type { TwinPlayer } from '@/features/twins/types'
import { why } from '@/features/twins/reasons'
import { day, money, num } from '@/lib/format'
import { Button, ButtonLink, Reveal, showToast, WipeLines } from '@/ui'
import { gaps, noteText, type Candidate } from '../rank'

/** What the recruiter takes to the meeting. Same facts as the copied text. */
export function Note({ leaving, strengths, list, budget }: { leaving: TwinPlayer; strengths: string[]; list: Candidate[]; budget: number }) {
  const [first, ...others] = list
  const season = useStatsSeason()
  const p = first.match.player
  const check = gaps(first.match, strengths, 3)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(noteText(leaving, strengths, list, budget, season))
      showToast('Note copiée. Collez-la dans votre e-mail.')
    } catch {
      showToast('Le navigateur a refusé la copie. Sélectionnez le texte de la note à la main.')
    }
  }

  return (
    <section aria-labelledby="note" className="rounded-[1.75rem] bg-fg p-5 text-bg sm:p-10">
      <Reveal><h2 id="note" className="text-[clamp(2.25rem,5.5vw,5rem)] font-black leading-[0.9] tracking-[-0.045em]"><WipeLines lines={['La note', 'de décision']} /></h2></Reveal>
      <div className="mt-8 grid gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div>
          <p className="text-xl leading-snug sm:text-2xl">
            Pour remplacer <strong>{leaving.name}</strong>{budget ? <> avec <strong>{money(budget)}</strong> au maximum</> : null}, le premier choix est <strong>{p.name}</strong>
            {p.club ? ` (${p.club})` : ''} : {num(first.match.score, 1)} % de profil commun pour {money(p.marketValue)}.
          </p>
          <p className="mt-4 text-lg"><strong>Pourquoi lui :</strong> {why(leaving, first.match, strengths)}</p>
          <dl className="mt-6 grid gap-x-8 gap-y-3 sm:grid-cols-2">
            <div className="border-t border-bg/25 pt-2"><dt className="text-note">Juste valeur estimée</dt><dd className="text-lg font-bold">{money(first.player?.fairValue)}</dd></div>
            <div className="border-t border-bg/25 pt-2"><dt className="text-note">Fin de contrat</dt><dd className="text-lg font-bold">{first.player?.contractExpiration ? day(first.player.contractExpiration) : 'Inconnue'}</dd></div>
          </dl>
        </div>
        <div>
          <h3 className="font-bold">À vérifier avant de décider</h3>
          <ul className="mt-2 grid gap-2">
            {check.length > 0 ? check.map((c) => <li key={c} className="border-t border-bg/25 pt-2">{c}</li>) : <li className="border-t border-bg/25 pt-2">Aucun grand écart entre les deux profils.</li>}
            <li className="border-t border-bg/25 pt-2">Salaire, indemnités et état de santé ne sont pas dans la base.</li>
          </ul>
        </div>
      </div>
      {others.length > 0 && <p className="mt-8 border-t border-bg/25 pt-4">Autres pistes : {others.slice(0, 2).map((c) => `${c.match.player.name}, ${money(c.match.player.marketValue)}`).join(' ; ')}.</p>}
      <div className="mt-6 flex flex-wrap gap-2">
        <Button className="!bg-bg !text-fg hover:!text-bg [--flood:rgb(var(--sh-accent))]" onClick={() => void copy()}>Copier la note</Button>
        {p.id != null && <ShortlistButton key={p.id} player={{ id: p.id, name: p.name }} />}
        <ButtonLink variant="secondary" to={`/twins?player=${leaving.id}&twin=${p.id}`}>Voir le face-à-face</ButtonLink>
        {p.id != null && <ButtonLink variant="secondary" to={`/players/${p.id}`}>Ouvrir sa fiche</ButtonLink>}
      </div>
    </section>
  )
}
