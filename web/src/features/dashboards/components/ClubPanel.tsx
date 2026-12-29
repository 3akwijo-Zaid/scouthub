import { ShortlistButton } from '@/features/shortlist/ShortlistButton'
import { Button, type Column, Crest, cx, DataTable, PageHeader, PlayerName, Section, StatRow } from '@/ui'
import { clubReportCsv, downloadCsv, reportFileName } from '../clubReport'
import { money, monthYear, num, positionLabel, positionsLabel } from '../format'
import type { ClubDashboard, PlayerRow } from '../types'
import { BarList } from './BarList'

/**
 * One club: headline numbers, age, positions and the whole squad. The report can be downloaded as
 * CSV or printed: the print stylesheet keeps only this panel, so "Enregistrer en PDF" gives a clean PDF.
 */
export function ClubPanel({ data, back }: { data: ClubDashboard; back: { to: string; label: string } }) {
  const { club } = data
  const today = new Date().toISOString().slice(0, 10)
  const expiring = (iso?: string) => !!iso && iso <= data.expiringBefore && iso >= today

  const columns: Column<PlayerRow>[] = [
    { key: 'name', label: 'Joueur', card: 'title', render: (p) => <PlayerName id={p.id} name={p.name} to={`/players/${p.id}`} size="sm" /> },
    { key: 'position', label: 'Poste', render: (p) => positionLabel(p.subPosition ?? p.position) || '–' },
    { key: 'age', label: 'Âge', numeric: true, render: (p) => p.age ?? '–' },
    { key: 'value', label: 'Valeur', numeric: true, render: (p) => money(p.marketValue) },
    { key: 'minutes', label: 'Minutes', numeric: true, render: (p) => num(p.minutes) },
    { key: 'contract', label: 'Contrat', numeric: true, render: (p) => (
      <span className={cx(expiring(p.contractExpiration) && 'font-semibold text-warn')}>
        {monthYear(p.contractExpiration)}{expiring(p.contractExpiration) && <span className="sr-only"> (se termine bientôt)</span>}
      </span>
    ) },
    { key: 'shortlist', label: 'Shortlist', numeric: true, card: 'action', className: 'sh-no-print', render: (p) => <ShortlistButton compact player={p} /> },
  ]

  return (
    <article className="sh-club-report">
      <PageHeader title={<span className="flex items-center gap-4"><Crest clubId={club.id} className="h-12 w-12 !rounded-control !p-1" />{club.name}</span>} back={back} lead={[club.leagueName, club.country].filter(Boolean).join(', ')}
        actions={<div className="sh-no-print flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => downloadCsv(clubReportCsv(data), reportFileName(club.name))}>Exporter en CSV</Button>
          <Button variant="secondary" onClick={() => window.print()}>Imprimer ou PDF</Button>
        </div>} />
      <p className="sh-print-only mb-4 text-note">Rapport généré le {new Date().toLocaleDateString('fr-FR')} sur ScoutHub.</p>

      <StatRow items={[
        { label: 'Valeur de l’effectif', value: money(club.squadValue), note: club.valueRank ? `${club.valueRank === 1 ? '1er' : `${club.valueRank}e`} sur ${club.leagueClubs} clubs` : undefined },
        { label: 'Âge moyen', value: num(club.averageAge, 1), note: `${club.under23} joueurs de moins de 23 ans` },
        { label: 'Fins de contrat', value: club.expiringContracts, note: `avant ${monthYear(data.expiringBefore)}` },
      ]} />

      <div className="mt-9 grid gap-x-12 gap-y-8 lg:grid-cols-2 [&>*]:min-w-0">
        <BarList caption="Valeur par poste" bars={data.positions.map((p) => ({
          label: positionsLabel(p.label), value: p.marketValue ?? 0, display: money(p.marketValue),
          detail: `${positionsLabel(p.label)} : ${p.players} joueurs, ${money(p.marketValue)}`,
        }))} />
        <BarList caption="Joueurs par âge" bars={data.ageBands.map((b) => ({
          label: b.label, value: b.players, display: String(b.players), detail: `${b.label} : ${b.players} joueurs, ${money(b.marketValue)}`,
        }))} />
      </div>

      <Section id="effectif" title={`Effectif, ${club.players} joueurs`} className="mt-10"
        note={`En orange, et souligné à l’impression : le contrat se termine avant ${monthYear(data.expiringBefore)}.`}>
        <DataTable label={`Effectif de ${club.name}`} columns={columns} rows={data.squad} rowKey={(p) => p.id} />
      </Section>
    </article>
  )
}
