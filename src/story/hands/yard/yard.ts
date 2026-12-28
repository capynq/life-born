import { hash, TAU } from '../../base/math'
import { LENS_ID, RICH } from '../../grow/grow.constants'
import type { RigPrep } from '../../../render/closeBodyRig'
import type { Ground } from '../../land/ground/ground'
import { FORE, MIDDLE } from '../../land/ground/ground.constants'
import { isOwn } from '../../land/edge/core'
import type { Cell } from '../../land/here'
import { isPiece, type Grown } from '../../grow/grown'
import { overHomes } from '../../village/homes'
import { apart } from '../../village/lay/lie'
import { lineThing } from '../../land/line/find/find'
import { rodThing } from '../../rod/storm/site'
import { SITE } from '../../rod/storm/storm.constants'
import { gloveThing } from '../../glove/gloveFind'
import type { Gear } from '../../gear/gear'
import { suitThings } from '../../suit/lies'
import type { Finds, GroundKey } from '../finds'
import { LUMPS, PLATES } from '../things/inks.constants'
import { lieOn } from '../things/lieOn'
import type { Thing } from '../things/load'
import { looseId } from '../things/strewn'
import { lumpsOf } from './lumps'
import { scrapsOf } from './scraps'
import { HULK, LENS_AT } from './wreck.constants'
import { TRAIL_FREE } from '../../yonder/yonder.constants'
import { yonderThings } from '../../yonder/yonderThings'

/* The old ship on the ground, and which way her nose lies. */
export interface Wreck extends Cell {
  heading: number
}

/* What one finds on a piece of ground. */
export interface Yard {
  key: GroundKey | null
  things: Thing[]
  wreck: Wreck | null
}

const NEAR = { lumps: 60, lumpsOver: 100, plates: 46, platesOver: 46, free: 46, apart: 24, draws: 400 } as const
const EVEN = 2
/* How far her hull reaches over her middle and under it, in rows, and how much worse a place is where one would see that from the ground beside. */
const HULL = { over: 46, under: 25, seen: 1e4 } as const

export const noYard = (): Yard => ({ key: null, things: [], wreck: null })

const heightAt = (g: Ground, c: number, r: number): number => g.top[Math.round(r) * g.w + Math.round(c)] ?? 0
const wetAt = (g: Ground, c: number, r: number): number => g.wet[Math.round(r) * g.w + Math.round(c)] ?? 0

export const inWreck = (w: Wreck | null, col: number, row: number, more = 0): boolean => w !== null && Math.hypot(col - w.col, (row - w.row) / FORE) < HULK.round + more

/* How ill a place suits her: hills and water under her hull. */
function roughness(g: Ground, at: Cell): number {
  const h = heightAt(g, at.col, at.row)
  if (h < 0) {
    return Infinity
  }
  let sum = 0
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * TAU
    const d = k % 2 === 0 ? 30 : 16
    const c = at.col + Math.cos(a) * d
    const r = at.row + Math.sin(a) * d * FORE
    sum += Math.abs(heightAt(g, c, r) - h) + (wetAt(g, c, r) > 0 ? 9 : 0)
  }
  return sum
}

/* She lies a short walk from where one comes down, on the evenest ground there is: up and to the left if that will do. */
function layWreck(g: Ground): Wreck {
  let best = Infinity
  let out: Wreck = { ...HULK.at }
  for (let k = 0; k < HULK.tries; k++) {
    const side = k % 2 === 0 ? 1 : -1
    const a = HULK.way + side * Math.ceil(k / 2) * (TAU / HULK.tries)
    const at = { col: Math.round(MIDDLE.col + Math.cos(a) * HULK.far), row: Math.round(MIDDLE.row + Math.sin(a) * HULK.far * FORE) }
    const rough = roughness(g, at) + k * 1.5 + (isOwn(at, HULL.over, HULL.under) ? 0 : HULL.seen)
    if (rough < best) {
      best = rough
      out = { ...at, heading: HULK.at.heading }
    }
  }
  return out
}

const offTrail = ({ yonder }: Ground, col: number, row: number): boolean => yonder === undefined || yonder.prints.every((k) => Math.hypot(k.col - col, k.row - row) > TRAIL_FREE)

function isOpen(g: Ground, col: number, row: number): boolean {
  const h = heightAt(g, col, row)
  if (h < 0) {
    return false
  }
  for (let j = -5; j <= 9; j += 2) {
    for (let i = -8; i <= 8; i += 2) {
      if (Math.abs(heightAt(g, col + i, row + j) - h) > EVEN || wetAt(g, col + i, row + j) > 0) {
        return false
      }
    }
  }
  return Math.hypot(col - MIDDLE.col, row - MIDDLE.row) > NEAR.free && offTrail(g, col, row)
}

