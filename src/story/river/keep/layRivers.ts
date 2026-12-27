import type { Field } from '../../../render/closer/land/field'
import { M } from '../../../render/closer/mats.constants'
import { hash } from '../../base/math'
import { FORE, WET } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import { puff } from '../../land/view/puff'
import { AGED, BANK, EARTHS, HOLLOW, RUN } from '../river.constants'
import { dampOf, greenOf, isLand, isSteep } from '../run/bank'
import { cutAt, notchesAt, type Reach } from '../run/cut'
import type { Relief } from '../run/relief'
import { beyondOf, depthAt, hollowAt, lakeAt, withinOf } from '../run/shore'
import { besideOf, wetTo } from '../run/soak'
import { lean } from './digTarn'
import { ageOf, bankAt, isWithin, longOf, type Course, type KeptRiver, type Pool } from './course'

/* The ground that rivers are laid on: what it is made of, the way to the next water, and how deep one stands. */
export interface Bed {
  f: Field
  far: Float32Array
  wet: Uint8Array
  /* Whether anything grows where water comes. */
  bears: boolean
}

function water({ f, far, wet }: Bed, o: number, d: number): void {
  if (f.owner[o] !== 0 || (wet[o] > 0 && far[o] >= d)) {
    return
  }
  f.matTop[o] = d > BANK.shoal ? M.river : M.shallow
  far[o] = d
  wet[o] = Math.max(wet[o], d > BANK.knee ? WET.knee : WET.shallow)
}

const reliefOf = ({ f, wet }: Bed): Relief => ({ w: f.w, rows: f.h, floor: f.top, wet })

/* Where a lake that has a mouth lay when it was full, as `beyondOf` tells it; null for a hollow without one. */
function fullOf(bed: Bed, { mouth, ...pool }: Pool): Uint8Array | null {
  return mouth === undefined ? null : beyondOf(bed.wet.length, lakeAt(reliefOf(bed), { ...pool, level: pool.full ?? pool.level, mouth }))
}

/* A hollow full to its level: its water lies flat. It counts the bed of its river too, so it may be larger than one that is filled. `full`: where a lake lay before anything was cut. */
export function layPool(bed: Bed, pool: Pool, full = fullOf(bed, pool)): Int32Array {
  const { f, wet } = bed
  const from = Math.round(pool.row) * f.w + Math.round(pool.col)
  const level = Math.ceil(pool.level)
  if (!isWithin(f, pool) || f.top[from] >= level || wet[from] > 0) {
    return new Int32Array(0)
  }
  const { mouth } = pool
  const cells = mouth === undefined || full === null ? hollowAt(reliefOf(bed), from, level, HOLLOW.kept) : lakeAt({ ...reliefOf(bed), wet: full }, { ...pool, mouth })
  const off = withinOf(cells, f.w)
  const deep = Int16Array.from(cells, (o) => level - f.top[o])
  cells.forEach((o, k) => {
    f.top[o] = f.ground[o] = f.eave[o] = level
    water(bed, o, depthAt(off[k], deep[k]))
  })
  return cells
}

/* The running water of a river as wide as it was on the page: it goes out from every place of its way, as many cells as that place was given, as the wet goes. */
function flow(bed: Bed, seeds: ReadonlyMap<number, number>): void {
  const { f } = bed
  const off = new Map<number, number>()
  const line = [...seeds.keys()]
  seeds.forEach((wide, o) => off.set(o, -wide))
  for (let k = 0; k < line.length; k++) {
    const o = line[k]
    const d = off.get(o) ?? 0
    for (const [step, far] of besideOf(f.w)) {
      const j = o + step
      if (Math.abs((j % f.w) - (o % f.w)) > 1) {
        continue
      }
      const to = wetTo(f.top, f.w, o, j, far, d)
      if (to <= 0 && to < (off.get(j) ?? Infinity) - 0.4) {
        off.set(j, to)
        line.push(j)
      }
    }
  }
  off.forEach((d, o) => water(bed, o, 0.6 - d))
}

/* How near each cell about a place of its bed lies to the bank, `r` from it; the nearest water has the say. */
function bank(f: Field, at: Cell, r: number, wide: number, near: Float32Array): void {
  const out = r + wide
  for (let j = -Math.ceil(out * FORE); j <= out * FORE; j++) {
    const row = Math.round(at.row) + j
    for (let i = -Math.ceil(out); i <= out; i++) {
      const col = Math.round(at.col) + i
      if (col < 0 || row < 0 || col >= f.w || row >= f.h) {
        continue
      }
      const o = row * f.w + col
      const d = Math.hypot(col - at.col, (row - at.row) / FORE) - r
      if (d > 0 && d < near[o]) {
        near[o] = d
      }
    }
  }
}

