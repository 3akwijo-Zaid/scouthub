import { useEffect, useRef } from 'react'
import { drawBall, START } from '@/ui/ball'
import type { AlertKind } from '@/features/shortlist/api'
import './moments.css'

/** A football, still. */
export function Ball({ size, className }: { size: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current?.getContext('2d')
    if (!c) return
    c.setTransform(3, 0, 0, 3, 0, 0); c.clearRect(0, 0, size, size)
    drawBall(c, size / 2, size / 2, size / 2 - 0.5, START)
  }, [size])
  return <canvas ref={ref} width={size * 3} height={size * 3} style={{ width: size, height: size }} className={className} aria-hidden="true" />
}

/** A football boot, still. Side view, laces and studs, like a boot called up for an assist. */
export function Shoe({ size, className, color = '#EEF2F8' }: { size: number; className?: string; color?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current?.getContext('2d')
    if (!c) return
    const s = size
    c.setTransform(3, 0, 0, 3, 0, 0)
    c.clearRect(0, 0, s, s)

    const k = s / 24
    c.save()
    c.scale(k, k)
    c.lineJoin = 'round'
    c.lineCap = 'round'

    // boot silhouette: raised heel, sloped instep, rounded toe
    c.beginPath()
    c.moveTo(2.7, 15.3)
    c.bezierCurveTo(2.7, 13.9, 3.6, 12.9, 5.1, 12.4)
    c.lineTo(8.7, 11.1)
    c.lineTo(10.3, 7.2)
    c.bezierCurveTo(10.8, 6.1, 11.8, 5.6, 12.9, 5.9)
    c.lineTo(14.2, 6.3)
    c.bezierCurveTo(15.1, 6.6, 15.7, 7.3, 16.0, 8.2)
    c.lineTo(17.4, 11.4)
    c.lineTo(19.6, 11.8)
    c.bezierCurveTo(21.1, 12.2, 22.1, 13.4, 22.2, 14.8)
    c.lineTo(22.2, 15.7)
    c.bezierCurveTo(22.2, 16.9, 21.2, 17.8, 20.0, 17.8)
    c.lineTo(4.2, 17.8)
    c.bezierCurveTo(3.2, 17.8, 2.7, 17.1, 2.7, 16.2)
    c.closePath()
    c.fillStyle = color
    c.fill()

    // laces across the instep
    c.strokeStyle = 'rgba(11,17,32,0.42)'
    c.lineWidth = 0.85
    for (const [x1, y1, x2, y2] of [[9.4, 8.6, 11.5, 9.6], [10.2, 7.2, 12.3, 8.2], [11.1, 6.1, 13.1, 7.1]]) {
      c.beginPath()
      c.moveTo(x1, y1)
      c.lineTo(x2, y2)
      c.stroke()
    }

    // sweeping side panel
    c.strokeStyle = 'rgba(11,17,32,0.24)'
    c.lineWidth = 1.1
    c.beginPath()
    c.moveTo(5.4, 15.4)
    c.bezierCurveTo(8.2, 14.3, 11.5, 13.8, 15.2, 14.2)
    c.bezierCurveTo(17.4, 14.4, 19.5, 14.9, 21.6, 15.7)
    c.stroke()

    // studs
    c.fillStyle = color
    for (const x of [5.3, 8.7, 12.1, 15.6, 19.2]) {
      const r = 0.6, w = 1.35, top = 17.6, bottom = 19.9
      c.beginPath()
      c.moveTo(x - w / 2, top)
      c.lineTo(x + w / 2, top)
      c.lineTo(x + w / 2, bottom - r)
      c.quadraticCurveTo(x + w / 2, bottom, x + w / 2 - r, bottom)
      c.lineTo(x - w / 2 + r, bottom)
      c.quadraticCurveTo(x - w / 2, bottom, x - w / 2, bottom - r)
      c.closePath()
      c.fill()
    }

    c.restore()
  }, [size, color])
  return <canvas ref={ref} width={size * 3} height={size * 3} style={{ width: size, height: size }} className={className} aria-hidden="true" />
}

/** What happened, in a corner of a list: the ball in the net, or the card. */
export function NewsIcon({ kind }: { kind: AlertKind }) {
  if (kind === 'YELLOW' || kind === 'RED') return <span className="sh-news" aria-hidden="true"><span className="sh-news-card" style={{ background: kind === 'RED' ? '#ef323c' : '#facc15' }} /></span>
  return <span className="sh-news" aria-hidden="true"><Ball size={kind === 'GOAL' ? 25 : 22} />{kind === 'GOAL' && <span className="sh-news-net" />}</span>
}
