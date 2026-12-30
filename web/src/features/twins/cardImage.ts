import { decimal, money, roleLabel, valueVerdict } from './format'
import type { TwinMatch, TwinPlayer } from './types'

/**
 * Draws the twin card as a 1080×1350 PNG (Instagram portrait format) so a scout can share it.
 * The composition mirrors the on-site Statistical Twin face-to-face: night navy ground with mown
 * stripes and a green floodlight, blue left / green right poster panels, the green score badge,
 * mirrored percentile bars and the verdict, all with Archivo and the site's design tokens.
 */
const W = 1080
const H = 1350
const C = {
  bg: '#0b1120',
  surface: '#0f1628',
  mist: '#131a2e',
  raised: '#1b2540',
  line: '138 156 196',
  fg: '#eef2f8',
  muted: '#9cacd0',
  accent: '#22c55e',
  target: '#5583e6',
  up: '#34d373',
  warn: '#f5b342',
  navy: '#0b1120',
}

const M = 64
const HERO = { x: M, y: 120, w: W - M * 2, h: 520, r: 36 }
const BARS_TOP = 704
const ROW_H = 62

export async function twinCardBlob(target: TwinPlayer, match: TwinMatch, peers: string): Promise<Blob> {
  await Promise.all([
    document.fonts.load('900 120px "Archivo Variable"'),
    document.fonts.load('800 120px "Archivo Variable"'),
    document.fonts.load('700 36px "Archivo Variable"'),
    document.fonts.load('600 28px "Archivo Variable"'),
    document.fonts.load('500 24px "Archivo Variable"'),
  ])
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const g = canvas.getContext('2d')
  if (!g) throw new Error('Canvas indisponible')
  const twin = match.player

  // Ground: night navy, mown stripes and the green floodlight, like the page behind the card.
  g.fillStyle = C.bg
  g.fillRect(0, 0, W, H)
  g.save()
  g.translate(W / 2, H / 2)
  g.rotate((-13 * Math.PI) / 180)
  g.fillStyle = `rgba(${C.line}, 0.045)`
  for (let x = -W * 1.5; x < W * 1.5; x += 240) g.fillRect(x, -H, 120, H * 2)
  g.restore()
  const flood = g.createRadialGradient(W / 2, 160, 0, W / 2, 160, 620)
  flood.addColorStop(0, 'rgba(34, 197, 94, 0.20)')
  flood.addColorStop(0.55, 'rgba(34, 197, 94, 0.05)')
  flood.addColorStop(1, 'rgba(34, 197, 94, 0)')
  g.fillStyle = flood
  g.fillRect(0, 0, W, H)

  drawHeader(g)

  // Face-to-face poster panels: blue for the player who leaves, green for his Statistical Twin.
  g.save()
  pathRoundRect(g, HERO.x, HERO.y, HERO.w, HERO.h, HERO.r)
  g.clip()
  const halfW = HERO.w / 2
  paintPanel(g, HERO.x, HERO.y, halfW, HERO.h, C.target, '#7ea6ff')
  paintPanel(g, HERO.x + halfW, HERO.y, halfW, HERO.h, C.accent, '#6ee7a0')

  posterInitials(g, target.name, HERO.x + halfW / 2, HERO.y + 214, 430, 'rgba(11, 17, 32, 0.88)')
  posterInitials(g, twin.name, HERO.x + halfW + halfW / 2, HERO.y + 214, 430, 'rgba(11, 17, 32, 0.88)')

  // Bottom shade so both names stay readable on the coloured panels.
  const shade = g.createLinearGradient(0, HERO.y + HERO.h - 270, 0, HERO.y + HERO.h)
  shade.addColorStop(0, 'rgba(11, 17, 32, 0)')
  shade.addColorStop(0.55, 'rgba(11, 17, 32, 0.62)')
  shade.addColorStop(1, 'rgba(11, 17, 32, 0.88)')
  g.fillStyle = shade
  g.fillRect(HERO.x, HERO.y + HERO.h - 270, HERO.w, 270)

  sideText(g, target, HERO.x + 34, HERO.y + HERO.h - 126, 'left', HERO.w / 2 - 68, C.fg)
  sideText(g, twin, HERO.x + HERO.w - 34, HERO.y + HERO.h - 126, 'right', HERO.w / 2 - 68, C.fg)
  g.restore()

  // Score badge straddling the seam, the same green circle as on the page.
  const scoreCx = W / 2
  const scoreCy = HERO.y + 244
  g.save()
  g.beginPath()
  g.arc(scoreCx, scoreCy, 112, 0, Math.PI * 2)
  g.fillStyle = C.accent
  g.fill()
  g.lineWidth = 7
  g.strokeStyle = 'rgba(11, 17, 32, 0.38)'
  g.stroke()
  g.restore()
  g.textAlign = 'center'
  g.textBaseline = 'alphabetic'
  g.fillStyle = C.navy
  fitFont(g, `${decimal(match.score, 1)} %`, scoreCx, scoreCy + 10, 182, 900, 64, 42)
  g.font = '600 21px "Archivo Variable", system-ui, sans-serif'
  g.fillText('de profil commun', scoreCx, scoreCy + 48)

  drawBars(g, target, twin, match)
  drawFooter(g, twin, match, peers)

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Export impossible'))), 'image/png'))
}