/* Where a way passes closest to a place. */
function nearest(way: readonly Cell[], to: Cell): number {
  const off = way.map((k) => Math.hypot(k.col - to.col, k.row - to.row))
  return off.indexOf(Math.min(...off))
}

/* The beds that a river cut and the hollows it filled, in the order in which it made them: each leg from the lake or the pool that it comes out of, the lake as it was left when the first leg came to its mouth, and each pool at the end of the leg that filled it. */
function layWater(bed: Bed, { legs, pools, flood }: Course): void {
  const { f } = bed
  const relief = reliefOf(bed)
  const lake = pools.find((k) => k.mouth !== undefined)
  const hollows = pools.filter((k) => k !== lake)
  const full = lake === undefined ? null : fullOf(bed, lake)
  const floorAt = (o: number): number => (lake !== undefined && full?.[o] === 0 ? Math.max(f.top[o], Math.ceil(lake.level)) : f.top[o])
  const touched = new Set<number>()
  const level = (o: number, high: number): void => {
    f.top[o] = f.ground[o] = f.eave[o] = high
    touched.add(o)
  }
  /* The places of the leg out of the lake, with how low the bed is at each. */
  const out: Reach[] = []
  let long = 0
  legs.forEach((leg, n) => {
    const way = longOf(leg)
    let low = n === 0 ? Infinity : (hollows[n - 1]?.level ?? Infinity)
    const mouth = n === 0 && lake?.mouth !== undefined ? nearest(way, lake.mouth) : -1
    way.forEach((at, k) => {
      if (!isWithin(f, at)) {
        long++
        return
      }
      low = Math.min(low, floorAt(Math.round(at.row) * f.w + Math.round(at.col)))
      const reach = { at, back: way[Math.max(0, k - RUN.back)], low, r: bankAt(long++, flood) + 1 }
      cutAt(relief, reach, level)
      if (n === 0) {
        out.push(reach)
      }
      if (k === mouth && lake !== undefined) {
        layPool(bed, lake, full)
      }
    })
    if (hollows[n] !== undefined) {
      layPool(bed, hollows[n])
    }
  })
  hollows.slice(legs.length).forEach((k) => layPool(bed, k))
  if (full !== null) {
    out.forEach((reach) => notchesAt(relief, reach, full, (o, d) => {
      level(o, reach.low)
      water(bed, o, d)
    }))
  }
  for (const o of touched) {
    lean(f, o)
    f.matWall[o] = f.matTop[o]
  }
}

/* Every river that was made on this ground, wider and greener the longer it runs. */
export function layRivers(bed: Bed, rivers: readonly KeptRiver[]): void {
  const { f, far, wet, bears } = bed
  if (rivers.length === 0) {
    return
  }
  const near = new Float32Array(far.length).fill(Infinity)
  let greens = 0
  for (const { course, years } of rivers) {
    const age = ageOf(years)
    const wide = bears ? BANK.green * (1 + age) : BANK.bare
    greens = Math.max(greens, wide)
    layWater(bed, course)
    let long = 0
    const seeds = new Map<number, number>()
    course.legs.forEach((leg, n) => longOf(leg).forEach((at, k) => {
      const r = bankAt(long++, course.flood) + age * AGED.wider * Math.min(1, long / AGED.from)
      const o = Math.round(at.row) * f.w + Math.round(at.col)
      if (isWithin(f, at)) {
        seeds.set(o, Math.max(seeds.get(o) ?? 0, n + k === 0 ? Math.max(r, course.pond) : r))
      }
      bank(f, at, n + k === 0 ? Math.max(r, course.pond) : r, wide, near)
    }))
    flow(bed, seeds)
  }
  near.forEach((d, o) => {
    if (d === Infinity || wet[o] > 0 || f.owner[o] !== 0) {
      return
    }
    far[o] = Math.min(far[o], d)
    const m = f.matTop[o]
    const ragged = d + (puff((o % f.w) * 2, (o / f.w) * 2.6) - 0.5) * greens * 0.9
    if (!isLand(m) || ragged > greens) {
      return
    }
    const damp = dampOf(m, o, f.w, d, bears)
    const green = bears ? greenOf(damp, o, f.w, d) : damp
    f.matTop[o] = bears && EARTHS.has(green) && !isSteep(f.top, f.w, o) && hash(o, 5) < BANK.blooms * (1 - d / greens) ? M.blossom : green
  })
}
