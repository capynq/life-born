import type { Region } from '../../engine/region'
import { civNumbers, numbersDigest } from '../../systems/civ/digest'
import { civStateOf, civWorldOf } from './state'

/* The digest the resume and golden tests pin: the model's numbers (civNumbers: no watch, asks or commands) and the sim graph's inputs per light (system, place, richness, galaxy key, open, host, closed, linked), the origin and the minds runs. */
export function civDigestOf(region: Region): string {
  const state = civStateOf(region)
  const w = civWorldOf(region)
  if (w === null) {
    return `none:${state.origin}`
  }
  const g = w.graph
  const out = civNumbers(w)
  out.push(state.origin, g.n, g.period)
  for (let i = 0; i < g.n; i++) {
    out.push(g.sys[i], g.x[i], g.y[i], g.rich[i], g.galaxy[i], g.open[i], state.host[i], state.closed[i], state.linked[i] ?? 0)
  }
  for (const key of Object.keys(state.runs).sort()) {
    out.push(...key.split(':').map(Number), state.runs[key])
  }
  return numbersDigest(out)
}
