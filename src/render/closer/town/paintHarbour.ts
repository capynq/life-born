import { ERA } from '../../../systems/world/config'
import { mast } from '../build/body'
import { FACADE } from '../build/facade'
import { cellAt, ROOF, stampPole, stampPrism } from '../land/field'
import { SHORE } from '../land/landform.constants'
import { unitOf } from '../land/noise'
import { M } from '../mats.constants'
import { WAY } from '../plan/streets.constants'
import { isDead } from '../ruin/decay'
import { OWNER, USED, type AirDot, type Site } from './stand'

const BETWEEN = [99, 9, 6, 5, 6, 8, 9, 9] as const
const PIER = [0, 10, 14, 18, 24, 22, 20, 20] as const

/* A boat at rest or under way: its hull along `a`, with the rig of its age. */
export function boat(site: Site, x: number, y: number, a: number, long: number, k: number): void {
  const { f, town } = site
  const [ux, uy] = [Math.cos(a), Math.sin(a)]
  const owner = OWNER.boat + k
  const steel = town.era >= ERA.industrial
  stampPrism(f, { x, y, ux, uy, hw: long, hd: Math.max(0.9, long * 0.3), floor: 0, wall: steel ? 3 : 2, roof: ROOF.flat, rise: 0, matWall: steel ? M.steelB : M.timberDark, matTop: steel ? M.metalB : M.timber, owner })
  if (steel) {
    stampPrism(f, { x: x - ux * long * 0.55, y: y - uy * long * 0.55, ux, uy, hw: long * 0.24, hd: 1, floor: 3, wall: 3, roof: ROOF.flat, rise: 0, matWall: M.plasterA, matTop: M.peopleA, pattern: FACADE.ribbon, owner })
  } else if (long > 1.8) {
    mast(f, x, y, 2, 5 + Math.round(long * 1.6), (k & 1) === 0 ? M.canvas : M.peopleA, owner)
  }
}

/* The harbour: piers run out from the quay where the water is deep enough, boats lie along them, and cranes stand over the ones of the later ages. */
export function paintHarbour(site: Site): void {
  const { f, land, plan, town, used } = site
  let n = 0
  for (const way of plan.ways) {
    if (way.kind !== WAY.quay || town.era === ERA.camps) {
      continue
    }
    for (let k = 3; k + 2 < way.x.length; k += BETWEEN[town.era]) {
      if (way.need[k] === 0 || way.need[k] > town.count) {
        break
      }
      const [x, y] = [way.x[k], way.y[k]]
      const gx = land.water(x + 6, y) - land.water(x - 6, y)
      const gy = land.water(x, y + 6) - land.water(x, y - 6)
      const g = Math.hypot(gx, gy) || 1
      const [ux, uy] = [gx / g, gy / g]
      const long = PIER[town.era] * (0.65 + unitOf(plan.seed, 800 + n) * 0.5)
      if (land.water(x + ux * long, y + uy * long) < SHORE + 0.02) {
        continue
      }
      const c = cellAt(f, x + ux * (long / 2 + 1), y + uy * (long / 2 + 1))
      if (c < 0 || used[c] === USED.way) {
        continue
      }
      const wide = town.era >= ERA.industrial ? 2 : 1.1
      stampPrism(f, { x: x + ux * (long / 2 + 1), y: y + uy * (long / 2 + 1), ux, uy, hw: long / 2 + 1, hd: wide, floor: 0, wall: 2, roof: ROOF.flat, rise: 0, matWall: M.timberDark, matTop: town.era >= ERA.industrial ? M.concreteB : M.timber, pattern: FACADE.stilts, owner: OWNER.pier })
      for (const side of [1, -1]) {
        const u = unitOf(plan.seed, 820 + n * 3 + side)
        if (u < 0.72 && !isDead(town)) {
          const size = (town.era >= ERA.industrial ? 4 : 1.7) + u * 2.6
          const d = long * (0.45 + u * 0.5)
          boat(site, x + ux * d - uy * side * (wide + 1 + size * 0.3), y + uy * d + ux * side * (wide + 1 + size * 0.3), Math.atan2(uy, ux), size, n * 2 + (side > 0 ? 1 : 0))
        }
      }
      if (town.era >= ERA.industrial && (n & 1) === 0 && !isDead(town)) {
        crane(site, x + ux * long * 0.5, y + uy * long * 0.5, OWNER.pier + n)
      }
      n++
    }
  }
}

/* A crane over a pier: its mast stands on the ground, its arm hangs in the air. */
function crane(site: Site, x: number, y: number, key: number): void {
  const dots: AirDot[] = []
  site.air.set(key, dots)
  stampPole(site.f, { x, y, floor: 2 }, 13, M.crane, OWNER.pier + 1, 2)
  for (let k = -3; k <= 9; k++) {
    dots.push({ x: x + k, y, z: 14, mat: k === -3 ? M.dark : M.crane })
  }
  for (let z = 7; z < 14; z++) {
    dots.push({ x: x + 7, y, z, mat: M.dark })
  }
}