function drawHeader(g: CanvasRenderingContext2D) {
  // ScoutHub shirt mark: white sleeves, green body.
  const body = new Path2D('M16 4c2 3.4 5 5 8 5s6-1.6 8-5l3 1.3V41a2 2 0 0 1-2 2H15a2 2 0 0 1-2-2V5.3z')
  const left = new Path2D('M13 5.3 3.6 9.9a2 2 0 0 0-.9 2.6l3.8 8.2a1.6 1.6 0 0 0 2.2.8L13 19.2z')
  const right = new Path2D('M35 5.3l9.4 4.6a2 2 0 0 1 .9 2.6l-3.8 8.2a1.6 1.6 0 0 1-2.2.8L35 19.2z')
  g.save()
  g.translate(M, 34)
  g.scale(1.05, 1.05)
  g.fillStyle = '#ffffff'
  g.fill(left)
  g.fill(right)
  g.fillStyle = C.accent
  g.fill(body)
  g.restore()

  g.textAlign = 'left'
  g.textBaseline = 'alphabetic'
  g.fillStyle = C.fg
  g.font = '800 38px "Archivo Variable", system-ui, sans-serif'
  g.fillText('ScoutHub', M + 68, 74)

  g.textAlign = 'right'
  g.fillStyle = C.muted
  g.font = '600 22px "Archivo Variable", system-ui, sans-serif'
  g.fillText('STATISTICAL TWIN', W - M, 71)
  const tw = g.measureText('STATISTICAL TWIN').width
  g.fillStyle = C.accent
  g.beginPath()
  g.arc(W - M - tw - 20, 63, 6, 0, Math.PI * 2)
  g.fill()
}

function paintPanel(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, base: string, light: string) {
  g.fillStyle = base
  g.fillRect(x, y, w, h)
  const glow = g.createLinearGradient(x, y, x, y + h)
  glow.addColorStop(0, light)
  glow.addColorStop(0.55, base)
  glow.addColorStop(1, base)
  g.globalAlpha = 0.55
  g.fillStyle = glow
  g.fillRect(x, y, w, h)
  g.globalAlpha = 1
}

