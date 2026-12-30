import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CompareButton } from '@/features/compare/CompareButton'
import { useCompare } from '@/lib/compare'
import { downloadCsv, slugify } from '@/lib/csv'
import { day, leagueLabel, money, num, playerLine, roleLabel } from '@/lib/format'
import { useSaved } from '@/lib/saved'
import {
  Button, ButtonLink, Delta, EmptyState, ErrorState, Icon, LoadingRows, PageHeader, PlayerName,
  TabPanel, Tabs, Tag, cx, showToast,
} from '@/ui'
import { AlertList } from './AlertList'
import { ElevenBoard } from './ElevenBoard'
import { SquadBoard } from './SquadBoard'
import type { PipelinePriority, PipelineStatus, WatchItem, WatchPatch } from './api'
import { ShortlistButton } from './ShortlistButton'
import { useShortlist } from './store'

const THRESHOLDS = [5, 10, 15, 20, 30, 50]
type Tab = 'joueurs' | 'alertes' | 'pipeline'

export const STATUSES: { value: PipelineStatus; label: string; short: string; hint: string }[] = [
  { value: 'TO_WATCH', label: 'À surveiller', short: 'À surveiller', hint: 'Repéré, rien n’a encore été engagé.' },
  { value: 'CONTACTED', label: 'Contacté', short: 'Contacté', hint: 'Premier échange avec le joueur ou son club.' },
  { value: 'NEGOTIATING', label: 'En négociation', short: 'Négociation', hint: 'Discussion sur le montant ou le contrat.' },
  { value: 'SIGNED', label: 'Signé', short: 'Signé', hint: 'Accord conclu.' },
  { value: 'DISMISSED', label: 'Écarté', short: 'Écarté', hint: 'Ne correspond plus au besoin.' },
]
const PRIORITIES: { value: PipelinePriority; label: string }[] = [
  { value: 'HIGH', label: 'Haute' },
  { value: 'MEDIUM', label: 'Moyenne' },
  { value: 'LOW', label: 'Basse' },
]
const statusMeta = new Map(STATUSES.map((s) => [s.value, s]))
const priorityOrder: Record<PipelinePriority, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 }

export function ShortlistPage() {
  const [params, setParams] = useSearchParams()
  const tab: Tab = params.get('vue') === 'alertes' ? 'alertes' : params.get('vue') === 'pipeline' ? 'pipeline' : 'joueurs'
  const s = useShortlist()
  const { load, loadAlerts } = s

  useEffect(() => { void load(); void loadAlerts() }, [load, loadAlerts])

  const setVue = (v: Tab) => setParams(v === 'joueurs' ? {} : { vue: v }, { replace: true })

  return (
    <>
      <PageHeader title="Suivre votre shortlist"
        lead="Les joueurs que vous gardez à l’œil, leur avancement dans le pipeline et les alertes de valeur ou de rendement."
        actions={<ButtonLink to="/players" variant="secondary">Chercher un joueur</ButtonLink>} />

      <Tabs id="shortlist" label="Shortlist" value={tab} onChange={(v) => setVue(v as Tab)}
        options={[
          { value: 'joueurs', label: `Joueurs (${s.items.length})` },
          { value: 'pipeline', label: 'Pipeline' },
          { value: 'alertes', label: s.unread ? `Alertes (${s.unread} non lue${s.unread > 1 ? 's' : ''})` : 'Alertes' },
        ]} />

      <TabPanel id="shortlist" value={tab} className="pt-6">
        {tab === 'joueurs' && <Players />}
        {tab === 'pipeline' && <Pipeline />}
        {tab === 'alertes' && <Alerts />}
      </TabPanel>
    </>
  )
}