/* `n` pieces of iron on open ground about a place. */
function scatter(g: Ground, about: Cell, n: number, seed: number, wreck: Wreck | null): Thing[] {
  const out: Thing[] = []
  const near = wreck === null ? NEAR.lumps : NEAR.plates
  const over = wreck === null ? NEAR.lumpsOver : NEAR.platesOver
  const from = wreck === null ? PLATES : 0
  for (let k = 0; k < NEAR.draws && out.length < n; k++) {
    const a = hash(k + seed, 301) * TAU
    const d = near + hash(k + seed, 302) * over
    const col = Math.round(about.col + Math.cos(a) * d)
    const row = Math.round(about.row + Math.sin(a) * d * FORE)
    if (isOwn({ col, row }) && isOpen(g, col, row) && !inWreck(wreck, col, row, 8) && !overHomes(g.hamlets, { col, row }) && out.every((q) => Math.hypot(q.col - col, q.row - row) > NEAR.apart)) {
      const id = out.length
      out.push({ kind: 'iron', col, row, id, shape: from + ((id + seed) % (from === 0 ? PLATES : LUMPS)), air: null })
    }
  }
  return out
}

/* The loose lumps of this ground. Once seen, each has one place on its world until he takes it: of those not seen yet none is laid where one saw bare land from the ground about `from`. One that is gone still keeps its place free. */
function looseOf(g: Ground, prep: Pick<RigPrep, 'look'>, key: GroundKey, finds: Finds, from?: number): Thing[] {
  const all = scatter(g, MIDDLE, lumpsOf(prep, g.airless) + (g.holds === 'iron' ? RICH : 0), key.spot, null).map((k) => ({ ...k, id: looseId(key.spot, k.id) }))
  const gone = all.filter((k) => finds.gone(key, k.id))
  const out = all.filter((k) => !gone.includes(k) && !finds.strewn.has(key, k.id) && (from === undefined || lieOn(g.spot, k, from) === null))
  out.forEach((k) => finds.strewn.put(key, k))
  return [...out, ...gone]
}

/* What is left of her eye lies in the sand before her nose, or on the nearest open ground about her. */
function lensOf(g: Ground, wreck: Wreck, plates: readonly Cell[]): Thing {
  const from = Math.atan2(LENS_AT.row / FORE, LENS_AT.col)
  const far = Math.hypot(LENS_AT.col, LENS_AT.row / FORE)
  const at = (k: number): Cell => {
    const a = from + (k % 2 === 0 ? 1 : -1) * Math.ceil((k % LENS_AT.round) / 2) * (TAU / LENS_AT.round)
    const d = far + Math.floor(k / LENS_AT.round) * LENS_AT.step
    return { col: Math.round(wreck.col + Math.cos(a) * d), row: Math.round(wreck.row + Math.sin(a) * d * FORE) }
  }
  const all = Array.from({ length: LENS_AT.round * LENS_AT.rings }, (_, k) => at(k))
  const free = all.filter((q) => isOpen(g, q.col, q.row) && plates.every((k) => Math.hypot(k.col - q.col, k.row - q.row) > LENS_AT.apart))
  /* Not behind her hull. */
  const on = free.find((q) => q.row > wreck.row - LENS_AT.behind) ?? free[0] ?? all.find((q) => wetAt(g, q.col, q.row) === 0) ?? all[0]
  return { kind: 'lens', ...on, id: LENS_ID, shape: 0, air: null }
}

/* All that lies on a ground, less what was taken from it; `from` is the spot of the ground she flies on from. A piece of her that was taken and is hers no more lies where it was found. */
export function furnish(g: Ground, prep: Pick<RigPrep, 'look'>, key: GroundKey, finds: Finds, grown: Grown, gear?: Gear, from?: number): Yard {
  const wreck = finds.hasWreck(key) ? layWreck(g) : null
  const strewn = finds.strewn.on(key)
  const iron = wreck === null ? looseOf(g, prep, key, finds, from) : scatter(g, wreck, HULK.plates, key.spot, wreck)
  const things = wreck === null ? iron : [...iron, lensOf(g, wreck, iron)]
  const scraps = scrapsOf(g, key, finds, (at) => isOpen(g, at.col, at.row) && !inWreck(wreck, at.col, at.row, 8) && things.every((k) => apart(k, at) > NEAR.apart), from)
  const left = [...things, ...yonderThings(g, key.spot, finds.lore.grown), ...strewn, ...scraps].filter((k) => (isPiece(k.kind) ? !grown.owns(k.kind) : !finds.gone(key, k.id)))
  const both = [...left, ...gloveOf(g, wreck, left, gear)]
  const lined = [...both, ...lineOf(g, wreck, both, gear)]
  const all = [...lined, ...suitThings(key, gear, clearOf(g, wreck, lined))]
  return { key, wreck, things: [...all, ...(finds.gone(key, SITE.id) ? [] : rodThing(g, key.spot, gear, clearOf(g, wreck, all), from !== undefined))] }
}

/* Open ground, clear of houses and of all else that lies there. */
const clearOf = (g: Ground, wreck: Wreck | null, lying: readonly Cell[]) => ({ col, row }: Cell): boolean => isOpen(g, col, row) && !inWreck(wreck, col, row, 8) && !overHomes(g.hamlets, { col, row }) && lying.every((q) => Math.hypot(q.col - col, q.row - row) > NEAR.apart)

/* The glove, before the first village. */
export const gloveOf = (g: Ground, wreck: Wreck | null, lying: readonly Cell[], gear?: Gear): Thing[] => gloveThing(g.hamlets[0], gear, clearOf(g, wreck, lying))

/* The line, beside where she sets down. */
export const lineOf = (g: Ground, wreck: Wreck | null, lying: readonly Cell[], gear?: Gear): Thing[] => lineThing(gear, clearOf(g, wreck, lying))