/** Big initials drawn as a dot screen, echoing the one-ink posters of the web app. */
function posterInitials(g: CanvasRenderingContext2D, name: string, cx: number, cy: number, size: number, ink: string) {
  const label = initialsOf(name)
  const off = document.createElement('canvas')
  off.width = size
  off.height = size
  const o = off.getContext('2d')
  if (!o) {
    g.fillStyle = ink
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = `900 ${Math.round(size * 0.62)}px "Archivo Variable", system-ui, sans-serif`
    g.fillText(label, cx, cy)
    return
  }
  o.textAlign = 'center'
  o.textBaseline = 'middle'
  o.fillStyle = '#000'
  o.font = `900 ${Math.round(size * 0.64)}px "Archivo Variable", system-ui, sans-serif`
  o.fillText(label, size / 2, size / 2 + size * 0.035)

  const data = o.getImageData(0, 0, size, size).data
  const step = 10
  const x0 = Math.round(cx - size / 2)
  const y0 = Math.round(cy - size / 2)
  g.fillStyle = ink
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const alpha = data[(Math.min(y, size - 1) * size + Math.min(x, size - 1)) * 4 + 3]
      if (alpha > 110) {
        g.beginPath()
        g.arc(x0 + x, y0 + y, 4.6, 0, Math.PI * 2)
        g.fill()
      }
    }
  }
}

function sideText(g: CanvasRenderingContext2D, p: TwinPlayer, x: number, y: number, align: 'left' | 'right', maxW: number, color: string) {
  g.textAlign = align
  g.textBaseline = 'alphabetic'
  fitFont(g, p.name, x, y, maxW, 800, 58, 32, color, align)
  g.textAlign = align
  g.fillStyle = 'rgba(238, 242, 248, 0.86)'
  g.font = '500 24px "Archivo Variable", system-ui, sans-serif'
  const meta = [roleLabel(p.subPosition ?? p.position), p.club].filter(Boolean).join(' · ') || 'Profil saisi'
  fitText(g, meta, x, y + 36, maxW)
  g.fillStyle = color
  g.font = '700 31px "Archivo Variable", system-ui, sans-serif'
  const facts = [p.age != null ? `${p.age} ans` : null, money(p.marketValue)].filter(Boolean).join(' · ')
  if (facts) g.fillText(facts, x, y + 78)
}

