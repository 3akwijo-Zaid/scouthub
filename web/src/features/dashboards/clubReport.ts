import { positionLabel } from './format'
import type { ClubDashboard } from './types'

/**
 * Club report as CSV, laid out for Excel in French: semicolon separator, decimal comma,
 * UTF-8 with BOM so accents show correctly. First the club's numbers, then the squad.
 */
export function clubReportCsv(data: ClubDashboard, generatedAt = new Date()): string {
  const { club } = data
  const lines: string[][] = [
    ['Rapport club', club.name],
    ['Ligue', club.leagueName ?? club.league ?? ''],
    ['Pays', club.country ?? ''],
    ['Généré le', generatedAt.toLocaleDateString('fr-FR')],
    [],
    ['Indicateur', 'Valeur'],
    ['Valeur de l’effectif (€)', int(club.squadValue)],
    ['Rang en valeur', club.valueRank ? `${club.valueRank} sur ${club.leagueClubs}` : ''],
    ['Joueurs', String(club.players)],
    ['Âge moyen', dec(club.averageAge, 1)],
    ['Moins de 23 ans', String(club.under23)],
    [`Fins de contrat avant le ${new Date(data.expiringBefore).toLocaleDateString('fr-FR')}`, String(club.expiringContracts)],
    [],
    ['Tranche d’âge', 'Joueurs', 'Valeur (€)'],
    ...data.ageBands.map((b) => [b.label, String(b.players), int(b.marketValue)]),
    [],
    ['Joueur', 'Poste', 'Rôle', 'Âge', 'Valeur (€)', 'Minutes', 'Buts / 90', 'Passes décisives / 90', 'Fin de contrat'],
    ...data.squad.map((p) => [
      p.name,
      positionLabel(p.position) ?? '',
      p.subPosition ?? '',
      p.age != null ? String(p.age) : '',
      int(p.marketValue),
      p.minutes != null ? String(p.minutes) : '',
      dec(p.goalsP90, 2),
      dec(p.assistsP90, 2),
      p.contractExpiration ? new Date(p.contractExpiration).toLocaleDateString('fr-FR') : '',
    ]),
  ]
  return '\uFEFF' + lines.map((row) => row.map(cell).join(';')).join('\r\n') + '\r\n'
}

function cell(value: string): string {
  return /[";\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}

function int(value?: number): string {
  return value == null ? '' : String(Math.round(value))
}

function dec(value: number | undefined, digits: number): string {
  return value == null ? '' : value.toFixed(digits).replace('.', ',')
}

export function reportFileName(clubName: string): string {
  const slug = clubName.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return `rapport-${slug || 'club'}-${new Date().toISOString().slice(0, 10)}.csv`
}

export function downloadCsv(content: string, fileName: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
