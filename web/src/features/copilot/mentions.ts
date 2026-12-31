import { searchPlayers, type PlayerHit } from '@/features/players/api'
import { searchable } from '@/lib/format'

/**
 * Finds the players a Copilot question is about. Capitalised runs of one to three words
 * ("Mbappé", "Lamine Yamal") are looked up in the player index; a hit counts only when the
 * player's name contains the run — or the question contains his whole name — so "Donne-moi"
 * or "Le club" never match. Capped at three players.
 */
export async function mentionedPlayers(
  question: string,
  search: (q: string) => Promise<PlayerHit[]> = searchPlayers,
): Promise<PlayerHit[]> {
  const found = new Map<number, PlayerHit>()
  for (const raw of nameCandidates(question).slice(0, 5)) {
    let hits: PlayerHit[]
    try {
      hits = await search(raw)
    } catch {
      continue
    }
    const cn = searchable(raw)
    const hit = hits.find((h) => {
      const name = searchable(h.name)
      return name.includes(cn) || cn.includes(name)
    })
    if (hit && !found.has(hit.id)) found.set(hit.id, hit)
    if (found.size >= 3) break
  }
  return [...found.values()].slice(0, 3)
}

const STOP = new Set([
  'le', 'la', 'les', 'des', 'du', 'de', 'd', 'un', 'une', 'et', 'ou', 'en', 'au', 'aux', 'ce', 'cet', 'cette', 'ces',
  'son', 'sa', 'ses', 'qui', 'que', 'quoi', 'dont', 'est', 'sont', 'a', 'sur', 'sous', 'pour', 'par', 'avec',
  'sans', 'plus', 'moins', 'tres', 'bien', 'mal', 'aussi', 'surtout', 'souvent', 'toujours', 'jamais', 'encore',
  'deja', 'je', 'tu', 'il', 'elle', 'on', 'nous', 'vous', 'ils', 'elles', 'moi', 'toi', 'lui', 'mon', 'ton',
  'notre', 'votre', 'leur', 'leurs', 'donne', 'donner', 'montre', 'montrez', 'parle', 'parlez', 'compare',
  'comparer', 'liste', 'listez', 'cite', 'citez', 'explique', 'expliquez', 'decris', 'decrivez', 'raconte',
  'raconter', 'resume', 'resumer', 'quel', 'quelle', 'quels', 'quelles', 'comment', 'pourquoi', 'combien',
  'match', 'matchs', 'jeu', 'joueur', 'joueurs', 'equipe', 'equipes', 'club', 'clubs', 'saison', 'carriere',
  'profil', 'notes', 'rapport', 'rapports', 'point', 'points', 'force', 'forces', 'limite', 'limites',
])

/** Capitalised runs of one to three words, longest first, without sentence starters. */
export function nameCandidates(text: string): string[] {
  // a name word: capital, letters, then 'x / -x chunks that start uppercase (Donne-moi stays "Donne")
  const word = String.raw`\p{Lu}\p{L}*(?:['’\-]\p{Lu}\p{L}*)*`
  const re = new RegExp(String.raw`(?<![\p{L}\p{N}])(${word}(?:[ \t]+${word}){0,2})`, 'gu')
  const out: string[] = []
  const seen = new Set<string>()
  for (const m of text.matchAll(re)) {
    // "Compare Mbappé" is one run: drop leading stopwords until a name is left
    const words = m[1].split(/[ \t]+/)
    while (words.length > 1 && STOP.has(searchable(words[0]))) words.shift()
    const raw = words.join(' ')
    const norm = searchable(raw)
    if (norm.length < 3 || STOP.has(norm) || seen.has(norm)) continue
    seen.add(norm)
    out.push(raw)
  }
  return out.sort((a, b) => b.length - a.length)
}