function useShortlistTools(items: WatchItem[]) {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const status = params.get('statut') ?? ''
  const priority = params.get('priorite') ?? ''
  const tag = params.get('tag') ?? ''
  const sort = params.get('tri') ?? 'priority'
  const group = params.get('grouper') === 'statut'

  const set = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) { if (v) next.set(k, v); else next.delete(k) }
    if (!next.get('vue')) next.delete('vue')
    setParams(next, { replace: true })
  }
  const tags = useMemo(() => [...new Set(items.flatMap((i) => i.tags ?? []))].sort((a, b) => a.localeCompare(b, 'fr')), [items])
  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase()
    const list = items.filter((i) => {
      if (term && !`${i.name} ${i.club ?? ''} ${i.league ?? ''} ${roleLabel(i.position)} ${(i.tags ?? []).join(' ')}`.toLowerCase().includes(term)) return false
      if (status && (i.status ?? 'TO_WATCH') !== status) return false
      if (priority && (i.priority ?? 'MEDIUM') !== priority) return false
      if (tag && !(i.tags ?? []).includes(tag)) return false
      return true
    })
    const cmp: Record<string, (a: WatchItem, b: WatchItem) => number> = {
      priority: (a, b) => priorityOrder[a.priority ?? 'MEDIUM'] - priorityOrder[b.priority ?? 'MEDIUM'],
      value: (a, b) => (b.marketValue ?? 0) - (a.marketValue ?? 0),
      age: (a, b) => (a.age ?? 99) - (b.age ?? 99),
      change: (a, b) => (b.valueChangePct ?? 0) - (a.valueChangePct ?? 0),
      form: (a, b) => (b.form ?? 0) - (a.form ?? 0),
      name: (a, b) => a.name.localeCompare(b.name, 'fr'),
      recent: (a, b) => (b.statusChangedAt ?? b.followedAt).localeCompare(a.statusChangedAt ?? a.followedAt),
      contract: (a, b) => (a.contractExpiration ?? '9999').localeCompare(b.contractExpiration ?? '9999'),
    }
    return [...list].sort((a, b) => (cmp[sort] ?? cmp.priority)(a, b) || a.name.localeCompare(b.name, 'fr'))
  }, [items, q, status, priority, tag, sort])
  const active = [q.trim(), status, priority, tag].filter(Boolean).length
  const reset = () => set({ q: null, statut: null, priorite: null, tag: null, tri: null, grouper: null })
  return { q, status, priority, tag, sort, group, tags, filtered, active, set, reset, params }
}

