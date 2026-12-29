import { useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { day, money, num, playerLine } from '@/lib/format'
import {
  Button, ButtonLink, DataTable, Delta, EmptyState, ErrorState, LoadingRows, PageHeader, TabPanel, Tabs, type Column,
} from '@/ui'
import { AlertList } from './AlertList'
import type { WatchItem } from './api'
import { ShortlistButton } from './ShortlistButton'
import { useShortlist } from './store'

const THRESHOLDS = [5, 10, 15, 20, 30, 50]
type Tab = 'joueurs' | 'alertes'

export function ShortlistPage() {
  const [params, setParams] = useSearchParams()
  const tab: Tab = params.get('vue') === 'alertes' ? 'alertes' : 'joueurs'
  const s = useShortlist()
  const { load, loadAlerts } = s

  useEffect(() => { void load(); void loadAlerts() }, [load, loadAlerts])

  return (
    <>
      <PageHeader title="Suivre votre shortlist"
        lead="Les joueurs que vous gardez à l’œil. Une alerte part quand la valeur d’un joueur dépasse votre seuil, ou quand son rendement change nettement."
        actions={<ButtonLink to="/players" variant="secondary">Chercher un joueur</ButtonLink>} />

      <Tabs id="shortlist" label="Shortlist" value={tab}
        onChange={(v) => setParams(v === 'alertes' ? { vue: v } : {}, { replace: true })}
        options={[
          { value: 'joueurs', label: `Joueurs (${s.items.length})` },
          { value: 'alertes', label: s.unread ? `Alertes (${s.unread} non lue${s.unread > 1 ? 's' : ''})` : 'Alertes' },
        ]} />

      <TabPanel id="shortlist" value={tab} className="pt-6">
        {tab === 'joueurs' ? <Players /> : <Alerts />}
      </TabPanel>
    </>
  )
}

function Players() {
  const { items, status, error, load, setThreshold } = useShortlist()
  if (status === 'error') return <ErrorState onRetry={() => void load()}>La shortlist n’a pas pu être chargée. {error}</ErrorState>
  if (status !== 'ready') return <LoadingRows label="Chargement de la shortlist" />
  if (items.length === 0) {
    return (
      <EmptyState title="Personne dans la shortlist" action={<ButtonLink to="/players">Chercher un joueur</ButtonLink>}>
        Ajoutez un joueur avec le bouton en forme de maillot, dans la recherche ou sur sa fiche.
      </EmptyState>
    )
  }

  const columns: Column<WatchItem>[] = [
    { key: 'name', label: 'Joueur', card: 'title', render: (w) => (
      <>
        <Link to={`/players/${w.playerId}`} className="font-semibold hover:underline">{w.name}</Link>
        <span className="block text-note text-muted">{playerLine(w)}</span>
      </>
    ) },
    { key: 'value', label: 'Valeur', numeric: true, render: (w) => money(w.marketValue) },
    { key: 'change', label: 'Depuis l’ajout', numeric: true, render: (w) => <Delta pct={w.valueChangePct} /> },
    { key: 'form', label: 'Buts + passes / 90', numeric: true, render: (w) => num(w.form, 2) },
    { key: 'since', label: 'Ajouté le', card: 'hidden', render: (w) => <span className="text-muted">{day(w.followedAt)}</span> },
    { key: 'threshold', label: 'Alerte de valeur', render: (w) => (
      <select aria-label={`Seuil d’alerte pour ${w.name}`} className="sh-input !h-9 !w-auto" value={w.valueThresholdPct}
        onChange={(e) => void setThreshold(w.playerId, Number(e.target.value))}>
        {[...new Set([...THRESHOLDS, w.valueThresholdPct])].sort((a, b) => a - b).map((t) => <option key={t} value={t}>dès {t} %</option>)}
      </select>
    ) },
    { key: 'remove', label: 'Retirer', card: 'action', numeric: true, render: (w) => <ShortlistButton compact player={{ id: w.playerId, name: w.name }} /> },
  ]
  return <DataTable label="Joueurs de la shortlist" columns={columns} rows={items} rowKey={(w) => w.playerId} />
}

function Alerts() {
  const { alerts, alertsStatus, alertsError, unread, loadAlerts, markAllRead } = useShortlist()
  if (alertsStatus === 'error') return <ErrorState onRetry={() => void loadAlerts()}>Les alertes n’ont pas pu être chargées. {alertsError}</ErrorState>
  if (alertsStatus !== 'ready') return <LoadingRows label="Chargement des alertes" className="h-14" />
  if (alerts.length === 0) {
    return (
      <EmptyState title="Aucune alerte" action={<ButtonLink to="/shortlist" variant="secondary">Voir la shortlist</ButtonLink>}>
        Rien n’a bougé au-delà de vos seuils. Vous pouvez les régler joueur par joueur.
      </EmptyState>
    )
  }
  return (
    <div className="max-w-3xl">
      {unread > 0 && <div className="mb-3 flex justify-end"><Button variant="secondary" size="sm" onClick={() => void markAllRead()}>Tout marquer comme lu</Button></div>}
      <AlertList alerts={alerts} />
    </div>
  )
}
