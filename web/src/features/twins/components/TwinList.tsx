import { Button, cx, DataTable, PlayerName } from '@/ui'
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
    <DataTable label="Statistical Twins" rows={twins} rowKey={(t) => t.player.id ?? t.player.name} isSelected={(t) => twins[selected] === t}
      columns={[
        { key: 'name', label: 'Joueur', card: 'title', render: (t) => (
          <PlayerName id={t.player.id} name={t.player.name} to={t.player.id != null ? `/players/${t.player.id}` : undefined} line={subtitle(t.player)} />
        ) },
        { key: 'score', label: 'Profil commun', numeric: true, render: (t) => (
          <span className="inline-flex items-center justify-end gap-2.5">
            <span className="hidden h-1.5 w-12 overflow-hidden rounded-full bg-raised sm:block" aria-hidden="true">
              <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.max(4, Math.min(100, t.score))}%` }} />
            </span>
            <span className="font-display text-xl font-black leading-none [font-stretch:75%]">{Math.round(t.score)} %</span>
          </span>
        ) },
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
