import { hash, TAU } from '../../base/math'
import { metalTierOf, NEUTRAL_LOOK } from '../../../surface/look'
import type { RigPrep } from '../../../render/closeBodyRig'
import type { Ground } from '../../land/ground/ground'
import { FORE, MIDDLE } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import type { Finds, GroundKey } from '../finds'
import { PLATES, SHAPES } from '../things/inks.constants'
import type { Thing } from '../things/load'
import { HULK } from './wreck.constants'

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

/* Lumps of iron by how much metal the star was born with; where no air burns them up there is one more. */
const LUMPS = [0, 1, 2, 4] as const
const NEAR = { lumps: 60, lumpsOver: 100, plates: 46, platesOver: 46, free: 46, apart: 24, draws: 400 } as const
const EVEN = 2

export const noYard = (): Yard => ({ key: null, things: [], wreck: null })

const heightAt = (g: Ground, c: number, r: number): number => g.top[Math.round(r) * g.w + Math.round(c)] ?? 0
const wetAt = (g: Ground, c: number, r: number): number => g.wet[Math.round(r) * g.w + Math.round(c)] ?? 0

export const inWreck = (w: Wreck | null, col: number, row: number, more = 0): boolean => w !== null && Math.hypot(col - w.col, (row - w.row) / FORE) < HULK.round + more

/* How ill a place suits her: hills and water under her hull. */
function roughness(g: Ground, at: Cell): number {
  const h = heightAt(g, at.col, at.row)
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
    const rough = roughness(g, at) + k * 1.5
    if (rough < best) {
      best = rough
      out = { ...at, heading: HULK.at.heading }
    }
  }
  return out
}

function isOpen(g: Ground, col: number, row: number): boolean {
  const h = heightAt(g, col, row)
  for (let j = -5; j <= 9; j += 2) {
    for (let i = -8; i <= 8; i += 2) {
      if (Math.abs(heightAt(g, col + i, row + j) - h) > EVEN || wetAt(g, col + i, row + j) > 0) {
        return false
      }
    }
  }
  return Math.hypot(col - MIDDLE.col, row - MIDDLE.row) > NEAR.free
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
    if (isOpen(g, col, row) && !inWreck(wreck, col, row, 8) && out.every((q) => Math.hypot(q.col - col, q.row - row) > NEAR.apart)) {
      const id = out.length
      out.push({ kind: 'iron', col, row, id, shape: from + ((id + seed) % (from === 0 ? PLATES : SHAPES.length - PLATES)), air: null })
    }
  }
  return out
}

export function lumpsOf({ look = NEUTRAL_LOOK }: Pick<RigPrep, 'look'>, airless: boolean): number {
  return LUMPS[metalTierOf(look.metals)] + (airless ? 1 : 0)
}

/* All that lies on a ground, less what was taken from it. */
export function furnish(g: Ground, prep: Pick<RigPrep, 'look'>, key: GroundKey, finds: Finds): Yard {
  const wreck = finds.hasWreck(key) ? layWreck(g) : null
  const things = wreck === null ? scatter(g, MIDDLE, lumpsOf(prep, g.airless), key.spot, null) : scatter(g, wreck, HULK.plates, key.spot, wreck)
  return { key, wreck, things: things.filter((k) => !finds.gone(key, k.id)) }
}
