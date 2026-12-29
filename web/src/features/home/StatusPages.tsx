import { ButtonLink, EmptyState } from '@/ui'

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-2xl py-12">
      <EmptyState title="Cette page n’existe pas" action={<ButtonLink to="/">Revenir à l’accueil</ButtonLink>}>
        L’adresse est peut-être incomplète, ou la page a changé de place.
      </EmptyState>
    </div>
  )
}
