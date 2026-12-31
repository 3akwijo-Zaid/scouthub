/** One wording for numbers, roles and leagues across the app (vocabulary: docs/web-design.md). */

const n = (value: number, max = 0, min = 0) => value.toLocaleString('fr-FR', { maximumFractionDigits: max, minimumFractionDigits: min })

/** 5 359 500 000 → "5,36 Md€", 12 500 000 → "12,5 M€", 800 000 → "800 k€" */
export function money(value?: number | null): string {
  if (value == null || !Number.isFinite(value)) return '–'
  if (value >= 1e9) return `${n(value / 1e9, 2)} Md€`
  if (value >= 1e6) return `${n(value / 1e6, value < 1e7 ? 1 : 0)} M€`
  return `${n(Math.round(value / 1000))} k€`
}

export function num(value?: number | null, digits = 0): string {
  return value == null || !Number.isFinite(value) ? '–' : n(value, digits, digits)
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${n(count)} ${count < 2 ? one : many}`
}

export function monthYear(iso?: string | null): string {
  if (!iso) return '–'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '–' : d.toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' })
}

export function day(iso?: string | null): string {
  if (!iso) return '–'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '–' : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
}

/** "il y a 5 min", "hier", then the date. */
export function ago(iso: string, now = Date.now()): string {
  const minutes = Math.round((now - new Date(iso).getTime()) / 60000)
  if (minutes < 1) return 'à l’instant'
  if (minutes < 60) return `il y a ${minutes} min`
  if (minutes < 24 * 60) return `il y a ${Math.round(minutes / 60)} h`
  if (minutes < 48 * 60) return 'hier'
  return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
}

const LEAGUES: Record<string, string> = {
  FR1: 'Ligue 1', ES1: 'LaLiga', GB1: 'Premier League', IT1: 'Serie A', L1: 'Bundesliga',
  PO1: 'Liga Portugal', NL1: 'Eredivisie', BE1: 'Pro League', TR1: 'Süper Lig',
}

export function leagueLabel(code?: string | null): string {
  return code ? LEAGUES[code.toUpperCase()] ?? code : ''
}

const POSITIONS: Record<string, [one: string, many: string]> = {
  attack: ['Attaquant', 'Attaquants'],
  midfield: ['Milieu', 'Milieux'],
  defender: ['Défenseur', 'Défenseurs'],
  goalkeeper: ['Gardien', 'Gardiens'],
}

const ROLES: Record<string, string> = {
  'centre-back': 'Défenseur central',
  'left-back': 'Latéral gauche',
  'right-back': 'Latéral droit',
  'defensive midfield': 'Milieu défensif',
  'central midfield': 'Milieu central',
  'attacking midfield': 'Milieu offensif',
  'left midfield': 'Milieu gauche',
  'right midfield': 'Milieu droit',
  'left winger': 'Ailier gauche',
  'right winger': 'Ailier droit',
  'centre-forward': 'Avant-centre',
  'second striker': 'Second attaquant',
}

/** Transfermarkt position or detailed role in French; unknown values are shown as received. */
export function roleLabel(value?: string | null): string {
  if (!value) return ''
  const key = value.toLowerCase()
  return ROLES[key] ?? POSITIONS[key]?.[0] ?? value
}

export function positionsLabel(value: string): string {
  return POSITIONS[value.toLowerCase()]?.[1] ?? value
}

/** "Avant-centre, FC Alnoria, 23 ans" */
export function playerLine(p: { position?: string | null; subPosition?: string | null; club?: string | null; age?: number | null }): string {
  return [roleLabel(p.subPosition ?? p.position), p.club, p.age != null ? `${p.age} ans` : null].filter(Boolean).join(', ')
}

/** For a label in the middle of a sentence: "Buts" → "buts", "xG" stays "xG". */
export function inline(label: string): string {
  return /^\p{Lu}\p{Ll}/u.test(label) ? label[0].toLocaleLowerCase('fr') + label.slice(1) : label
}

/** Lower case without accents, for searching. */
export function searchable(value: string): string {
  return value.toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
}

const CLUBS: Record<string, string> = {
  'Società Sportiva Lazio S.p.A.': 'Lazio', 'Associazione Sportiva Roma': 'Roma', 'Bologna Football Club 1909': 'Bologna', 'Inter Milan': 'Inter',
  'Olympique Lyon': 'Lyon', 'Olympique Marseille': 'Marseille', 'Paris Saint-Germain': 'PSG', 'Borussia Mönchengladbach': 'Gladbach', 'Borussia Dortmund': 'Dortmund',
  'Bayern Munich': 'Bayern', 'Bayer 04 Leverkusen': 'Leverkusen', 'Eintracht Frankfurt': 'Francfort', 'Atlético de Madrid': 'Atlético', 'Athletic Bilbao': 'Bilbao',
  'Real Betis Balompié': 'Betis', 'RCD Espanyol Barcelona': 'Espanyol', 'Deportivo de La Coruña': 'La Corogne', 'Stade Brestois 29': 'Brest', 'Stade Rennais FC': 'Rennes',
  'RC Strasbourg Alsace': 'Strasbourg', 'Brighton & Hove Albion': 'Brighton', 'Tottenham Hotspur': 'Tottenham', 'Newcastle United': 'Newcastle', 'Paris FC': 'Paris FC',
  'TSG 1899 Hoffenheim': 'Hoffenheim', 'LOSC Lille': 'Lille', 'ESTAC Troyes': 'Troyes', 'Hamburger SV': 'Hambourg', 'AC Milan': 'Milan', 'AS Monaco': 'Monaco',
}

/** The name people say: "Arsenal FC" → "Arsenal", "Società Sportiva Lazio S.p.A." → "Lazio". */
export function clubLabel(name?: string | null): string {
  if (!name) return ''
  return CLUBS[name] ?? name.replace(/^(1\. ?FC|1\. ?FSV|AFC|FC|SC|SV|SSC|ACF|AC|AS|US|UC|CA|RC|OGC|AJ|VfB|VfL|RB) /, '').replace(/ (FC|CF|AFC|UD|SCO|AC|BC|CFC|Calcio|1907|1913|04|05|07)( 1913)?$/, '').replace(/ Calcio$/, '')
}
