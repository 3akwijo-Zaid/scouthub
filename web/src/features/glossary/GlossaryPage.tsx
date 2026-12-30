import { useMemo, useState } from 'react'
import { GLOSSARY, type GlossaryEntry } from '@/lib/glossary'
import { PageHeader, Section, cx } from '@/ui'

const GROUPS: GlossaryEntry['group'][] = ['Statistiques', 'Valeur et contrat', 'Méthode']

/** Every number and idea of ScoutHub, in plain French. */
export function GlossaryPage() {
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState<GlossaryEntry['group'] | 'Tout'>('Tout')
  const entries = useMemo(() => {
    const q = query.trim().toLowerCase()
    return GLOSSARY.filter((g) => (group === 'Tout' || g.group === group)
      && (!q || `${g.label} ${g.short} ${g.definition}`.toLowerCase().includes(q)))
  }, [query, group])

  return (
    <>
      <PageHeader title="Glossaire" lead="Ce que veulent dire les chiffres, les percentiles et les méthodes de ScoutHub — en français simple." />
      <div className="mb-6 flex flex-wrap items-end gap-3">
        <label className="min-w-[14rem] flex-1">
          <span className="sr-only">Chercher un terme</span>
          <input type="search" className="sh-input" placeholder="Chercher un terme (xG, percentile, twin…)" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Catégorie">
          {(['Tout', ...GROUPS] as const).map((g) => (
            <button key={g} type="button" aria-pressed={group === g} onClick={() => setGroup(g)}
              className={cx('h-10 rounded-full px-4 text-note font-semibold transition-colors', group === g ? 'bg-action text-bg' : 'bg-mist text-fg hover:bg-raised')}>{g}</button>
          ))}
        </div>
      </div>
      {entries.length === 0 ? (
        <p className="text-muted">Aucun terme ne correspond à « {query} ».</p>
      ) : (
        <div className="grid gap-8">
          {GROUPS.map((g) => {
            const list = entries.filter((e) => e.group === g)
            if (list.length === 0) return null
            return (
              <Section key={g} title={g}>
                <dl className="grid gap-4 md:grid-cols-2">
                  {list.map((e) => (
                    <div key={e.key} id={e.key} className="rounded-panel bg-mist p-4">
                      <dt className="font-display text-lg font-bold text-fg">{e.label}</dt>
                      <dd className="mt-1 text-note text-accent">{e.short}</dd>
                      <dd className="mt-2 text-sm leading-relaxed text-fg/90">{e.definition}</dd>
                      {e.formula && <dd className="mt-2 inline-block rounded bg-bg px-2 py-1 font-mono text-note text-muted">{e.formula}</dd>}
                    </div>
                  ))}
                </dl>
              </Section>
            )
          })}
        </div>
      )}
    </>
  )
}
