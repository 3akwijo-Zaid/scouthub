import { drawBall, START, turned, type Turn } from '@/ui/ball'

/**
 * A ball that flies into the net, seen from behind the goal. The net is a sheet of threads tied to each other:
 * the ball pushes it, the threads pull back. Lengths are in ball radii, seconds in seconds.
 */
const COLS = 27, ROWS = 21, CELL = 0.62
const FLIGHT = 0.62, PUSH = 0.44, HOLD = 0.16
export const IMPACT = FLIGHT
const DEPTH = 2.5

const out = (t: number) => 1 - (1 - t) ** 3
const clamp = (t: number) => Math.max(0, Math.min(1, t))

interface Drop { x: number; y: number; z: number; vx: number; vy: number; vz: number }

export class NetScene {
  time = 0
  private p = new Float32Array(COLS * ROWS * 3)
  private old = new Float32Array(COLS * ROWS * 3)
  private turn: Turn = START
  private ball = { x: -5, y: 3, z: -26 }
  private drops: Drop[] = []
  private burst = false
  private random: () => number

  constructor(random = Math.random) {
    this.random = random
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) this.p.set(this.home(i, j), (j * COLS + i) * 3)
    this.old.set(this.p)
    for (let k = 0; k < 30; k++) this.relax() // hangs before the ball comes
    this.old.set(this.p)
  }

  /** Where a knot is tied: the sheet leans back a little, like behind a real goal. */
  private home(i: number, j: number): [number, number, number] {
    const x = (i - (COLS - 1) / 2) * CELL, y = (j - (ROWS - 1) / 2) * CELL
    return [x, y, -0.16 * y + 0.25 * Math.sin(x * 0.5) * Math.cos(y * 0.35)]
  }

  private place() {
    const t = this.time, b = this.ball
    if (t < FLIGHT) {
      const k = t / FLIGHT
      b.x = -6.5 * (1 - k) ** 1.25; b.y = 2.4 * (1 - k) - 2.1 * Math.sin(Math.PI * k); b.z = -30 * (1 - k) - 1
      return
    }
    const push = clamp((t - FLIGHT) / PUSH), gone = Math.max(0, t - FLIGHT - PUSH - HOLD), back = clamp(gone / 0.55)
    b.z = -1 + (DEPTH + 1) * out(push) - (DEPTH + 0.6) * back * back * (3 - 2 * back)
    b.x = 0.28 * out(push); b.y = -0.12 * Math.sin(Math.PI * push) + 6.5 * gone * gone // then it drops behind the line
  }

  private relax() {
    const { p } = this, b = this.ball
    const tie = (a: number, c: number) => {
      const dx = p[c] - p[a], dy = p[c + 1] - p[a + 1], dz = p[c + 2] - p[a + 2]
      const d = Math.hypot(dx, dy, dz) || 1e-6, k = d > CELL ? 0.42 * (d - CELL) / d : 0
      p[a] += dx * k; p[a + 1] += dy * k; p[a + 2] += dz * k; p[c] -= dx * k; p[c + 1] -= dy * k; p[c + 2] -= dz * k
    }
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
      const a = (j * COLS + i) * 3
      if (i + 1 < COLS) tie(a, a + 3)
      if (j + 1 < ROWS) tie(a, a + COLS * 3)
    }
    for (let a = 0; a < p.length; a += 3) {
      const dx = p[a] - b.x, dy = p[a + 1] - b.y, dz = p[a + 2] - b.z, d = Math.hypot(dx, dy, dz)
      if (d < 1.03 && d > 0) { const k = 1.03 / d; p[a] = b.x + dx * k; p[a + 1] = b.y + dy * k; p[a + 2] = b.z + dz * k }
    }
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
      if (i % (COLS - 1) && j % (ROWS - 1)) continue
      p.set(this.home(i, j), (j * COLS + i) * 3)
    }
  }

  /** One fixed step of 1/120 s. */
  private tick() {
    const dt = 1 / 120, { p, old, ball } = this
    const was = { ...ball }
    this.time += dt
    this.place()
    const speed = Math.hypot(ball.x - was.x, ball.y - was.y, (ball.z - was.z) * 0.6)
    this.turn = turned(this.turn, [-0.8, 0.55, 0.2], Math.min(0.16, speed * 0.55) + 0.0012)
    for (let a = 0; a < p.length; a++) {
      const v = (p[a] - old[a]) * 0.985
      old[a] = p[a]
      p[a] += v + (a % 3 === 1 ? 3 * dt * dt : 0)
    }
    for (let k = 0; k < 7; k++) this.relax()
    if (!this.burst && this.time >= FLIGHT + 0.04) {
      this.burst = true // the net was wet: the shock throws the drops off
      for (let k = 0; k < 90; k++) {
        const a = this.random() * Math.PI * 2, r = 0.9 + this.random() * 3.4, s = 2.4 + this.random() * 6
        this.drops.push({ x: ball.x + Math.cos(a) * r, y: ball.y + Math.sin(a) * r, z: 0.4, vx: Math.cos(a) * s * 0.7, vy: Math.sin(a) * s * 0.7 - 2, vz: 3 + this.random() * 6 })
      }
    }
    for (const d of this.drops) { d.vy += 11 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt }
  }

  /** The ball has let go of the net and falls: the way is clear for the scorer. */
  get clear() { return this.time > FLIGHT + PUSH + HOLD + 0.12 }

  /** Moves on by ``dt`` seconds of film; the impact plays slower. */
  step(dt: number) {
    const slow = this.time > FLIGHT && this.time < FLIGHT + PUSH + HOLD ? 0.62 : 1
    for (let n = Math.min(24, Math.round(dt * slow * 120)); n > 0; n--) this.tick()
  }

  /** Straight to the ball held in the net, for those who asked for less motion. */
  still() { while (this.time < FLIGHT + PUSH + 0.1) this.tick(); this.drops = [] }

  draw(c: CanvasRenderingContext2D, w: number, h: number) {
    const { p, ball } = this
    const eye = 9.5, zoom = Math.max(w / 11.5, h / 10) * eye, cx = w * (h > w ? 0.4 : 0.48), cy = h * (h > w ? 0.4 : 0.46)
    const lean = 0.2, cl = Math.cos(lean), sl = Math.sin(lean)
    /** Perspective from behind the goal, a little to the side. */
    const see = (x: number, y: number, z: number): [number, number, number] => {
      const X = x * cl + z * sl, Z = z * cl - x * sl, k = zoom / Math.max(1.2, eye - Z)
      return [cx + X * k, cy + y * k, k]
    }
    c.clearRect(0, 0, w, h)
    const [bx, by, bk] = see(ball.x, ball.y, ball.z)

    if (this.time < FLIGHT) { // the trail it leaves in the floodlights
      for (let i = 9; i > 0; i--) {
        const k = Math.max(0, this.time - i * 0.018) / FLIGHT
        const [x, y, s] = see(-6.5 * (1 - k) ** 1.25, 2.4 * (1 - k) - 2.1 * Math.sin(Math.PI * k), -30 * (1 - k) - 1)
        c.beginPath(); c.arc(x, y, s * (1 - i * 0.06), 0, 7); c.fillStyle = `rgb(214 226 255 / ${0.05 * (1 - i / 10)})`; c.fill()
      }
    }
    drawBall(c, bx, by, bk, this.turn)

    const seen: number[] = []
    for (let a = 0; a < p.length; a += 3) seen.push(...see(p[a], p[a + 1], p[a + 2]))
    const thread = (ids: number[], dx: number, dy: number, colour: (z: number) => string, width: number) => {
      for (let n = 0; n < ids.length - 1; n++) {
        const a = ids[n] * 3, b = ids[n + 1] * 3, before = ids[Math.max(0, n - 1)] * 3, after = ids[Math.min(ids.length - 1, n + 2)] * 3
        c.beginPath(); c.moveTo(seen[a] + dx, seen[a + 1] + dy)
        // a smooth curve through the knots
        c.bezierCurveTo(seen[a] + (seen[b] - seen[before]) / 6 + dx, seen[a + 1] + (seen[b + 1] - seen[before + 1]) / 6 + dy,
          seen[b] - (seen[after] - seen[a]) / 6 + dx, seen[b + 1] - (seen[after + 1] - seen[a + 1]) / 6 + dy, seen[b] + dx, seen[b + 1] + dy)
        c.strokeStyle = colour(p[a + 2]); c.lineWidth = Math.max(0.8, seen[a + 2] * width); c.stroke()
      }
    }
    const lines = [
      ...Array.from({ length: ROWS }, (_, j) => Array.from({ length: COLS }, (_, i) => j * COLS + i)),
      ...Array.from({ length: COLS }, (_, i) => Array.from({ length: ROWS }, (_, j) => j * COLS + i)),
    ]
    c.lineCap = 'round'
    if (this.time > FLIGHT - 0.03) { // shadow of the threads on the leather
      c.save(); c.beginPath(); c.arc(bx, by, bk * 0.995, 0, 7); c.clip()
      for (const l of lines) thread(l, bk * 0.05, bk * 0.075, () => 'rgb(10 18 44 / .3)', 0.05)
      c.restore()
    }
    // once the ball has dropped, the threads fade a little in front of the scorer's face
    const calm = 1 - 0.45 * clamp((this.time - FLIGHT - PUSH - HOLD) / 0.8)
    for (const l of lines) thread(l, 0, 0, (z) => `rgb(236 242 255 / ${(0.2 + 0.72 * clamp((z + 0.9) / 2.6)) * calm})`, 0.04)
    for (const d of this.drops) {
      const [x, y, k] = see(d.x, d.y, d.z)
      if (d.z < 9 && y < h + 20) { c.beginPath(); c.ellipse(x, y, k * 0.022, k * 0.034, Math.atan2(d.vy, d.vx) + Math.PI / 2, 0, 7); c.fillStyle = 'rgb(226 236 255 / .8)'; c.fill() }
    }
  }
}
