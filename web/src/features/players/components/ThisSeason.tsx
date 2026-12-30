import type { PlayerSeasons } from '@/features/talents/api'
import { num } from '@/lib/format'
import { Section, StatRow } from '@/ui'

/** What he has done since August, and where. Nothing while no season is loaded. */
export function ThisSeason({ data, goalkeeper }: { data: PlayerSeasons | null; goalkeeper: boolean }) {
  if (!data?.currentSeason) return null
  const label = data.currentSeason.replace('-', '–')
  const now = data.seasons.find((s) => s.season === data.currentSeason)
  if (!now) {
    return <Section id="saison" title={`Saison ${label}`} className="mt-12"><p className="text-muted">Il n’a pas joué dans les cinq grands championnats cette saison. Le reste de la fiche décrit sa dernière saison connue.</p></Section>
  }
  return (
    <Section id="saison" title={`Saison ${label}`} className="mt-12">
      <StatRow items={[
        { label: 'Matchs', value: num(now.matches), note: now.starts != null && `${num(now.starts)} comme titulaire` },
        { label: 'Minutes', value: num(now.minutes) },
        ...(goalkeeper ? [] : [
          { label: 'Buts', value: num(now.goals), note: now.xg != null && `${num(now.xg, 1)} xG` },
          { label: 'Passes décisives', value: num(now.assists) },
          { label: 'Tirs', value: num(now.shots) },
          { label: 'Tacles gagnés', value: num(now.tacklesWon) },
          { label: 'Interceptions', value: num(now.interceptions) },
        ]),
      ]} />
    </Section>
  )
}
