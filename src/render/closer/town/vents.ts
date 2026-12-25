import { hash32 } from '../../../sim/rng'
import { ERA } from '../../../systems/world/config'
import { STATUS } from '../layers'
import { VENT, VENTS } from '../life/life.constants'
import { boxOf } from '../land/field'
import { QUARTER } from '../plan/streets.constants'
import type { Site } from './stand'

/* One hearth in so many shows its smoke. */
const HEARTHS = 3
const HEARTHS_LATE = 7
const LOOK = 6

/* Finds the chimneys that smoke: the highest point of every works of the machine ages, then of some of the houses that still burn wood or coal. Gives how many there are. */
export function findVents(site: Site, out: Int16Array): number {
  return ventsOf(site, out, false, ventsOf(site, out, true, 0))
}

function ventsOf(site: Site, out: Int16Array, works: boolean, from: number): number {
  const { plan, town } = site
  let n = from
  for (let k = 0; k < town.count && n < VENTS; k++) {
    const era = town.eras[k]
    const smokes = works
      ? plan.lots[k].quarter === QUARTER.works && (era === ERA.industrial || era === ERA.space)
      : plan.lots[k].quarter !== QUARTER.works && era <= ERA.industrial && town.era <= ERA.space && hash32(plan.seed, 7700 + k) % (town.era >= ERA.industrial ? HEARTHS_LATE : HEARTHS) === 0
    const cell = smokes && town.status[k] === STATUS.built && town.rise[k] >= 1 ? highest(site, k) : -1
    if (cell >= 0) {
      out[n * 3] = cell % site.f.w
      out[n * 3 + 1] = Math.floor(cell / site.f.w) - site.f.top[cell]
      out[n * 3 + 2] = works ? VENT.works : VENT.hearth
      n++
    }
  }
  return n
}

/* The cell of the highest point of a lot's house, -1 where none is seen. */
function highest(site: Site, k: number): number {
  const { f, plan } = site
  const { i0, i1, j0, j1 } = boxOf(f, plan.lots[k].x, plan.lots[k].y, LOOK, LOOK)
  let top = -1
  let cell = -1
  for (let j = j0; j < j1; j++) {
    for (let i = i0; i < i1; i++) {
      const c = j * f.w + i
      if (f.owner[c] === k + 1 && f.top[c] > top) {
        top = f.top[c]
        cell = c
      }
    }
  }
  return cell
}
