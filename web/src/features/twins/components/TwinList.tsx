import { DataTable, Button, cx } from '@/ui'
import { ShortlistButton } from '@/features/shortlist/ShortlistButton'
import { money, subtitle, valueVerdict } from '../format'
import type { TwinMatch } from '../types'

/** All the matches, closest first. "Comparer" puts one face to face with the target. */
export function TwinList({ twins, selected, onSelect }: {
  twins: TwinMatch[]
  selected: number
  onSelect: (index: number) => void
}) {
  return (
    <DataTable label="Joueurs similaires" rows={twins} rowKey={(t) => t.player.id ?? t.player.name} isSelected={(t) => twins[selected] === t}
      columns={[
        { key: 'name', label: 'Joueur', card: 'title', render: (t) => (
          <>
            <span className="font-semibold">{t.player.name}</span>
            <span className="block text-note text-muted">{subtitle(t.player)}</span>
          </>
        ) },
        { key: 'score', label: 'Profil commun', numeric: true, render: (t) => <span className="font-semibold">{Math.round(t.score)} %</span> },
        { key: 'value', label: 'Valeur', numeric: true, render: (t) => money(t.player.marketValue) },
        { key: 'verdict', label: 'Face à la cible', render: (t) => {
          const v = valueVerdict(t.valueRatio)
          return v ? <span className={cx('font-medium', v.cheaper ? 'text-up' : 'text-warn')}>{v.text}</span> : <span className="text-muted">{t.valueRatio ? 'valeur proche' : '–'}</span>
        } },
        { key: 'compare', label: 'Face-à-face', render: (t) => {
          const on = twins[selected] === t
          return <Button size="sm" variant="secondary" disabled={on} aria-label={`Comparer avec ${t.player.name}`} onClick={() => onSelect(twins.indexOf(t))}>{on ? 'Affiché' : 'Comparer'}</Button>
        } },
        { key: 'shortlist', label: 'Shortlist', numeric: true, card: 'action', render: (t) => t.player.id != null && <ShortlistButton compact player={{ id: t.player.id, name: t.player.name }} /> },
      ]} />
  )
}
