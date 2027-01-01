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

/** A football boot, still. Side view, minimalist (SofaScore-like). */
export function Shoe({ size, className }: { size: number; className?: string }) {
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

    const ink = '#374151'

    // boot body (single solid silhouette)
    c.beginPath()
    c.moveTo(3.5, 14.2)
    c.lineTo(3.5, 9.6)
    c.quadraticCurveTo(3.6, 8.2, 4.9, 7.4)
    c.lineTo(7.8, 6.2)
    c.quadraticCurveTo(8.8, 5.8, 9.6, 6.5)
    c.lineTo(11.2, 9.3)
    c.lineTo(16.8, 7.9)
    c.quadraticCurveTo(17.9, 7.6, 18.8, 8.5)
    c.lineTo(20.5, 10.8)
    c.quadraticCurveTo(21.2, 11.8, 21.0, 13.0)
    c.lineTo(20.7, 14.4)
    c.quadraticCurveTo(20.4, 15.6, 19.1, 15.8)
    c.lineTo(4.8, 15.8)
    c.quadraticCurveTo(3.6, 15.7, 3.5, 14.2)
    c.closePath()
    c.fillStyle = ink
    c.fill()

    // ankle cut / inner detail
    c.beginPath()
    c.moveTo(8.8, 6.9)
    c.lineTo(10.6, 10.0)
    c.lineTo(15.6, 8.8)
    c.strokeStyle = 'rgb(255 255 255 / .9)'
    c.lineWidth = 1
    c.stroke()

    // studs
    c.strokeStyle = ink
    c.lineWidth = 1.4
    for (const x of [7.0, 10.6, 14.2, 17.6]) {
      c.beginPath()
      c.moveTo(x, 15.9)
      c.lineTo(x - 0.7, 18.0)
      c.stroke()
    }

    c.restore()
  }, [size])
  return <canvas ref={ref} width={size * 3} height={size * 3} style={{ width: size, height: size }} className={className} aria-hidden="true" />
}

/** What happened, in a corner of a list: the ball in the net, or the card. */
export function NewsIcon({ kind }: { kind: AlertKind }) {
  if (kind === 'YELLOW' || kind === 'RED') return <span className="sh-news" aria-hidden="true"><span className="sh-news-card" style={{ background: kind === 'RED' ? '#ef323c' : '#facc15' }} /></span>
  return <span className="sh-news" aria-hidden="true"><Ball size={kind === 'GOAL' ? 25 : 22} />{kind === 'GOAL' && <span className="sh-news-net" />}</span>
}
