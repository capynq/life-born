import { ERA } from '../../../systems/world/config'
import { treesOf } from '../build/style'
import { cellAt, stampCrown, touches } from '../land/field'
import { unitOf } from '../land/noise'
import { M } from '../mats.constants'
import { FAMILY } from '../types'
import { dab, nearTown, wayStands } from './dab'
import { OWNER, USED, type Site } from '../town/stand'
import { WAY, WAY_HALF } from '../plan/streets.constants'
import type { Common, Way } from '../plan/streets'

/* One strip along a way: how far from its middle, how wide, and what it is made of. */
interface Strip {
  at: number
  half: number
  mat: number
  /* Drawn on every so many steps only, as the marks on a road are. */
  every?: number
}

const both = (at: number, half: number, mat: number, every?: number): Strip[] => [{ at, half, mat, every }, { at: -at, half, mat, every }]

/* How a broad way of an age is laid out across: walks, roads, rails and green, from the middle out. */
function stripsOf(site: Site, way: Way): Strip[] {
  const { era, family } = site.town
  const stone = family === FAMILY.sandcourt || family === FAMILY.tidewright ? M.paving : M.cobble
  const green = era >= ERA.interstellar ? M.garden : M.tramBed
  if (way.kind === WAY.grand) {
    if (era === ERA.industrial) {
      return [{ at: 0, half: 6, mat: M.paving }, ...both(2.6, 1.7, stone), { at: 0, half: 1.4, mat: M.cobble }, ...both(0.8, 0.3, M.rail)]
    }
    return era === ERA.space ? [{ at: 0, half: 6, mat: M.paving }, ...both(2.8, 1.8, M.asphalt), { at: 0, half: 1.4, mat: green }, ...both(0.7, 0.3, M.rail)] : [{ at: 0, half: 6, mat: M.garden }, ...both(3.6, 1.1, M.paving), { at: 0, half: 1.2, mat: M.shallow }]
  }
  if (way.kind === WAY.ring) {
    return [{ at: 0, half: 4.2, mat: M.garden }, { at: 0, half: 1.6, mat: era === ERA.space ? M.asphalt : stone }]
  }
  return era === ERA.industrial || era === ERA.space ? [{ at: 0, half: 0.4, mat: M.rail }] : []
}

function layStrip(site: Site, way: Way, s: Strip): void {
  for (let k = 0; k + 1 < way.x.length; k++) {
    if (!nearTown(site, way.x[k], way.y[k]) || (way.kind !== WAY.ring && !wayStands(site, way, k)) || (s.every !== undefined && k % s.every === 0)) {
      continue
    }
    if (!touches(site.f, way.x[k], way.y[k], 10)) {
      continue
    }
    const [dx, dy] = [way.x[k + 1] - way.x[k], way.y[k + 1] - way.y[k]]
    const len = Math.hypot(dx, dy) || 1
    for (const t of [0, 0.5]) {
      dab(site, way.x[k] + dx * t - (dy / len) * s.at, way.y[k] + dy * t + (dx / len) * s.at, s.half, s.mat, way.over[k])
    }
  }
}

/* The broad streets of the ages of machines, and the green ring where the wall was. */
export function layParts(site: Site): void {
  for (const kind of [WAY.ring, WAY.grand, WAY.main]) {
    for (const way of site.plan.ways.filter((w) => w.kind === kind)) {
      stripsOf(site, way).forEach((s) => layStrip(site, way, s))
    }
  }
  const { plan, town } = site
  if (town.count > plan.crown.walk) {
    dab(site, plan.crown.x, plan.crown.y, plan.crown.r, town.era >= ERA.interstellar ? M.garden : M.paving, false)
  }
  plan.parks.filter((c) => town.count > c.walk).forEach((c) => park(site, c))
}

function park(site: Site, c: Common): void {
  dab(site, c.x, c.y, c.r, M.grassB, false)
  dab(site, c.x + c.r * 0.2, c.y + c.r * 0.1, c.r * 0.36, M.shallow, false)
  for (let k = 0; k < 40; k++) {
    const a = (k / 40) * Math.PI * 2
    dab(site, c.x + Math.cos(a) * c.r * 0.7, c.y + Math.sin(a) * c.r * 0.62, 0.6, M.path, false)
  }
}

const treeOf = (family: number, k: number): number => treesOf(family)[(k & 7) === 0 ? 2 : k & 1]

/* Trees in rows along the broad streets and the ring, and in loose stands in the parks. Those on the viewer's side of a street stay small, so the street is seen. */
export function plantBroad(site: Site): void {
  const { f, plan, town } = site
  if (town.era < ERA.industrial) {
    return
  }
  const plant = (x: number, y: number, r: number, high: number, k: number): void => {
    const c = cellAt(f, x, y)
    const own = OWNER.tree + (k & 1023)
    if (c >= 0 && (f.owner[c] === 0 || f.owner[c] === own) && site.used[c] === USED.way) {
      stampCrown(f, { x, y }, r, high, treeOf(town.family, k), own, town.family === FAMILY.frostholm)
    }
  }
  plan.ways.forEach((way, w) => {
    if (way.kind !== WAY.grand && way.kind !== WAY.ring) {
      return
    }
    const off = WAY_HALF[way.kind] - (way.kind === WAY.grand ? 1.3 : 1.5)
    for (let k = 1; k + 1 < way.x.length; k += way.kind === WAY.grand ? 3 : 2) {
      if (!nearTown(site, way.x[k], way.y[k]) || way.over[k] || (way.kind === WAY.grand && !wayStands(site, way, k)) || !touches(f, way.x[k], way.y[k], 12)) {
        continue
      }
      const [dx, dy] = [way.x[k + 1] - way.x[k], way.y[k + 1] - way.y[k]]
      const len = Math.hypot(dx, dy) || 1
      for (const side of [1, -1]) {
        const u = unitOf(plan.seed, 40000 + w * 1024 + k * 2 + (side > 0 ? 1 : 0))
        if (u > 0.16) {
          plant(way.x[k] - (dy / len) * side * off, way.y[k] + (dx / len) * side * off, 1.1 + u * 0.5, 3 + u * 1.6, w * 131 + k * 2 + side)
        }
      }
    }
  })
  plan.parks.filter((c) => town.count > c.walk).forEach((c, q) => {
    for (let k = 0; k < 46; k++) {
      const [a, u] = [unitOf(plan.seed, 50000 + q * 256 + k) * Math.PI * 2, unitOf(plan.seed, 51000 + q * 256 + k)]
      const d = c.r * (0.78 + 0.2 * u)
      const inner = k % 4 === 0
      plant(c.x + Math.cos(a) * d * (inner ? 0.6 : 1), c.y + Math.sin(a) * d * (inner ? 0.6 : 1), 1.6 + u, 4.4 + u * 2.4, 700 + q * 64 + k)
    }
  })
}
