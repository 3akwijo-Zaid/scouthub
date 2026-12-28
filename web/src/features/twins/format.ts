const POSITIONS: Record<string, string> = {
  attack: 'Attaquant',
  midfield: 'Milieu',
  defender: 'Défenseur',
  goalkeeper: 'Gardien',
}

export function positionLabel(position?: string): string | undefined {
  if (!position) return undefined
  return POSITIONS[position.toLowerCase()] ?? position
}

/** 12 500 000 → "12,5 M€", 800 000 → "800 k€" */
export function money(value?: number): string | undefined {
  if (value == null) return undefined
  if (value >= 1_000_000) {
    const m = value / 1_000_000
    return `${m.toLocaleString('fr-FR', { maximumFractionDigits: m < 10 ? 1 : 0 })} M€`
  }
  return `${Math.round(value / 1000).toLocaleString('fr-FR')} k€`
}

export function decimal(value: number | undefined, digits = 2): string {
  if (value == null) return '–'
  return value.toLocaleString('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

export function ordinalPercentile(p: number): string {
  const n = Math.round(p)
  return n <= 1 ? `${n}er` : `${n}e`
}

/** "5× moins cher", "2× plus cher" or nothing when the values are close or unknown. */
export function valueVerdict(ratio?: number): { text: string; cheaper: boolean } | undefined {
  if (ratio == null || ratio <= 0) return undefined
  if (ratio <= 0.8) {
    const times = 1 / ratio
    return { text: times >= 1.95 ? `${Math.round(times)}× moins cher` : `${Math.round((1 - ratio) * 100)} % moins cher`, cheaper: true }
  }
  if (ratio >= 1.25) {
    return { text: ratio >= 1.95 ? `${Math.round(ratio)}× plus cher` : `${Math.round((ratio - 1) * 100)} % plus cher`, cheaper: false }
  }
  return undefined
}

const SUB_POSITIONS: Record<string, string> = {
  'centre-forward': 'Avant-centre',
  'second striker': 'Second attaquant',
  'left winger': 'Ailier gauche',
  'right winger': 'Ailier droit',
  'attacking midfield': 'Milieu offensif',
  'central midfield': 'Milieu central',
  'defensive midfield': 'Milieu défensif',
  'left midfield': 'Milieu gauche',
  'right midfield': 'Milieu droit',
  'centre-back': 'Défenseur central',
  'left-back': 'Latéral gauche',
  'right-back': 'Latéral droit',
  goalkeeper: 'Gardien',
}

/** Transfermarkt sub-position in French, falling back to the broad position. */
export function roleLabel(p: { position?: string; subPosition?: string }): string | undefined {
  if (p.subPosition) return SUB_POSITIONS[p.subPosition.toLowerCase()] ?? p.subPosition
  return positionLabel(p.position)
}

export function subtitle(p: { club?: string; age?: number; position?: string; subPosition?: string }): string {
  const parts = [roleLabel(p), p.club, p.age != null ? `${p.age} ans` : undefined]
  return parts.filter(Boolean).join(', ')
}

export function score(value: number, digits = 0): string {
  return value.toLocaleString('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}
