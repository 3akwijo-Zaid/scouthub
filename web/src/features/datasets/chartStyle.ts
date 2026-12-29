/** Chart colours and axes, from the tokens in src/styles/index.css (Recharts needs plain values). */
const INK = '#26141d'
const MUTED = '#61545c'

/** Checked for colour-blind readers and contrast on white; charts with several series also vary the shape. */
export const SERIES = ['#96284f', '#3f8fc9', '#c07f0a', '#1f8a5b']
export const SHAPES = ['circle', 'square', 'triangle', 'diamond'] as const
export const BAR_COLOR = '#1e6296'

export const AXIS = { stroke: 'rgba(70,92,112,0.45)', tick: { fill: MUTED, fontSize: 12 }, tickLine: false }
export const GRID = { stroke: 'rgba(70,92,112,0.16)' }
export const TOOLTIP = {
  contentStyle: { background: '#fff', border: '1px solid rgba(70,92,112,0.35)', borderRadius: 7, color: INK, fontSize: 13 },
  itemStyle: { color: INK },
  labelStyle: { color: INK, fontWeight: 600 },
  cursor: { fill: 'rgba(151,200,232,0.25)', stroke: 'rgba(70,92,112,0.4)' },
}
