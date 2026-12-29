import { decimal, money, roleLabel, valueVerdict } from './format'
import type { TwinMatch, TwinPlayer } from './types'

/**
 * Draws the twin card as a 1080×1350 PNG (Instagram portrait format) so a scout can share it.
 * Drawn on a canvas with the app's own fonts and colours: no screenshot library needed.
 */
const W = 1080
const H = 1350
const C = {
  bg: '#0b1120',
  line: 'rgba(255,255,255,0.14)',
  fg: '#ffffff',
  muted: '#9cacd0',
  target: '#22c55e',
  twin: '#5583e6',
}

export async function twinCardBlob(target: TwinPlayer, match: TwinMatch): Promise<Blob> {
  await Promise.all([
    document.fonts.load('700 120px "Besley Variable"'),
    document.fonts.load('600 36px "Besley Variable"'),
    document.fonts.load('500 28px "Libre Franklin Variable"'),
  ])
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const g = canvas.getContext('2d')
  if (!g) throw new Error('Canvas indisponible')

  g.fillStyle = C.bg
  g.fillRect(0, 0, W, H)

  // title
  g.fillStyle = C.muted
  g.font = '500 30px "Libre Franklin Variable"'
  g.textAlign = 'center'
  g.fillText('Jumeaux statistiques', W / 2, 96)

  // names
  nameBlock(g, target, 80, 'left', C.target)
  nameBlock(g, match.player, W - 80, 'right', C.twin)

  // score in the seam
  g.textAlign = 'center'
  g.fillStyle = C.fg
  g.font = '700 150px "Besley Variable"'
  g.fillText(`${Math.round(match.score)}%`, W / 2, 500)
  g.fillStyle = C.muted
  g.font = '500 28px "Libre Franklin Variable"'
  g.fillText('de similarité', W / 2, 545)

  // mirrored bars
  const top = 610
  const rowH = (H - top - 180) / Math.max(match.breakdown.length, 1)
  const half = 300
  match.breakdown.forEach((m, i) => {
    const y = top + i * rowH
    g.fillStyle = C.muted
    g.font = '500 24px "Libre Franklin Variable"'
    g.textAlign = 'center'
    g.fillText(m.label, W / 2, y + 18)

    const barY = y + 32
    g.fillStyle = C.line
    roundRect(g, W / 2 - 20 - half, barY, half, 18)
    roundRect(g, W / 2 + 20, barY, half, 18)
    g.fillStyle = C.target
    const lw = half * Math.max(0.02, m.targetPercentile / 100)
    roundRect(g, W / 2 - 20 - lw, barY, lw, 18)
    g.fillStyle = C.twin
    roundRect(g, W / 2 + 20, barY, half * Math.max(0.02, m.twinPercentile / 100), 18)

    g.fillStyle = C.fg
    g.font = '600 26px "Besley Variable"'
    g.textAlign = 'right'
    g.fillText(decimal(m.targetValue), W / 2 - 40 - half, barY + 16)
    g.textAlign = 'left'
    g.fillText(decimal(m.twinValue), W / 2 + 40 + half, barY + 16)
  })

  // footer
  const verdict = valueVerdict(match.valueRatio)
  g.textAlign = 'center'
  if (verdict) {
    g.fillStyle = verdict.cheaper ? C.target : C.fg
    g.font = '600 36px "Besley Variable"'
    g.fillText(`Même profil, ${verdict.text}`, W / 2, H - 120)
  }
  g.fillStyle = C.muted
  g.font = '500 24px "Libre Franklin Variable"'
  g.fillText('ScoutHub. Barres : rang parmi les joueurs de champ, par 90 minutes', W / 2, H - 64)

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Export impossible'))), 'image/png'))
}

function nameBlock(g: CanvasRenderingContext2D, p: TwinPlayer, x: number, align: CanvasTextAlign, color: string) {
  g.textAlign = align
  g.fillStyle = color
  g.fillRect(align === 'left' ? x : x - 64, 150, 64, 6)
  g.fillStyle = C.fg
  g.font = '700 44px "Besley Variable"'
  fitText(g, p.name, x, 222, 400)
  g.fillStyle = C.muted
  g.font = '500 24px "Libre Franklin Variable"'
  fitText(g, [roleLabel(p.subPosition ?? p.position), p.club].filter(Boolean).join(', ') || 'Profil saisi', x, 262, 400)
  const facts = [p.age != null ? `${p.age} ans` : null, money(p.marketValue)].filter(Boolean).join(', ')
  if (facts) {
    g.fillStyle = C.fg
    g.font = '600 26px "Besley Variable"'
    g.fillText(facts, x, 304)
  }
}

function fitText(g: CanvasRenderingContext2D, text: string, x: number, y: number, max: number) {
  let t = text
  while (g.measureText(t).width > max && t.length > 4) t = t.slice(0, -2)
  g.fillText(t === text ? t : `${t.trimEnd()}…`, x, y)
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const r = Math.min(h / 2, w / 2)
  g.beginPath()
  g.moveTo(x + r, y)
  g.arcTo(x + w, y, x + w, y + h, r)
  g.arcTo(x + w, y + h, x, y + h, r)
  g.arcTo(x, y + h, x, y, r)
  g.arcTo(x, y, x + w, y, r)
  g.closePath()
  g.fill()
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
