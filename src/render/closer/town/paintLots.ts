import { hash32 } from '../../../sim/rng'
import { ERA } from '../../../systems/world/config'
import { STATUS } from '../layers'
import type { Body } from '../build/body'
import { raise } from '../build/raise'
import { quarterFashion } from '../build/quarterStyle'
import { fashionOf, pick, shapeOf, treesOf } from '../build/style'
import { SHAPE, type Fashion } from '../build/shapes.constants'
import { boxOf, cellAt, FORE, touches } from '../land/field'
import { clamp } from '../land/noise'
import type { Lot } from '../plan/lots'
import { QUARTER } from '../plan/streets.constants'
import { USED, type Site } from './stand'

/* How far from the middle of a lot anything of it can lie. */
export const LOT_REACH = 15

/* The ground round a house: a yard of its age, laid before the houses stand on it. */
function yard(site: Site, lot: Lot, mat: number): void {
  const { f, used } = site
  const { ox, oy } = f.frame
  const [hw, hd] = [lot.hw + 1.2, lot.hd + 1.4]
  const r = Math.hypot(hw, hd)
  const { i0, i1, j0, j1 } = boxOf(f, lot.x, lot.y, r, r)
  for (let j = j0; j < j1; j++) {
    for (let i = i0; i < i1; i++) {
      const c = j * f.w + i
      if (used[c] !== USED.free || f.owner[c] !== 0) {
        continue
      }
      const [dx, dy] = [i - ox - lot.x, (j - oy) / FORE - lot.y]
      if (Math.abs(dx * lot.ux + dy * lot.uy) <= hw && Math.abs(dy * lot.ux - dx * lot.uy) <= hd && !site.land.isWater(i - ox, (j - oy) / FORE)) {
        f.matTop[c] = mat
        used[c] = USED.yard
      }
    }
  }
}

/* Before the machines, a wide lot outside the wall is a few small plots with a house on each. */
const splits = (lot: Lot, era: number): boolean => lot.quarter !== QUARTER.old && lot.quarter !== QUARTER.harbour && era <= ERA.earlyModern

const styleOf = (site: Site, lot: Lot, era: number): Fashion => (era <= ERA.earlyModern && lot.quarter !== QUARTER.harbour ? fashionOf(site.town.family, era) : quarterFashion(site.town.family, era, lot.quarter))

export function paintYards(site: Site): void {
  const { plan, town } = site
  for (let k = 0; k < town.count; k++) {
    const lot = plan.lots[k]
    if (town.status[k] !== STATUS.empty && touches(site.f, lot.x, lot.y, LOT_REACH)) {
      yard(site, lot, pick(styleOf(site, lot, town.eras[k]).yard, hash32(plan.seed, 3000 + lot.row) >>> 3))
    }
  }
}

/* How high the skyline stands over a lot, 0 to 1: a hill of tall houses round the new town's place, low everywhere else. */
function skyline(site: Site, lot: Lot): number {
  const { crown, seed } = site.plan
  const u = lot.u * 0.7 + (hash32(seed, lot.row) / 4294967296) * 0.3
  if (lot.quarter !== QUARTER.towers) {
    return lot.quarter === QUARTER.blocks ? 0.06 + u * 0.24 : u * 0.12
  }
  return clamp(1.12 - Math.hypot(lot.x - crown.x, lot.y - crown.y) / 46 + (u - 0.5) * 0.5, 0.2, 1)
}

/* A house that must stay low takes the lowest of what its quarter builds. */
const LOW_CAP = 12
const TALL: ReadonlySet<number> = new Set([SHAPE.tower, SHAPE.sail, SHAPE.spire, SHAPE.needle, SHAPE.crystal, SHAPE.pods, SHAPE.steep, SHAPE.terraces])

export function paintHouses(site: Site): void {
  const { f, plan, town } = site
  for (let k = 0; k < town.count; k++) {
    const lot = plan.lots[k]
    const c = cellAt(f, lot.x, lot.y)
    if (town.status[k] === STATUS.empty || c < 0 || !touches(f, lot.x, lot.y, LOT_REACH)) {
      continue
    }
    const era = town.eras[k]
    const seed = hash32(plan.seed, k * 8 + era)
    const fashion = styleOf(site, lot, era)
    const shared = era >= ERA.industrial && lot.quarter !== QUARTER.villas && lot.quarter !== QUARTER.old && lot.u < 0.8
    const tall = Math.min(skyline(site, lot), lot.cap < LOW_CAP ? 0 : 1)
    const body: Body = { x: lot.x, y: lot.y, ux: lot.ux, uy: lot.uy, hw: lot.hw, hd: lot.hd, floor: f.ground[c], era, fashion, seed, owner: k + 1, heart: era >= ERA.industrial ? tall : clamp(1 - plan.away[k] / 60, 0, 1), lift: town.gravity, rise: town.rise[k], cap: lot.cap, trees: treesOf(town.family), wallKey: shared ? hash32(plan.seed, lot.row * 8 + era) : seed }
    if (splits(lot, era)) {
      plots(site, lot, body)
      continue
    }
    const shape = shapeOf(fashion, seed, tall)
    raise(f, body, lot.cap < LOW_CAP && TALL.has(shape) ? (lot.quarter === QUARTER.blocks || lot.quarter === QUARTER.old ? SHAPE.slab : SHAPE.park) : shape)
  }
}

function plots(site: Site, lot: Lot, whole: Body): void {
  const n = Math.max(1, Math.round(lot.hw / 3.1))
  const hd = Math.min(lot.hd, 3.7)
  for (let q = 0; q < n; q++) {
    const seed = hash32(whole.seed, 500 + q)
    if (q > 0 && (seed & 7) === 0) {
      continue
    }
    const a = (((q + 0.5) / n) * 2 - 1) * lot.hw
    const back = lot.hd - hd - ((seed >>> 4) & 7) * 0.12
    raise(site.f, { ...whole, seed, wallKey: seed, x: lot.x + a * lot.ux + back * lot.uy, y: lot.y + a * lot.uy - back * lot.ux, hw: (lot.hw / n) * 0.94, hd }, shapeOf(whole.fashion, seed, 0))
  }
}
