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

/** What happened, in a corner of a list: the ball in the net, or the card. */
export function NewsIcon({ kind }: { kind: AlertKind }) {
  if (kind === 'YELLOW' || kind === 'RED') return <span className="sh-news" aria-hidden="true"><span className="sh-news-card" style={{ background: kind === 'RED' ? '#ef323c' : '#facc15' }} /></span>
  return <span className="sh-news" aria-hidden="true"><Ball size={kind === 'GOAL' ? 25 : 22} />{kind === 'GOAL' && <span className="sh-news-net" />}</span>
}
