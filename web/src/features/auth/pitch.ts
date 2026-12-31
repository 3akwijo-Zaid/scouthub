import { drawBall, rolled, START, type Turn } from '@/ui/ball'

/** What the form is doing, told by the ball: it waits on the spot, hits the post, or goes in. */
export type Mood = 'play' | 'wait' | 'post' | 'goal'

/** A move from the back to the box, in parts of the pitch (0 to 1, the goal attacked is at y = 0). */
const MOVE = [[0.5, 0.5], [0.22, 0.62], [0.36, 0.44], [0.72, 0.5], [0.84, 0.28], [0.6, 0.31], [0.4, 0.2]] as const
const MOUTH = [0.37, 0.63] as const
const BACK = 0.75

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
type Point = readonly [number, number]

/**
 * A pitch seen from above and one ball. It drops on the spot, the lines run out from it, then it plays on its own until
 * somebody takes it. Lengths in pixels.
 */
export class PitchScene {
  /** Scored by whoever plays, not by the ball on its own. */
  goals = 0
  /** Seconds since the last goal; large when there was none. */
  since = 99
  private w = 1
  private h = 1
  private r = 40
  private time = 0
  private x = 0
  private y = 0
  private vx = 0
  private vy = 0
  private z = 7
  private vz = 0
  private landed = -1
  private step_ = 0
  private rest = 0
  private free = 0
  private out = 0
  private mood: Mood = 'play'
  private hand: Point | null = null
  private mine = false
  private turn: Turn = START
  private trail: Point[] = []
  private net = [0, 0]
  private marks: { x: number; y: number; t: number }[] = []

  size(w: number, h: number) {
    if (w === this.w && h === this.h) return
    const [px, py] = this.w > 1 ? [this.x / this.w, this.y / this.h] : [0.5, 0.5]
    this.w = w; this.h = h; this.r = clamp(Math.min(w, h) * 0.082, 24, 62)
    this.x = px * w; this.y = py * h; this.trail = []
  }

  /** The pitch keeps its shape whatever the window: x and y in parts of it. */
  private at([x, y]: Point): [number, number] {
    const [l, t, w, h] = this.box()
    return [l + x * w, t + y * h]
  }

  private box(): [number, number, number, number] {
    const side = this.w * 0.075, end = this.h * 0.1
    return [side, end, this.w - 2 * side, this.h - 2 * end]
  }

  /** The mouse or the finger: the ball follows it. */
  follow(p: Point | null) { this.hand = p; if (p) this.free = 0 }

  /** A shot towards a point, or a flick at a given speed. */
  kick(to: Point, speed = 1, mine = true) {
    if (this.landed < 0 || this.out > 0) return
    this.mine = mine
    let dx = to[0] - this.x, dy = to[1] - this.y
    const d = Math.hypot(dx, dy)
    if (d < this.r) { const [gx, gy] = this.at([0.5, 0]); dx = gx - this.x; dy = gy - this.y } // on the ball itself: at the goal
    const n = Math.hypot(dx, dy) || 1, v = (900 + this.h * 1.25) * speed
    this.vx = dx / n * v; this.vy = dy / n * v; this.vz = 1.6; this.free = 1.5; this.hand = null
    this.touch()
  }

  feel(mood: Mood) {
    if (mood === this.mood) return
    this.mood = mood
    if (mood === 'post') { this.place([0.5, 0.17]); this.kick(this.at([MOUTH[1] + 0.004, 0]), 0.9, false) }
    if (mood === 'goal') { this.place([0.5, 0.17]); this.kick(this.at([0.5, 0]), 1, false) }
  }

  private place(p: Point) { [this.x, this.y] = this.at(p); this.vx = this.vy = 0; this.z = Math.max(0, this.z); this.out = 0; if (this.landed < 0) this.landed = this.time; this.trail = [] }
  private touch() { this.marks.push({ x: this.x, y: this.y, t: this.time }); if (this.marks.length > 8) this.marks.shift() }

  step(dt: number) {
    for (let n = Math.max(1, Math.round(dt / 0.008)), k = 0; k < n; k++) this.tick(dt / n)
  }

