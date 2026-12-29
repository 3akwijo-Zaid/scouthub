/** Chart colours and axes, from the tokens in src/styles/index.css (Recharts needs plain values). */
const INK = '#eef2f8'
const MUTED = '#9cacd0'

/** Checked for colour-blind readers and contrast on the dark background; charts with several series also vary the shape. */
export const SERIES = ['#128a42', '#5a8af0', '#cf8f22', '#d9558b']
export const SHAPES = ['circle', 'square', 'triangle', 'diamond'] as const
export const BAR_COLOR = '#5583e6'

export const AXIS = { stroke: 'rgba(138,156,196,0.45)', tick: { fill: MUTED, fontSize: 12 }, tickLine: false }
export const GRID = { stroke: 'rgba(138,156,196,0.16)' }
export const TOOLTIP = {
  contentStyle: { background: '#0f1628', border: '1px solid rgba(138,156,196,0.35)', borderRadius: 7, color: INK, fontSize: 13 },
  itemStyle: { color: INK },
  labelStyle: { color: INK, fontWeight: 600 },
  cursor: { fill: 'rgba(138,156,196,0.14)', stroke: 'rgba(138,156,196,0.4)' },
}