function drawBars(g: CanvasRenderingContext2D, target: TwinPlayer, twin: TwinPlayer, match: TwinMatch) {
  const half = (W - M * 2 - 32) / 2
  const cx = W / 2
  const rows = match.breakdown.slice(0, 8)
  rows.forEach((m, i) => {
    const y = BARS_TOP + i * ROW_H
    g.textBaseline = 'alphabetic'
    g.fillStyle = C.fg
    g.font = '600 21px "Archivo Variable", system-ui, sans-serif'
    g.textAlign = 'left'
    g.fillText(decimal(m.targetValue), M, y + 22)
    g.textAlign = 'center'
    g.fillStyle = C.muted
    g.font = '600 22px "Archivo Variable", system-ui, sans-serif'
    g.fillText(m.label, cx, y + 22)
    g.textAlign = 'right'
    g.fillStyle = C.fg
    g.font = '600 21px "Archivo Variable", system-ui, sans-serif'
    g.fillText(decimal(m.twinValue), W - M, y + 22)

    const ty = y + 34
    const th = 15
    const gap = 14
    // Left (target, blue): the bar grows from the seam towards the left edge.
    drawTrack(g, cx - gap - half, ty, half, th)
    fillBar(g, cx - gap - half, ty, half, th, m.targetPercentile, C.target, 'left')
    // Right (twin, green): grows from the seam towards the right edge.
    drawTrack(g, cx + gap, ty, half, th)
    fillBar(g, cx + gap, ty, half, th, m.twinPercentile, C.accent, 'right')
  })
  // A thin seam mark keeps the two sides clearly anchored.
  g.fillStyle = `rgba(${C.line}, 0.28)`
  g.fillRect(cx - 1, BARS_TOP + 32, 2, rows.length * ROW_H - 22)

  // Colour key: the blue side names the target, the green side names his twin.
  g.textBaseline = 'alphabetic'
  const legendY = BARS_TOP - 26
  g.font = '600 20px "Archivo Variable", system-ui, sans-serif'
  g.fillStyle = C.target
  g.beginPath()
  g.arc(M + 6, legendY - 7, 5.5, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = C.fg
  g.textAlign = 'left'
  fitText(g, target.name, M + 20, legendY, 300)
  g.fillStyle = C.muted
  g.textAlign = 'center'
  g.fillText('Par 90 minutes', cx, legendY)
  const twinName = twin.name
  g.textAlign = 'right'
  g.font = '600 20px "Archivo Variable", system-ui, sans-serif'
  let shown = twinName
  while (g.measureText(shown).width > 300 && shown.length > 4) shown = shown.slice(0, -2)
  g.fillStyle = C.fg
  g.fillText(shown === twinName ? shown : `${shown.trimEnd()}…`, W - M - 18, legendY)
  const twinTextW = g.measureText(shown === twinName ? shown : `${shown.trimEnd()}…`).width
  g.fillStyle = C.accent
  g.beginPath()
  g.arc(W - M - 18 - twinTextW - 14, legendY - 7, 5.5, 0, Math.PI * 2)
  g.fill()
}

function drawFooter(g: CanvasRenderingContext2D, twin: TwinPlayer, match: TwinMatch, peers: string) {
  const y = 1228
  const verdict = valueVerdict(match.valueRatio)
  g.textAlign = 'center'
  g.textBaseline = 'alphabetic'
  if (verdict) {
    g.fillStyle = verdict.cheaper ? C.up : C.warn
    fitFont(g, `${twin.name} est ${verdict.text}.`, W / 2, y + 28, W - M * 2 - 40, 700, 34, 24)
  } else {
    g.fillStyle = C.fg
    g.font = '700 30px "Archivo Variable", system-ui, sans-serif'
    g.fillText('Même profil, même rôle, même prix.', W / 2, y + 26)
  }
  g.fillStyle = C.muted
  g.font = '500 22px "Archivo Variable", system-ui, sans-serif'
  fitText(g, `Barres : rang parmi les ${peers} · chiffres par 90 minutes`, W / 2, y + 68, W - M * 2 - 40)
  // A quiet brand line, like the end of a report.
  g.fillStyle = `rgba(${C.line}, 0.55)`
  g.fillRect(M, y - 30, W - M * 2, 1)
  g.fillStyle = C.muted
  g.font = '600 19px "Archivo Variable", system-ui, sans-serif'
  g.fillText('SCOUTHUB · TROUVER LE JOUEUR QUI FAIT LE MÊME MÉTIER', W / 2, y + 108)
}

function drawTrack(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  g.fillStyle = `rgba(${C.line}, 0.16)`
  fillRoundRect(g, x, y, w, h, h / 2)
}

function fillBar(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, percentile: number, color: string, side: 'left' | 'right') {
  const pct = Math.max(3, Math.min(100, percentile)) / 100
  g.save()
  pathRoundRect(g, x, y, w, h, h / 2)
  g.clip()
  g.fillStyle = color
  if (side === 'left') g.fillRect(x + w * (1 - pct), y, w * pct, h)
  else g.fillRect(x, y, w * pct, h)
  g.restore()
}

function fitFont(g: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, weight: number, maxSize: number, minSize: number, color?: string, align: CanvasTextAlign = 'center') {
  let size = maxSize
  g.textAlign = align
  do {
    g.font = `${weight} ${size}px "Archivo Variable", system-ui, sans-serif`
    if (g.measureText(text).width <= maxW) break
    size -= 2
  } while (size > minSize)
  if (color) g.fillStyle = color
  g.fillText(text, x, y)
}

function fitText(g: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number) {
  let t = text
  while (g.measureText(t).width > maxW && t.length > 4) t = t.slice(0, -2)
  g.fillText(t === text ? t : `${t.trimEnd()}…`, x, y)
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/[\s-]+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

function pathRoundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.min(r, w / 2, h / 2)
  g.beginPath()
  g.moveTo(x + rad, y)
  g.arcTo(x + w, y, x + w, y + h, rad)
  g.arcTo(x + w, y + h, x, y + h, rad)
  g.arcTo(x, y + h, x, y, rad)
  g.arcTo(x, y, x + w, y, rad)
  g.closePath()
}

function fillRoundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  pathRoundRect(g, x, y, w, h, r)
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
