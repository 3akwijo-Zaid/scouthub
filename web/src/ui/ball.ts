/** A football drawn on a canvas: the 32 panels of a real one, turned in three dimensions. No picture is loaded. */
export type Vec = readonly [number, number, number]
/** Rows of the rotation matrix. */
export type Turn = readonly [Vec, Vec, Vec]

const unit = ([x, y, z]: Vec): Vec => { const n = Math.hypot(x, y, z); return [x / n, y / n, z / n] }
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

const PHI = (1 + Math.sqrt(5)) / 2
// the twelve black panels sit on the corners of an icosahedron
const CENTRES: Vec[] = [-1, 1].flatMap((a) => [-PHI, PHI].flatMap((b): Vec[] => [[0, a, b], [a, b, 0], [b, 0, a]])).map(unit)
const near = (a: Vec) => CENTRES.filter((b) => b !== a && dot(a, b) > 0.4)
const third = (a: Vec, b: Vec): Vec => unit([(2 * a[0] + b[0]) / 3, (2 * a[1] + b[1]) / 3, (2 * a[2] + b[2]) / 3])

/** Points between two corners, on the surface. */
function arc(a: Vec, b: Vec, n: number): Vec[] {
  return Array.from({ length: n }, (_, i) => { const t = i / n; return unit([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]) })
}

/** Outline of each black panel, corners in order around its centre. */
const PANELS = CENTRES.map((c) => {
  const corners = near(c).map((n) => third(c, n))
  const u = unit([corners[0][0] - c[0] * dot(corners[0], c), corners[0][1] - c[1] * dot(corners[0], c), corners[0][2] - c[2] * dot(corners[0], c)])
  const v: Vec = [c[1] * u[2] - c[2] * u[1], c[2] * u[0] - c[0] * u[2], c[0] * u[1] - c[1] * u[0]]
  corners.sort((p, q) => Math.atan2(dot(p, v), dot(p, u)) - Math.atan2(dot(q, v), dot(q, u)))
  return { centre: c, outline: corners.flatMap((p, i) => arc(p, corners[(i + 1) % 5], 4)) }
})
/** Seams between two white panels. */
const SEAMS = CENTRES.flatMap((a, i) => near(a).filter((b) => CENTRES.indexOf(b) > i).map((b) => [...arc(third(a, b), third(b, a), 5), third(b, a)]))

export const START: Turn = [[0.86, 0.1, 0.5], [-0.28, 0.91, 0.3], [-0.42, -0.4, 0.81]].map((r) => unit(r as unknown as Vec)) as unknown as Turn

/** Turns the ball by ``angle`` around an axis of the screen (x right, y down, z towards the reader). */
export function turned(m: Turn, axis: Vec, angle: number): Turn {
  if (!angle) return m
  const [x, y, z] = unit(axis), c = Math.cos(angle), s = Math.sin(angle), k = 1 - c
  const r: Turn = [[c + x * x * k, x * y * k - z * s, x * z * k + y * s], [y * x * k + z * s, c + y * y * k, y * z * k - x * s], [z * x * k - y * s, z * y * k + x * s, c + z * z * k]]
  const col = (i: number): Vec => [m[0][i], m[1][i], m[2][i]]
  const out = r.map((row) => [dot(row, col(0)), dot(row, col(1)), dot(row, col(2))] as Vec)
  // rounding adds up over thousands of frames
  const a = unit(out[0]), d = dot(a, out[1]), b = unit([out[1][0] - a[0] * d, out[1][1] - a[1] * d, out[1][2] - a[2] * d])
  return [a, b, [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]]
}

/** Rolls without slipping over a floor seen from above. */
export const rolled = (m: Turn, dx: number, dy: number, radius: number): Turn => {
  const d = Math.hypot(dx, dy)
  return d < 1e-6 ? m : turned(m, [-dy, dx, 0], d / radius)
}

export function drawBall(c: CanvasRenderingContext2D, x: number, y: number, r: number, m: Turn) {
  const put = (p: Vec): Vec => [dot(m[0], p), dot(m[1], p), dot(m[2], p)]
  c.save()
  c.translate(x, y)
  c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.clip()
  const skin = c.createRadialGradient(-r * 0.38, -r * 0.46, r * 0.08, -r * 0.1, -r * 0.12, r * 1.15)
  skin.addColorStop(0, '#ffffff'); skin.addColorStop(0.45, '#eef2fb'); skin.addColorStop(0.8, '#b9c4de'); skin.addColorStop(1, '#7f8db3')
  c.fillStyle = skin; c.fillRect(-r, -r, 2 * r, 2 * r)

  c.lineCap = 'round'; c.lineJoin = 'round'
  for (const seam of SEAMS) {
    const points = seam.map(put)
    if (points[2][2] < -0.05) continue
    c.beginPath()
    points.forEach((p, i) => { if (i) c.lineTo(p[0] * r, p[1] * r); else c.moveTo(p[0] * r, p[1] * r) })
    c.strokeStyle = `rgb(60 74 112 / ${0.22 + 0.4 * Math.max(0, points[2][2])})`; c.lineWidth = Math.max(0.6, r * 0.026); c.stroke()
  }
  for (const { centre, outline } of PANELS) {
    if (put(centre)[2] < -0.42) continue
    c.beginPath()
    outline.forEach((q, i) => {
      let [px, py, pz] = put(q)
      if (pz < 0) { const n = Math.hypot(px, py) || 1; px /= n; py /= n; pz = 0 } // past the edge: it follows the rim
      if (i) c.lineTo(px * r, py * r); else c.moveTo(px * r, py * r)
    })
    c.closePath(); c.fillStyle = '#10172c'; c.fill()
    c.strokeStyle = 'rgb(160 176 220 / .35)'; c.lineWidth = Math.max(0.5, r * 0.018); c.stroke()
  }
  // the light falls from the top left, over the black panels too
  const shade = c.createRadialGradient(-r * 0.34, -r * 0.4, r * 0.2, 0, 0, r)
  shade.addColorStop(0, 'rgb(255 255 255 / .2)'); shade.addColorStop(0.4, 'rgb(255 255 255 / 0)'); shade.addColorStop(0.74, 'rgb(8 14 36 / .16)'); shade.addColorStop(1, 'rgb(8 14 36 / .68)')
  c.fillStyle = shade; c.fillRect(-r, -r, 2 * r, 2 * r)
  c.restore()
}
