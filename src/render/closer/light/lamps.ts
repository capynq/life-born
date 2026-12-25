import { ERA } from '../../../systems/world/config'
import { cellAt, type Field } from '../land/field'
import type { Site } from '../town/stand'
import { WAY } from '../plan/streets.constants'
import type { Picture } from './picture'

/* Units between the lights along a street, and how far each throws its light, by age (systems/world ERA): a few fires at first, then lanterns, then lamps on every street. */
const APART = [0, 30, 20, 13, 9, 9, 10, 12] as const
const THROW = [7, 5, 5, 5.2, 5.6, 5.8, 5.4, 5.4] as const
/* The same by the way: the broad streets are chains of light, the lanes nearly dark. `side`: lamps on both edges, that far from the middle. */
const LIT_WAY: Readonly<Record<number, { apart: number; reach: number; side: number }>> = {
  [WAY.main]: { apart: 0.75, reach: 1, side: 0 },
  [WAY.grand]: { apart: 0.55, reach: 1.15, side: 4.6 },
  [WAY.quay]: { apart: 1.1, reach: 0.9, side: 0 },
  [WAY.street]: { apart: 2.6, reach: 0.72, side: 0 },
  [WAY.ring]: { apart: 1.9, reach: 0.8, side: 0 },
  [WAY.lane]: { apart: 4.4, reach: 0.66, side: 0 },
}

/* Brightens the picture round a light that stands `up` over a cell: near it most, and only what lies about as near the viewer as the light does. */
function pool(f: Field, p: Picture, c: number, up: number, reach: number, out: Uint8Array): void {
  const x = c % f.w
  const row = (c / f.w) | 0
  const y = row - f.top[c]
  const r2 = reach * reach
  for (let j = Math.max(0, Math.ceil(y - reach - up)); j <= Math.min(p.h - 1, y + reach * 0.75); j++) {
    for (let i = Math.max(0, Math.ceil(x - reach)); i <= Math.min(p.w - 1, x + reach); i++) {
      const o = j * p.w + i
      const deep = ((p.cell[o] / f.w) | 0) - row
      const high = p.high[o] - f.top[c]
      const d2 = (i - x) ** 2 + (deep * 1.33) ** 2 + (high - up) ** 2 * 0.6
      if (d2 >= r2) {
        continue
      }
      const step = d2 < r2 * 0.12 ? 3 : d2 < r2 * 0.42 ? 2 : 1
      if (step > out[o]) {
        out[o] = step
      }
    }
  }
}

export function layLamps(site: Site, p: Picture, out: Uint8Array): void {
  const { f, plan, town } = site
  out.fill(0)
  if (town.peopled === 0) {
    return
  }
  const reach = THROW[town.era]
  const mid = cellAt(f, plan.centre.x, plan.centre.y)
  if (mid >= 0) {
    pool(f, p, mid, 3, reach * 1.7, out)
  }
  const crown = cellAt(f, plan.crown.x, plan.crown.y + plan.crown.r * 0.8)
  if (crown >= 0 && town.era >= ERA.industrial && town.peopled > plan.crown.walk) {
    pool(f, p, crown, 3, reach * 2.2, out)
  }
  const apart = APART[town.era]
  if (apart === 0) {
    return
  }
  plan.ways.forEach((way, w) => {
    const lit = LIT_WAY[way.kind]
    if (way.kind === WAY.ring && town.era < ERA.industrial) {
      return
    }
    const broad = town.era >= ERA.industrial ? lit.side : 0
    const gap = Math.max(1, Math.round((lit.apart * apart) / 2))
    for (let k = 2 + (w % gap); k < way.x.length; k += gap) {
      const near = Math.hypot(way.x[k] - plan.centre.x, way.y[k] - plan.centre.y) < town.reach * 1.1
      if (!near || (way.kind !== WAY.ring && (way.need[k] === 0 || way.need[k] > town.peopled))) {
        continue
      }
      const next = Math.min(way.x.length - 1, k + 1)
      const [dx, dy] = [way.x[next] - way.x[k], way.y[next] - way.y[k]]
      const len = Math.hypot(dx, dy) || 1
      const side = broad * ((k / gap) & 1 ? 1 : -1)
      const c = cellAt(f, way.x[k] - (dy / len) * side, way.y[k] + (dx / len) * side)
      if (c >= 0) {
        pool(f, p, c, 3, reach * lit.reach, out)
      }
    }
  })
}