  private tick(dt: number) {
    this.time += dt; this.since += dt
    this.net[0] *= 1 - 3.2 * dt; this.net[1] *= 1 - 3.2 * dt
    if (this.z > 0 || this.vz > 0) {
      this.vz -= 15 * dt; this.z += this.vz * dt
      if (this.z <= 0) {
        this.z = 0
        if (this.landed < 0) { this.landed = this.time; this.touch() }
        this.vz = this.vz < -1.4 ? -this.vz * 0.52 : 0
      }
    }
    if (this.landed < 0) return
    if (this.out > 0) { // in the net: a new ball drops on the centre spot
      this.out -= dt; this.x += this.vx * dt; this.y += this.vy * dt; this.vx *= 1 - 7 * dt; this.vy *= 1 - 7 * dt
      this.turn = rolled(this.turn, this.vx * dt, this.vy * dt, this.r)
      if (this.out <= 0 && this.mood !== 'goal') { [this.x, this.y] = this.at([0.5, 0.5]); this.vx = this.vy = 0; this.z = 7; this.vz = 0; this.step_ = 0; this.rest = 0.7; this.trail = [] }
      return
    }

    let goal: Point | null = null, pull = 5.2
    if (this.free > 0) this.free -= dt
    else if (this.mood === 'wait') goal = this.at([0.5, 0.17])
    else if (this.hand) { goal = this.hand; pull = 9 }
    else if (this.time - this.landed > 1.6) {
      goal = this.at(MOVE[this.step_])
      if (Math.hypot(goal[0] - this.x, goal[1] - this.y) < this.r * 0.5) {
        this.rest -= dt
        if (this.rest <= 0) {
          this.rest = 0.16
          this.touch()
          if (this.step_ === MOVE.length - 1) { this.step_ = 0; this.kick(this.at([0.44, 0]), 0.82, false) } else this.step_++
          goal = null
        }
      }
    }
    if (goal) {
      const dx = goal[0] - this.x, dy = goal[1] - this.y, d = Math.hypot(dx, dy) || 1
      const want = Math.min(this.h * (this.hand ? 2.1 : 0.95), d * pull)
      this.vx += (dx / d * want - this.vx) * Math.min(1, 7 * dt); this.vy += (dy / d * want - this.vy) * Math.min(1, 7 * dt)
    } else { this.vx *= 1 - 0.75 * dt; this.vy *= 1 - 0.75 * dt }

    this.x += this.vx * dt; this.y += this.vy * dt
    this.turn = rolled(this.turn, this.vx * dt, this.vy * dt, this.r)
    this.walls()
    const last = this.trail[this.trail.length - 1]
    if (!last || Math.hypot(last[0] - this.x, last[1] - this.y) > 6) { this.trail.push([this.x, this.y]); if (this.trail.length > 90) this.trail.shift() }
  }

  private walls() {
    const [l, t, w, h] = this.box(), r = this.r * 0.6
    for (const [i, end] of [[0, t], [1, t + h]] as const) {
      for (const part of MOUTH) { // the posts
        const px = l + part * w, dx = this.x - px, dy = this.y - end, d = Math.hypot(dx, dy)
        if (d < r && d > 0) {
          const nx = dx / d, ny = dy / d, v = this.vx * nx + this.vy * ny
          this.x = px + nx * r; this.y = end + ny * r
          if (v < 0) { this.vx -= 1.75 * v * nx; this.vy -= 1.75 * v * ny; this.net[i] = Math.max(this.net[i], 0.35); this.free = 1 }
        }
      }
      const past = i ? this.y - end : end - this.y
      if (past > r * 0.55 && this.x > l + MOUTH[0] * w && this.x < l + MOUTH[1] * w) {
        if (this.mine) this.goals++
        this.since = 0; this.net[i] = 1; this.out = 1.5; this.vy *= 0.5; this.vx *= 0.4; this.hand = null
        return
      }
    }
    const inMouth = this.x > l + MOUTH[0] * w && this.x < l + MOUTH[1] * w
    const side = this.w * 0.02 + this.r, end = this.h * 0.02 + this.r
    if (this.x < side || this.x > this.w - side) { this.x = clamp(this.x, side, this.w - side); this.vx *= -BACK }
    if (!inMouth && (this.y < end || this.y > this.h - end)) { this.y = clamp(this.y, end, this.h - end); this.vy *= -BACK }
  }

  /** The finished drawing, for those who asked for less motion. */
  still() { this.z = 0; this.time = 9; this.landed = 0; [this.x, this.y] = this.at([0.5, 0.5]) }