function Players() {
  const { items, status, error, load, setThreshold, updateWatch } = useShortlist()
  const tools = useShortlistTools(items)
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [board, setBoard] = useState<'cibles' | 'club'>('cibles')
  const saved = useSaved((s) => s.items)
  const saveView = useSaved((s) => s.save)
  const removeSaved = useSaved((s) => s.remove)
  const addCompare = useCompare((s) => s.add)

  useEffect(() => { setSelected(new Set()) }, [items.length])

  if (status === 'error') return <ErrorState onRetry={() => void load()}>La shortlist n’a pas pu être chargée. {error}</ErrorState>
  if (status !== 'ready') return <LoadingRows label="Chargement de la shortlist" />
  if (items.length === 0) {
    return (
      <>
        <EmptyState title="Personne dans la shortlist" action={<ButtonLink to="/players">Chercher un joueur</ButtonLink>}>
          Ajoutez un joueur avec le bouton en forme de maillot, dans la recherche ou sur sa fiche. En attendant, regardez à qui il manque quelqu’un.
        </EmptyState>
        <section aria-labelledby="onze-titre" className="-mx-4 mt-14 sm:-mx-8 lg:-mx-10">
          <h2 id="onze-titre" className="sr-only">Le onze d’un club</h2>
          <SquadBoard items={items} />
        </section>
      </>
    )
  }

  const { filtered } = tools
  const toggle = (id: number) => setSelected((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const allShownSelected = filtered.length > 0 && filtered.every((i) => selected.has(i.playerId))
  const toggleAll = () => setSelected(allShownSelected ? new Set() : new Set(filtered.map((i) => i.playerId)))

  const bulk = async (patch: WatchPatch) => {
    const ids = [...selected]
    if (ids.length === 0) return
    await Promise.all(ids.map((id) => updateWatch(id, patch)))
    showToast(`${ids.length} ${ids.length > 1 ? 'cibles mises à jour' : 'cible mise à jour'}.`)
    if (patch.status || patch.priority) setSelected(new Set())
  }

  const exportCsv = () => {
    if (filtered.length === 0) { showToast('Aucune cible à exporter.'); return }
    downloadCsv(`shortlist-${slugify(tools.params.toString() || 'toutes')}.csv`, [
      { key: 'name', label: 'Joueur' }, { key: 'role', label: 'Poste' }, { key: 'club', label: 'Club' }, { key: 'league', label: 'Championnat' },
      { key: 'age', label: 'Âge' }, { key: 'value', label: 'Valeur (€)' }, { key: 'change', label: 'Évolution (%)' },
      { key: 'form', label: 'Buts + passes / 90' }, { key: 'status', label: 'Statut' }, { key: 'priority', label: 'Priorité' },
      { key: 'tags', label: 'Tags' }, { key: 'note', label: 'Note' }, { key: 'contract', label: 'Fin de contrat' }, { key: 'threshold', label: 'Seuil (%)' }, { key: 'since', label: 'Ajouté le' },
    ], filtered.map((w) => ({
      name: w.name, role: roleLabel(w.position), club: w.club ?? '', league: leagueLabel(w.league), age: w.age ?? '',
      value: w.marketValue ?? '', change: w.valueChangePct != null ? Math.round(w.valueChangePct * 10) / 10 : '',
      form: w.form ?? '', status: statusMeta.get(w.status ?? 'TO_WATCH')?.label ?? '', priority: PRIORITIES.find((p) => p.value === (w.priority ?? 'MEDIUM'))?.label ?? '',
      tags: (w.tags ?? []).join(', '), note: w.note ?? '', contract: w.contractExpiration ?? '', threshold: w.valueThresholdPct, since: w.followedAt,
    })))
    showToast('Shortlist exportée en CSV.')
  }

  const path = `/shortlist${tools.params.size ? `?${tools.params}` : ''}`
  const myViews = saved.filter((s) => s.kind === 'shortlist')
  const isSaved = myViews.some((v) => v.path === path)

  const groups = tools.group
    ? [...STATUSES.map((s) => ({ key: s.value as string | null, label: s.label, items: filtered.filter((i) => (i.status ?? 'TO_WATCH') === s.value) })), { key: null, label: 'Sans statut', items: [] }].filter((g) => g.items.length > 0)
    : [{ key: null, label: '', items: filtered }]

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end gap-2">
        <label className="min-w-[12rem] flex-1">
          <span className="sr-only">Chercher dans la shortlist</span>
          <input type="search" className="sh-input !h-10" placeholder="Nom, club, tag, poste…" value={tools.q} onChange={(e) => tools.set({ q: e.target.value || null })} />
        </label>
        <select aria-label="Filtrer par statut" className="sh-input !h-10 !w-auto" value={tools.status} onChange={(e) => tools.set({ statut: e.target.value || null })}>
          <option value="">Tous les statuts</option>
          {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
        <select aria-label="Filtrer par priorité" className="sh-input !h-10 !w-auto" value={tools.priority} onChange={(e) => tools.set({ priorite: e.target.value || null })}>
          <option value="">Toutes priorités</option>
          {PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
        </select>
        {tools.tags.length > 0 && (
          <select aria-label="Filtrer par tag" className="sh-input !h-10 !w-auto" value={tools.tag} onChange={(e) => tools.set({ tag: e.target.value || null })}>
            <option value="">Tous les tags</option>
            {tools.tags.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        )}
        <select aria-label="Trier la shortlist" className="sh-input !h-10 !w-auto" value={tools.sort} onChange={(e) => tools.set({ tri: e.target.value === 'priority' ? null : e.target.value })}>
          <option value="priority">Priorité</option>
          <option value="value">Valeur</option>
          <option value="age">Âge</option>
          <option value="change">Évolution</option>
          <option value="form">Forme</option>
          <option value="contract">Contrat le plus proche</option>
          <option value="recent">Dernier changement</option>
          <option value="name">Nom</option>
        </select>
        <Button variant="secondary" size="sm" aria-pressed={tools.group} onClick={() => tools.set({ grouper: tools.group ? null : 'statut' })}>Grouper par statut</Button>
        <Button variant="secondary" size="sm" onClick={exportCsv}><Icon name="download" className="h-4 w-4" />CSV</Button>
        <Button variant="secondary" size="sm" disabled={isSaved} onClick={() => { saveView({ kind: 'shortlist', label: `Shortlist · ${filtered.length} cibles${tools.active ? ' (filtrée)' : ''}`, path }); showToast('Vue de shortlist enregistrée.') }}>{isSaved ? 'Vue enregistrée' : 'Enregistrer la vue'}</Button>
      </div>

      {(tools.active > 0 || myViews.length > 0) && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {tools.active > 0 && <button type="button" onClick={tools.reset} className="sh-link text-note">Effacer les filtres ({tools.active})</button>}
          {myViews.map((v) => (
            <span key={v.id} className={cx('inline-flex items-center gap-1 rounded-full py-1 pl-3 pr-1 text-note', v.path === path ? 'bg-accent text-bg' : 'bg-mist text-fg')}>
              <Link to={v.path} className="hover:underline">{v.label}</Link>
              <button type="button" aria-label={`Supprimer ${v.label}`} onClick={() => removeSaved(v.id)} className="grid h-5 w-5 place-items-center rounded-full hover:bg-bg/30"><Icon name="close" className="h-3 w-3" /></button>
            </span>
          ))}
        </div>
      )}

      {selected.size > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl border border-accent/40 bg-mist p-3" role="region" aria-label="Actions sur la sélection">
          <span className="mr-1 text-note font-semibold">{selected.size} sélectionné{selected.size > 1 ? 's' : ''}</span>
          <select aria-label="Changer le statut de la sélection" className="sh-input !h-9 !w-auto !text-note" defaultValue="" onChange={(e) => { if (e.target.value) void bulk({ status: e.target.value as PipelineStatus }); e.target.value = '' }}>
            <option value="">Statut…</option>
            {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
          <select aria-label="Changer la priorité de la sélection" className="sh-input !h-9 !w-auto !text-note" defaultValue="" onChange={(e) => { if (e.target.value) void bulk({ priority: e.target.value as PipelinePriority }); e.target.value = '' }}>
            <option value="">Priorité…</option>
            {PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
          <Button size="sm" variant="secondary" onClick={() => {
            const chosen = items.filter((i) => selected.has(i.playerId)).slice(0, 4)
            chosen.forEach((i) => addCompare({ id: i.playerId, name: i.name }))
            showToast(chosen.length > 1 ? `${chosen.length} joueurs envoyés au comparateur.` : 'Joueur envoyé au comparateur.')
          }}>Comparer</Button>
          <Button size="sm" variant="danger" onClick={() => { const ids = [...selected]; setSelected(new Set()); void Promise.all(ids.map((id) => useShortlist.getState().toggle({ id, name: items.find((i) => i.playerId === id)?.name ?? '' }))) }}>Retirer</Button>
          <button type="button" className="sh-link text-note" onClick={() => setSelected(new Set())}>Annuler</button>
        </div>
      )}

      {items.length > 0 && (
        <section aria-labelledby="onze-titre" className="-mx-4 mb-14 sm:-mx-8 lg:-mx-10">
          <h2 id="onze-titre" className="sr-only">Onze de départ</h2>
          <div role="radiogroup" aria-label="Qui est sur le terrain" className="relative z-10 mb-4 flex flex-wrap gap-x-7 px-4 sm:px-8 lg:px-10">
            {([['cibles', 'Mes cibles'], ['club', 'Dans un club']] as const).map(([v, label]) => (
              <button key={v} type="button" role="radio" aria-checked={board === v} onClick={() => setBoard(v)}
                className={cx('sh-stretch font-display text-2xl font-black tracking-[-0.03em] sm:text-3xl', board === v ? 'is-on text-accent' : 'text-muted hover:text-fg')}>{label}</button>
            ))}
          </div>
          {board === 'club' ? <SquadBoard items={items} /> : <ElevenBoard items={items} />}
        </section>
      )}

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-note text-muted">
          <input type="checkbox" checked={allShownSelected} onChange={toggleAll} aria-label="Tout sélectionner" className="h-4 w-4 accent-[rgb(var(--sh-accent))]" />
          {filtered.length} cible{filtered.length > 1 ? 's' : ''}{tools.active > 0 ? ` sur ${items.length}` : ''}
        </label>
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="Aucune cible ne correspond" action={<Button variant="secondary" onClick={tools.reset}>Effacer les filtres</Button>}>
          Essayez un autre statut, une autre priorité ou un autre tag.
        </EmptyState>
      ) : (
        <div className="grid gap-8">
          {groups.map((g) => (
            <section key={g.label || 'all'} aria-label={g.label || 'Cibles'}>
              {g.label && <h2 className="mb-2 text-section">{g.label} <span className="text-note font-normal text-muted">({g.items.length})</span></h2>}
              <ul className="grid gap-3">
                {g.items.map((w) => (
                  <li key={w.playerId}>
                    <WatchRow item={w} selected={selected.has(w.playerId)} onSelect={() => toggle(w.playerId)}
                      onThreshold={(pct) => void setThreshold(w.playerId, pct)}
                      onPatch={(patch) => void updateWatch(w.playerId, patch)} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  )
}

function WatchRow({ item: w, selected, onSelect, onThreshold, onPatch }: {
  item: WatchItem
  selected: boolean
  onSelect: () => void
  onThreshold: (pct: number) => void
  onPatch: (patch: WatchPatch) => void
}) {
  const [tagDraft, setTagDraft] = useState('')
  const [noteOpen, setNoteOpen] = useState(false)
  const [noteDraft, setNoteDraft] = useState(w.note ?? '')
  useEffect(() => { setNoteDraft(w.note ?? '') }, [w.note])
  const status = w.status ?? 'TO_WATCH'
  const priority = w.priority ?? 'MEDIUM'
  const tags = w.tags ?? []
  const meta = statusMeta.get(status)

  const addTag = () => {
    const t = tagDraft.trim().slice(0, 30)
    if (!t || tags.includes(t) || tags.length >= 8) { setTagDraft(''); return }
    onPatch({ tags: [...tags, t] })
    setTagDraft('')
  }

  return (
    <article className={cx('rounded-panel border p-4 transition-colors', selected ? 'border-accent/60 bg-mist' : 'border-line/20 bg-surface')}>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_auto_auto_auto] lg:items-start">
        <div className="flex min-w-0 items-start gap-3">
          <input type="checkbox" checked={selected} onChange={onSelect} aria-label={`Sélectionner ${w.name}`} className="mt-1.5 h-4 w-4 shrink-0 accent-[rgb(var(--sh-accent))]" />
          <div className="min-w-0 flex-1">
            <PlayerName id={w.playerId} name={w.name} to={`/players/${w.playerId}`} line={playerLine(w)} />
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-note text-muted">
              <span>{money(w.marketValue)}</span>
              <span><Delta pct={w.valueChangePct} /> depuis l’ajout</span>
              <span>Forme {num(w.form, 2)}</span>
              {w.contractExpiration && <span>Contrat {day(w.contractExpiration)}</span>}
            </div>
          </div>
        </div>

        <div className="grid gap-2 sm:grid-cols-2 lg:w-[19rem]">
          <label className="grid gap-1 text-note text-muted">
            Statut
            <select aria-label={`Statut de ${w.name}`} className="sh-input !h-9 !w-full !text-note" value={status} onChange={(e) => onPatch({ status: e.target.value as PipelineStatus })}>
              {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-note text-muted">
            Priorité
            <select aria-label={`Priorité de ${w.name}`} className="sh-input !h-9 !w-full !text-note" value={priority} onChange={(e) => onPatch({ priority: e.target.value as PipelinePriority })}>
              {PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-note text-muted sm:col-span-2">
            Alerte de valeur
            <select aria-label={`Seuil d’alerte pour ${w.name}`} className="sh-input !h-9 !w-full !text-note" value={w.valueThresholdPct} onChange={(e) => onThreshold(Number(e.target.value))}>
              {[...new Set([...THRESHOLDS, w.valueThresholdPct])].sort((a, b) => a - b).map((t) => <option key={t} value={t}>dès {t} %</option>)}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-start gap-1 lg:justify-end">
          <CompareButton compact player={{ id: w.playerId, name: w.name }} />
          <ShortlistButton compact player={{ id: w.playerId, name: w.name }} />
          <button type="button" onClick={() => setNoteOpen((o) => !o)} aria-expanded={noteOpen}
            className={cx('inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-note font-semibold', w.note ? 'bg-mist text-fg' : 'text-muted hover:bg-mist hover:text-fg')}>
            <Icon name="book" className="h-4 w-4" />Note
          </button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-line/15 pt-3">
        <span className={cx('mr-1 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-note font-semibold',
          status === 'SIGNED' ? 'bg-up/20 text-up' : status === 'DISMISSED' ? 'bg-line/25 text-muted' : status === 'NEGOTIATING' ? 'bg-warn/20 text-warn' : status === 'CONTACTED' ? 'bg-blue/25 text-sky' : 'bg-mist text-fg')}>
          <span aria-hidden="true">{status === 'SIGNED' ? '✓' : status === 'DISMISSED' ? '✕' : status === 'NEGOTIATING' ? '◆' : status === 'CONTACTED' ? '●' : '○'}</span>
          {meta?.label}
        </span>
        {tags.map((t) => (
          <span key={t} className="inline-flex items-center gap-1 rounded-full bg-raised py-1 pl-2.5 pr-1 text-note">
            {t}
            <button type="button" aria-label={`Retirer le tag ${t}`} onClick={() => onPatch({ tags: tags.filter((x) => x !== t) })} className="grid h-4 w-4 place-items-center rounded-full text-muted hover:text-fg"><Icon name="close" className="h-3 w-3" /></button>
          </span>
        ))}
        {tags.length < 8 && (
          <input value={tagDraft} onChange={(e) => setTagDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTag() } }}
            onBlur={addTag} aria-label={`Ajouter un tag à ${w.name}`} placeholder="+ tag" maxLength={30}
            className="h-8 w-24 rounded-full border border-dashed border-line/40 bg-transparent px-3 text-note outline-none placeholder:text-muted focus:border-accent" />
        )}
        {meta && <span className="ml-auto hidden text-note text-muted xl:inline">{meta.hint}</span>}
      </div>

      {noteOpen && (
        <div className="mt-3 rounded-xl bg-mist p-3">
          <label className="grid gap-2 text-note text-muted">
            Note de suivi pour {w.name}
            <textarea className="sh-input min-h-20 !text-sm" maxLength={2000} value={noteDraft} onChange={(e) => setNoteDraft(e.target.value)} placeholder="Prochaine étape, contact, montant évoqué…" />
          </label>
          <div className="mt-2 flex items-center gap-2">
            <Button size="sm" onClick={() => { onPatch({ note: noteDraft.trim() || '' }); setNoteOpen(false); showToast('Note enregistrée.') }}>Enregistrer la note</Button>
            <Button size="sm" variant="ghost" onClick={() => { setNoteDraft(w.note ?? ''); setNoteOpen(false) }}>Annuler</Button>
            <span className="ml-auto text-note text-muted">{noteDraft.length}/2000</span>
          </div>
        </div>
      )}
      {!noteOpen && w.note && <p className="mt-3 whitespace-pre-line rounded-xl bg-mist px-3 py-2 text-note text-fg/90">{w.note}</p>}
    </article>
  )
}

function Pipeline() {
  const { items, updateWatch } = useShortlist()
  const [dragId, setDragId] = useState<number | null>(null)
  const tools = useShortlistTools(items)
  const [over, setOver] = useState<PipelineStatus | null>(null)
  if (items.length === 0) {
    return <EmptyState title="Pipeline vide" action={<ButtonLink to="/players">Chercher un joueur</ButtonLink>}>Ajoutez des cibles à votre shortlist pour suivre leur avancement.</EmptyState>
  }
  const move = (id: number, status: PipelineStatus) => {
    const item = items.find((i) => i.playerId === id)
    if (!item || (item.status ?? 'TO_WATCH') === status) return
    void updateWatch(id, { status })
  }
  return (
    <>
      <p className="mb-4 max-w-[72ch] text-note text-muted">
        Glissez une carte d’une colonne à l’autre, ou utilisez le menu de la carte. Chaque changement de statut est enregistré pour toute l’équipe.
      </p>
      {tools.active > 0 && <div className="mb-3"><button type="button" onClick={tools.reset} className="sh-link text-note">Effacer les filtres ({tools.active})</button></div>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        {STATUSES.map((s) => {
          const list = tools.filtered.filter((i) => (i.status ?? 'TO_WATCH') === s.value)
          return (
            <section key={s.value} aria-label={s.label}
              onDragOver={(e) => { e.preventDefault(); setOver(s.value) }}
              onDragLeave={() => setOver((o) => (o === s.value ? null : o))}
              onDrop={(e) => { e.preventDefault(); const id = Number(e.dataTransfer.getData('text/plain') || dragId); if (id) move(id, s.value); setDragId(null); setOver(null) }}
              className={cx('flex min-h-40 flex-col gap-2 rounded-panel border p-3 transition-colors', over === s.value ? 'border-accent bg-mist' : 'border-line/20 bg-surface')}>
              <header className="flex items-baseline justify-between gap-2">
                <h2 className="text-base font-bold">{s.label}</h2>
                <span className="rounded-full bg-mist px-2 text-note text-muted">{list.length}</span>
              </header>
              <p className="text-note text-muted">{s.hint}</p>
              <ul className="grid gap-2">
                {list.map((w) => (
                  <li key={w.playerId} draggable onDragStart={(e) => { e.dataTransfer.setData('text/plain', String(w.playerId)); setDragId(w.playerId) }} onDragEnd={() => { setDragId(null); setOver(null) }}
                    className={cx('cursor-grab rounded-xl bg-mist p-3 active:cursor-grabbing', dragId === w.playerId && 'opacity-50')}>
                    <Link to={`/players/${w.playerId}`} className="block truncate font-semibold hover:text-accent">{w.name}</Link>
                    <p className="truncate text-note text-muted">{[roleLabel(w.position), w.club].filter(Boolean).join(' · ')}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-note text-muted">
                      <span>{money(w.marketValue)}</span>
                      <Delta pct={w.valueChangePct} />
                      {w.priority === 'HIGH' && <span className="rounded-full bg-down/20 px-1.5 font-semibold text-down">Haute</span>}
                      {w.priority === 'LOW' && <span className="rounded-full bg-line/25 px-1.5">Basse</span>}
                    </div>
                    {(w.tags ?? []).length > 0 && <p className="mt-1 flex flex-wrap gap-1">{w.tags!.map((t) => <Tag key={t}>{t}</Tag>)}</p>}
                    <label className="mt-2 block text-note text-muted">
                      <span className="sr-only">Déplacer {w.name}</span>
                      <select className="sh-input !h-8 !w-full !text-note" value={s.value} onChange={(e) => move(w.playerId, e.target.value as PipelineStatus)}>
                        {STATUSES.map((o) => <option key={o.value} value={o.value}>{o.short}</option>)}
                      </select>
                    </label>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
      </div>
    </>
  )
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
