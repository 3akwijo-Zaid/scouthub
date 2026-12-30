/** CSV and file export helpers. Everything is written client-side, UTF-8 with BOM for Excel. */

export type CsvCell = string | number | boolean | null | undefined

function cell(value: CsvCell): string {
  if (value == null) return ''
  const text = String(value)
  return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/** Excel-friendly CSV (semicolon separator, BOM). */
export function toCsv(columns: { key: string; label: string }[], rows: Record<string, CsvCell>[]): string {
  const header = columns.map((c) => cell(c.label)).join(';')
  const body = rows.map((row) => columns.map((c) => cell(row[c.key])).join(';'))
  return `\uFEFF${[header, ...body].join('\r\n')}\r\n`
}

export function downloadBlobFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function downloadCsv(filename: string, columns: { key: string; label: string }[], rows: Record<string, CsvCell>[]) {
  downloadBlobFile(new Blob([toCsv(columns, rows)], { type: 'text/csv;charset=utf-8' }), filename.endsWith('.csv') ? filename : `${filename}.csv`)
}

export function slugify(value: string): string {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

/** Small PNG export for SVG-based charts (Recharts renders inline SVG). */
export async function downloadChartPng(svg: SVGSVGElement | null, filename: string, title?: string) {
  if (!svg) return
  const clone = svg.cloneNode(true) as SVGSVGElement
  const rect = svg.getBoundingClientRect()
  const width = Math.max(640, Math.round(rect.width || 720))
  const height = Math.max(360, Math.round(rect.height || 420))
  clone.setAttribute('width', String(width))
  clone.setAttribute('height', String(height))
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  const style = document.createElementNS('http://www.w3.org/2000/svg', 'style')
  style.textContent = 'text{font-family:Archivo,system-ui,sans-serif;fill:#eef2f8}'
  clone.insertBefore(style, clone.firstChild)
  const serialized = new XMLSerializer().serializeToString(clone)
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(serialized)}`
  const img = new Image()
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve()
    img.onerror = () => reject(new Error('Le graphique n’a pas pu être exporté.'))
    img.src = url
  })
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height + (title ? 44 : 0)
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.fillStyle = '#0b1120'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  if (title) {
    ctx.fillStyle = '#eef2f8'
    ctx.font = '700 20px Archivo, system-ui, sans-serif'
    ctx.fillText(title, 20, 30)
  }
  ctx.drawImage(img, 0, title ? 44 : 0, width, height)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (blob) downloadBlobFile(blob, filename.endsWith('.png') ? filename : `${filename}.png`)
}
