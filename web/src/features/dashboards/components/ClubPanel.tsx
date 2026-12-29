import { cx } from '@/ui'
import { clubReportCsv, downloadCsv, reportFileName } from '../clubReport'
import { money, monthYear, num, positionLabel, positionsLabel } from '../format'
import type { ClubDashboard } from '../types'
import { BarList } from './BarList'
import { KpiGrid } from './KpiGrid'

/**
 * One club: headline numbers, age bands, positions and the whole squad.
 * The report can be downloaded as CSV or printed (the print stylesheet keeps only this panel,
 * so "Enregistrer en PDF" in the print dialog gives a clean PDF).
 */
export function ClubPanel({ data, onClose }: { data: ClubDashboard; onClose: () => void }) {
  const { club } = data
  const expiring = (iso?: string) => !!iso && iso <= data.expiringBefore && iso >= new Date().toISOString().slice(0, 10)

  return (
    <section aria-labelledby="club-title" className="sh-club-report rounded-xl border border-line/15 bg-bg p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="club-title" className="font-display text-3xl font-bold">{club.name}</h2>
          <p className="text-sm text-muted">{[club.leagueName, club.country].filter(Boolean).join(', ')}</p>
        </div>
        <div className="sh-no-print flex flex-wrap gap-2">
          <button type="button" onClick={() => downloadCsv(clubReportCsv(data), reportFileName(club.name))}
            className="rounded-lg border border-line/25 px-3 py-1.5 text-sm font-semibold text-fg hover:border-line/50">
            Exporter en CSV
          </button>
          <button type="button" onClick={() => window.print()}
            className="rounded-lg border border-line/25 px-3 py-1.5 text-sm font-semibold text-fg hover:border-line/50">
            Imprimer ou PDF
          </button>
          <button type="button" onClick={onClose}
            className="rounded-lg border border-line/25 px-3 py-1.5 text-sm font-semibold text-muted hover:text-fg">
            Fermer le club
          </button>
        </div>
      </div>
      <p className="sh-print-only mt-1 text-xs">Rapport généré le {new Date().toLocaleDateString('fr-FR')} sur ScoutHub.</p>

      <div className="mt-5">
        <KpiGrid items={[
          { label: 'Valeur de l’effectif', value: money(club.squadValue) },
          { label: 'Rang en valeur', value: club.valueRank ? `${club.valueRank}e` : '–',
            note: club.leagueClubs ? `sur ${club.leagueClubs} clubs` : undefined },
          { label: 'Joueurs', value: club.players },
          { label: 'Âge moyen', value: num(club.averageAge, 1) },
          { label: 'Moins de 23 ans', value: club.under23 },
          { label: 'Fins de contrat', value: club.expiringContracts, note: `avant ${monthYear(data.expiringBefore)}` },
        ]} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
        <BarList caption="Joueurs par tranche d’âge"
          bars={data.ageBands.map((b) => ({ label: b.label, value: b.players, display: String(b.players),
            detail: `${b.label} : ${b.players} joueurs, ${money(b.marketValue)}` }))} />
        <BarList caption="Valeur par poste"
          bars={data.positions.map((p) => ({ label: positionsLabel(p.label), value: p.marketValue ?? 0,
            display: money(p.marketValue), detail: `${positionsLabel(p.label)} : ${p.players} joueurs, ${money(p.marketValue)}` }))} />
      </div>

      <h3 className="mt-8 font-display text-xl font-semibold">Effectif</h3>
      <div className="mt-3 overflow-x-auto rounded-xl border border-line/15 bg-surface">
        <table className="w-full min-w-[600px] text-sm">
          <thead>
            <tr className="border-b border-line/10 text-left text-muted">
              <th scope="col" className="px-3 py-2.5 font-medium">Joueur</th>
              <th scope="col" className="px-3 py-2.5 font-medium">Poste</th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">Âge</th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">Valeur</th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">Minutes</th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">Contrat</th>
            </tr>
          </thead>
          <tbody>
            {data.squad.map((p) => (
              <tr key={p.id} className="border-b border-line/5 last:border-0">
                <td className="px-3 py-2 font-semibold">{p.name}</td>
                <td className="px-3 py-2 text-muted">{positionLabel(p.position) ?? '–'}</td>
                <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">{p.age ?? '–'}</td>
                <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">{money(p.marketValue)}</td>
                <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">{num(p.minutes)}</td>
                <td className={cx('px-3 py-2 text-right tabular-nums whitespace-nowrap', expiring(p.contractExpiration) && 'font-semibold text-warn')}>
                  {monthYear(p.contractExpiration)}
                  {expiring(p.contractExpiration) && <span className="sr-only"> (fin de contrat proche)</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-muted">En orange (souligné à l’impression) : contrat qui se termine avant {monthYear(data.expiringBefore)}.</p>
    </section>
  )
}