  draw(c: CanvasRenderingContext2D) {
    const { w: W, h: H, r } = this, [l, t, w, h] = this.box()
    const age = this.landed < 0 ? 0 : this.time - this.landed
    c.clearRect(0, 0, W, H)
    // the light follows the ball
    const glow = c.createRadialGradient(this.x, this.y, 0, this.x, this.y, r * 7)
    glow.addColorStop(0, `rgb(34 197 94 / ${this.landed < 0 ? 0 : 0.2})`); glow.addColorStop(1, 'rgb(34 197 94 / 0)')
    c.fillStyle = glow; c.fillRect(0, 0, W, H)

    // the lines run out from the centre spot, one after the other
    const line = (wait: number, length: number, path: () => void) => {
      const k = clamp((age - wait) / 0.9); if (k <= 0) return
      const e = 1 - (1 - k) ** 3
      c.beginPath(); path(); c.setLineDash([length * e, length]); c.stroke(); c.setLineDash([])
    }
    const cx = l + w / 2, cy = t + h / 2, ring = Math.min(w * 0.17, h * 0.16), corner = r * 0.3
    c.strokeStyle = 'rgb(226 234 255 / .62)'; c.lineWidth = Math.max(2, W * 0.0042); c.lineCap = 'round'; c.lineJoin = 'round'
    line(0, ring * 6.3, () => c.arc(cx, cy, ring, -Math.PI / 2, Math.PI * 1.5))
    for (const s of [-1, 1]) {
      line(0.12, w / 2, () => { c.moveTo(cx + s * ring, cy); c.lineTo(cx + s * w / 2, cy) })
      line(0.4, h, () => { c.moveTo(cx + s * w / 2, cy); c.lineTo(cx + s * w / 2, t + corner); c.quadraticCurveTo(cx + s * w / 2, t, cx + s * (w / 2 - corner), t); c.lineTo(cx, t) })
      line(0.4, h, () => { c.moveTo(cx + s * w / 2, cy); c.lineTo(cx + s * w / 2, t + h - corner); c.quadraticCurveTo(cx + s * w / 2, t + h, cx + s * (w / 2 - corner), t + h); c.lineTo(cx, t + h) })
      const y = s < 0 ? t : t + h, d = -s // from this goal towards the middle
      const area = (half: number, deep: number, wait: number) => line(wait, w, () => { c.moveTo(cx - half * w, y); c.lineTo(cx - half * w, y + d * (deep * h - corner)); c.quadraticCurveTo(cx - half * w, y + d * deep * h, cx - half * w + corner, y + d * deep * h); c.lineTo(cx + half * w - corner, y + d * deep * h); c.quadraticCurveTo(cx + half * w, y + d * deep * h, cx + half * w, y + d * (deep * h - corner)); c.lineTo(cx + half * w, y) })
      area(0.31, 0.17, 0.75); area(0.18, 0.07, 0.95)
      // the penalty arc runs from one side of the box edge to the other, so it meets the box
      const delta = 0.055 * h
      if (delta < ring) {
        const a = Math.asin(delta / ring)
        line(1.15, ring * (Math.PI - 2 * a), () => {
          if (d > 0) c.arc(cx, y + 0.115 * h, ring, a, Math.PI - a)
          else c.arc(cx, y - 0.115 * h, ring, Math.PI + a, Math.PI * 2 - a)
        })
      }
      this.goalNet(c, l, w, y, -d, this.net[s < 0 ? 0 : 1], clamp((age - 1) / 0.6))
    }

    if (this.trail.length > 2) { // where it has just been
      for (let i = 1; i < this.trail.length; i++) {
        c.beginPath(); c.moveTo(...(this.trail[i - 1] as [number, number])); c.lineTo(...(this.trail[i] as [number, number]))
        c.strokeStyle = `rgb(34 197 94 / ${0.6 * (i / this.trail.length) ** 2})`; c.lineWidth = r * 0.22 * (i / this.trail.length); c.stroke()
      }
    }
    for (const m of this.marks) { // each touch
      const k = (this.time - m.t) / 0.9; if (k > 1) continue
      c.beginPath(); c.arc(m.x, m.y, r * (0.7 + 1.6 * k), 0, 7); c.strokeStyle = `rgb(34 197 94 / ${0.7 * (1 - k)})`; c.lineWidth = 3 * (1 - k); c.stroke()
    }

    const up = 1 + Math.max(0, this.z) * 0.17, off = r * (0.16 + this.z * 0.6)
    c.save(); c.translate(this.x + off, this.y + off * 1.15)
    const shadow = c.createRadialGradient(0, 0, r * 0.2, 0, 0, r * (1.12 + this.z * 0.2))
    shadow.addColorStop(0, `rgb(0 0 0 / ${0.6 / (1 + this.z * 0.6)})`); shadow.addColorStop(1, 'rgb(0 0 0 / 0)')
    c.fillStyle = shadow; c.fillRect(-r * 3, -r * 3, r * 6, r * 6); c.restore()
    drawBall(c, this.x, this.y, r * up, this.turn)
  }

  /** The net behind a goal, from above. It swells when the ball goes in. */
  private goalNet(c: CanvasRenderingContext2D, l: number, w: number, y: number, side: number, shake: number, shown: number) {
    if (!shown) return
    const a = l + MOUTH[0] * w, b = l + MOUTH[1] * w, deep = this.h * 0.062, n = 12, m = 5
    const bulge = (u: number, v: number) => shake * deep * 0.75 * Math.sin(Math.PI * u) * v * (0.75 + 0.25 * Math.sin(this.since * 26))
    const put = (u: number, v: number): [number, number] => [a + (b - a) * u, y + side * (deep * v * shown + bulge(u, v))]
    c.save(); c.lineWidth = 1; c.strokeStyle = 'rgb(226 234 255 / .34)'
    for (let i = 0; i <= n; i++) { c.beginPath(); for (let j = 0; j <= m; j++) c.lineTo(...put(i / n, j / m)); c.stroke() }
    for (let j = 1; j <= m; j++) { c.beginPath(); for (let i = 0; i <= n; i++) c.lineTo(...put(i / n, j / m)); c.stroke() }
    c.strokeStyle = '#fff'; c.lineWidth = Math.max(3, this.w * 0.007); c.beginPath(); c.moveTo(a, y); c.lineTo(b, y); c.stroke()
    c.fillStyle = '#fff'; for (const x of [a, b]) { c.beginPath(); c.arc(x, y, Math.max(4, this.w * 0.0085), 0, 7); c.fill() }
    c.restore()
  }
}
