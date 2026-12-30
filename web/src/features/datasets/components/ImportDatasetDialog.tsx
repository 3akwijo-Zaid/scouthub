import { useRef, useState, type DragEvent, type FormEvent } from 'react'
import { Alert, Button, Dialog, cx } from '@/ui'
import { errorMessage, importDataset } from '../api'
import type { DatasetSummary } from '../types'

interface Props {
  onClose: () => void
  onImported: (dataset: DatasetSummary) => void
}

const MAX_SIZE_MB = 20

/** Import form: drop or pick a CSV, then title, description, category and source (CdC §5.3). */
export function ImportDatasetDialog({ onClose, onImported }: Props) {
  const [file, setFile] = useState<File | null>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState('')
  const [source, setSource] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [over, setOver] = useState(false)
  const [preview, setPreview] = useState<{ headers: string[]; rows: string[][]; delimiter: string; lines: number } | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  function pickFile(selected: File | null) {
    setError(null)
    if (!selected) return
    if (!/\.(csv|txt)$/i.test(selected.name)) {
      setError('Choisissez un fichier .csv.')
      return
    }
    if (selected.size > MAX_SIZE_MB * 1024 * 1024) {
      setError(`Le fichier dépasse ${MAX_SIZE_MB} Mo.`)
      return
    }
    setFile(selected)
    setPreview(null)
    if (!title) setTitle(selected.name.replace(/\.(csv|txt)$/i, '').replace(/[_-]+/g, ' '))
    void readPreview(selected).then(setPreview).catch(() => setPreview(null)).finally(() => setPreviewLoading(false))
  }

  async function readPreview(selected: File) {
    setPreviewLoading(true)
    const text = await selected.text()
    const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim().length > 0)
    const first = lines[0] ?? ''
    const counts = [[';', (first.match(/;/g) ?? []).length], [',', (first.match(/,/g) ?? []).length], ['\t', (first.match(/\t/g) ?? []).length], ['|', (first.match(/\|/g) ?? []).length]] as const
    const delimiter = [...counts].sort((a, b) => b[1] - a[1])[0][0]
    const splitLine = (line: string) => {
      const cells: string[] = []
      let cur = '', quoted = false
      for (let i = 0; i < line.length; i++) {
        const ch = line[i]
        if (ch === '"') { if (quoted && line[i + 1] === '"') { cur += '"'; i++ } else quoted = !quoted }
        else if (ch === delimiter && !quoted) { cells.push(cur.trim()); cur = '' }
        else cur += ch
      }
      cells.push(cur.trim())
      return cells
    }
    const parsed = lines.slice(0, 7).map(splitLine)
    return { headers: parsed[0] ?? [], rows: parsed.slice(1, 6), delimiter, lines: Math.max(0, lines.length - 1) }
  }

  function onDrop(e: DragEvent) {
    e.preventDefault()
    setOver(false)
    pickFile(e.dataTransfer.files?.[0] ?? null)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!file) {
      setError('Choisissez un fichier CSV.')
      return
    }
    if (!title.trim()) {
      setError('Donnez un titre à la cohorte.')
      return
    }
    setSending(true)
    setError(null)
    try {
      onImported(await importDataset({ file, title: title.trim(), description, category, source }))
    } catch (e) {
      setError(errorMessage(e))
      setSending(false)
    }
  }

  return (
    <Dialog title="Importer une cohorte" onClose={onClose} locked={sending}>
      <form onSubmit={submit} className="grid gap-4">
        <button type="button" onClick={() => inputRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={onDrop}
          className={cx('rounded-panel border-2 border-dashed px-4 py-7 text-center transition-colors',
            over ? 'border-accent bg-accent/10' : 'border-line/50 bg-mist hover:border-line')}>
          <span className="block font-semibold">{file ? file.name : 'Choisir un fichier CSV ou le déposer ici'}</span>
          <span className="block text-note text-muted">
            {file ? `${(file.size / 1024).toFixed(0)} Ko. Cliquez pour en choisir un autre.` : `${MAX_SIZE_MB} Mo au plus. Séparateur : virgule, point-virgule, tabulation ou barre verticale.`}
          </span>
        </button>
        <input ref={inputRef} type="file" accept=".csv,.txt,text/csv" className="sr-only" tabIndex={-1} aria-label="Fichier CSV"
          onChange={(e) => pickFile(e.target.files?.[0] ?? null)} />

        <label className="grid gap-1.5"><span className="sh-label">Titre</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} className="sh-input" /></label>
        <label className="grid gap-1.5"><span className="sh-label">Description (facultatif)</span>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} className="sh-input" /></label>
        <div className="grid grid-cols-2 gap-4">
          <label className="grid gap-1.5"><span className="sh-label">Catégorie (facultatif)</span>
            <input value={category} onChange={(e) => setCategory(e.target.value)} maxLength={80} placeholder="Joueurs, clubs" className="sh-input" /></label>
          <label className="grid gap-1.5"><span className="sh-label">Source (facultatif)</span>
            <input value={source} onChange={(e) => setSource(e.target.value)} maxLength={300} placeholder="FBref, Kaggle" className="sh-input" /></label>
        </div>

        {previewLoading && <p className="text-note text-muted">Lecture de l’aperçu…</p>}
        {preview && (
          <div className="rounded-panel border border-line/25 p-3" aria-label="Aperçu du fichier">
            <div className="flex flex-wrap items-center justify-between gap-2 text-note">
              <span className="font-semibold">Aperçu · {preview.headers.length} colonne{preview.headers.length > 1 ? 's' : ''} · environ {preview.lines.toLocaleString('fr-FR')} ligne{preview.lines > 1 ? 's' : ''}</span>
              <span className="text-muted">Séparateur détecté : {preview.delimiter === '\t' ? 'tabulation' : preview.delimiter === ';' ? 'point-virgule' : preview.delimiter === '|' ? 'barre verticale' : 'virgule'}</span>
            </div>
            {preview.headers.length < 2 ? (
              <Alert tone="danger" className="mt-2">Une seule colonne détectée. Vérifiez que le fichier est bien séparé par des virgules, des points-virgules ou des tabulations.</Alert>
            ) : (
              <div className="mt-2 overflow-x-auto" tabIndex={0} role="region" aria-label="Premières lignes du fichier">
                <table className="sh-table !text-note">
                  <thead><tr><th scope="col" className="whitespace-nowrap">#</th>{preview.headers.map((h, i) => <th key={i} scope="col" className="whitespace-nowrap">{h || `Colonne ${i + 1}`}</th>)}</tr></thead>
                  <tbody>
                    {preview.rows.map((row, r) => (
                      <tr key={r}><td className="text-muted">{r + 1}</td>{preview.headers.map((_, c) => <td key={c} className="max-w-40 truncate">{row[c] ?? ''}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {preview.rows[0] && preview.headers.some((h) => !h.trim()) && <p className="mt-2 text-note text-warn">Certaines colonnes n’ont pas de nom : elles seront nommées automatiquement à l’import.</p>}
          </div>
        )}

        {error && <Alert tone="danger">{error}</Alert>}

        <div className="mt-1 flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={sending}>Annuler</Button>
          <Button type="submit" loading={sending}>{sending ? 'Analyse du fichier' : 'Importer la cohorte'}</Button>
        </div>
      </form>
    </Dialog>
  )
}
