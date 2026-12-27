import type { Field } from '../../../render/closer/land/field'
import type { TableNoise } from '../../../render/closer/land/noise'
import { hash } from '../../base/math'
import { FORE } from '../../land/ground/ground.constants'
import type { Taken } from '../../village/lay/layVillages'
import type { Cell } from '../../land/here'
import type { Barred } from '../../land/edge/lots'
import { BANKS } from '../../village/village.constants'
import { SITE } from '../river.constants'
import { lakeAt } from '../run/shore'
import { isWithin, longOf, shortOf, type Held, type KeptRiver } from './course'
import { digTarn, isSnowy } from './digTarn'
import { layPool, layRivers, type Bed } from './layRivers'
import { tarnSite, wound } from './tarnSite'
import { layTrail, seepOf } from './trail'

/* The water of a ground beside its seas: the rivers he made, and a lake that is still held back. */
export interface Waters {
  lake: Held | null
  /* Where water stands or will stand, for those who build. */
  wet: Uint8Array
  /* Where it stood before any river was made. */
  own: Uint8Array
  taken: Taken
  /* The ways of the rivers, a place every so often. */
  banks: Cell[]
}

/* Which lakes can lie in its hills: any, those that a frost holds, or none. */
export type Lakes = 'any' | 'ice' | 'none'

interface How {
  rivers: readonly KeptRiver[]
  lakes: Lakes
  /* What is by chance on this ground. */
  key: number
  noise: TableNoise
  /* The lake is laid with the ground; else it is only told where it lies, for one who may let it out. */
  whole: boolean
  barred: Barred
}

/* The lake up in the hills that a stone holds back, always the same for the same ground, whatever has run there since. */
function lakeOf({ f, far, wet }: Bed, { lakes, key, noise, barred }: How): Held | null {
  if (lakes === 'none' || hash(key, SITE.salt) > SITE.share) {
    return null
  }
  const site = tarnSite({ w: f.w, rows: f.h, floor: f.top, wet }, far, hash(key, SITE.salt + 1) * SITE.salt, barred)
  if (site === null) {
    return null
  }
  const ice = isSnowy(f, site)
  if (lakes === 'ice' && !ice) {
    return null
  }
  const level = digTarn(f, noise, site, ice)
  return { col: site.col, row: site.row, level, mouth: site.mouth, trail: shortOf(wound(site.trail)), ice }
}

/* Whether something so large would stand in the lake, on its rim or in what seeps from it, whether it still lies there or has run out. */
function clearOf(lake: Held, trail: readonly Cell[]): Taken {
  const clear = [lake, lake.mouth, ...trail.filter((_, k) => k % SITE.clears === 0)]
  return (col, row, r) => clear.some((k, n) => Math.hypot(k.col - col, (k.row - row) / FORE) < r + (n === 0 ? SITE.r + SITE.more : SITE.clears))
}

export function layWaters(bed: Bed, how: How): Waters {
  const { f, wet } = bed
  const { rivers, whole } = how
  const was = wet.slice()
  const banks = rivers.flatMap((k) => k.course.legs.flatMap((leg) => longOf(leg).filter((at, n) => n % BANKS.every === 0 && isWithin(f, at))))
  const held = lakeOf(bed, how)
  const isOut = rivers.some((k) => k.course.lake)
  const own = held !== null && isOut ? withLake(was, lakeAt({ w: f.w, rows: f.h, floor: f.top, wet }, held)) : was
  layRivers(bed, rivers)
  if (held === null) {
    return { lake: null, wet, own, banks, taken: rivers.length === 0 ? () => false : (col, row, r) => comes(f, wet, was, col, row, r) }
  }
  const seep = seepOf(longOf(held.trail))
  const isBy = clearOf(held, seep.way)
  if (isOut) {
    return { lake: null, wet, own, banks, taken: (col, row, r) => comes(f, wet, was, col, row, r) || isBy(col, row, r) }
  }
  layTrail(bed, seep)
  const cells = whole ? layPool(bed, held) : lakeAt({ w: f.w, rows: f.h, floor: f.top, wet }, held)
  const all = withLake(wet, cells)
  return { lake: held, wet: all, own: withLake(was, cells), banks, taken: (col, row, r) => comes(f, all, was, col, row, r) || isBy(col, row, r) }
}

function withLake(wet: Uint8Array, cells: Int32Array): Uint8Array {
  const all = wet.slice()
  for (const o of cells) {
    all[o] = Math.max(1, all[o])
  }
  return all
}

/* Whether there is water where none was, anywhere under something so wide. */
function comes(f: Field, now: Uint8Array, was: Uint8Array, col: number, row: number, r: number): boolean {
  const deep = Math.floor(r * FORE)
  for (let j = -deep; j <= deep; j++) {
    const half = Math.floor(Math.sqrt(r * r - (j / FORE) ** 2))
    const at = (Math.round(row) + j) * f.w + Math.round(col)
    for (let o = at - half; o <= at + half; o++) {
      if (now[o] > 0 && was[o] === 0) {
        return true
      }
    }
  }
  return false
}
