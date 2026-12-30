import { useEffect } from 'react'
import { hasRole, useSession } from '@/features/auth/session'
import { plural } from '@/lib/format'
import { ButtonLink, EmptyState, ErrorState, LoadingRows, useFlip, WipeLines } from '@/ui'
import type { ObservationRequest } from './api'
import { RequestTicket } from './RequestTicket'
import { useRequests } from './store'

/** /demandes: what a scout has to see, what a recruiter waits for, and the answers. */
export function RequestsPage() {
  const user = useSession((s) => s.user)
  const { items, status, error, load } = useRequests()
  useEffect(() => { void load() }, [load])
  const asks = hasRole(user, 'RECRUITER', 'ADMIN')
  const toSee = items.filter((r) => r.received && r.status === 'OPEN')
  const waiting = items.filter((r) => !r.received && r.status === 'OPEN')
  const closed = items.filter((r) => r.status !== 'OPEN')

  return (
    <>
      <header className="is-in mb-10">
        <h1 className="text-[clamp(3rem,10vw,9rem)] font-black leading-[0.86] tracking-[-0.05em]"><WipeLines lines={asks && !toSee.length ? ['Qui va', 'le voir ?'] : ['À vous', 'de voir']} /></h1>
        <p className="mt-5 max-w-[52ch] text-lg text-muted">
          {asks ? 'Envoyez un scout voir un joueur depuis sa fiche, avec « Faire observer ». Sa réponse arrive ici.' : 'Un recruteur vous envoie voir un joueur. Votre observation, écrite ici ou au stade avec l’application mobile, répond à sa demande.'}
        </p>
      </header>
      {status === 'error' ? <ErrorState onRetry={() => void load()}>Les demandes n’ont pas pu être chargées. {error}</ErrorState>
        : status !== 'ready' ? <LoadingRows rows={3} className="h-40" label="Chargement des demandes" />
          : items.length === 0 ? (
            <EmptyState title="Aucune demande" action={asks ? <ButtonLink to="/players">Choisir un joueur</ButtonLink> : <ButtonLink to="/players">Chercher un joueur</ButtonLink>}>
              {asks ? 'Ouvrez la fiche d’un joueur et choisissez « Faire observer ».' : 'Personne ne vous a encore envoyé voir un joueur.'}
            </EmptyState>
          ) : (
            <div className="grid gap-12">
              <Group title={`${plural(toSee.length, 'joueur')} à voir`} items={toSee} />
              <Group title={`${plural(waiting.length, 'demande')} en attente`} items={waiting} />
              <Group title="Réponses" items={closed} />
            </div>
          )}
    </>
  )
}

function Group({ title, items }: { title: string; items: ObservationRequest[] }) {
  const list = useFlip<HTMLUListElement>(items.map((r) => r.id).join())
  if (items.length === 0) return null
  return (
    <section>
      <h2 className="mb-4 text-section">{title}</h2>
      <ul ref={list} className="grid gap-5 xl:grid-cols-2">{items.map((r) => <li key={r.id} data-flip={r.id}><RequestTicket request={r} /></li>)}</ul>
    </section>
  )
}
