import { hash } from '../../base/math'
import type { Ground } from '../../land/ground/ground'
import { WET } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import { STEP_UP } from '../../land/pilot/pilot.constants'
import { AROUND, SQUARE } from '../../land/way/way.constants'
import { inHomes, overHomes } from '../../village/homes'
import { apart, cellOf, lengthOf } from '../../village/lay/lie'
import type { Hamlet } from '../../village/village'
import { LUMPS, PLATES, SHAPES } from '../things/inks.constants'
import type { Finds, GroundKey } from '../finds'
import { lieOn } from '../things/lieOn'
import type { Thing } from '../things/load'
import { isLoose, STREWN_ID } from '../things/strewn'

/* By each village: how many ids each has and how many pieces lie there at least; how far one walks to them from its fire and how much the near ones are liked better; how far they lie from each other, from a loose lump and from a tree that would hide them. */
const SCRAPS = { each: 4, least: 2, from: 60, to: 420, near: 0.8, apart: 44, loose: 24, tree: 13 } as const

export interface Stroll extends Cell {
  far: number
}

const PROBE = PLATES + LUMPS

/* Whether one can walk straight from one place to the next, step by step. */
function walks(g: Ground, a: Cell, b: Cell): boolean {
  let was = g.top[cellOf(g, a.col, a.row)]
  const n = SQUARE.col
  for (let k = 1; k <= n; k++) {
    const o = cellOf(g, a.col + ((b.col - a.col) * k) / n, a.row + ((b.row - a.row) * k) / n)
    if (o < 0 || g.wet[o] > WET.knee || Math.abs(g.top[o] - was) > STEP_UP) {
      return false
    }
    was = g.top[o]
  }
  return !inHomes(g.hamlets, b)
}

/* All squares one can walk to from a village, and how far it is. */
export function strollFrom(g: Ground, { huts, hearth }: Hamlet): Stroll[] {
  /* Where the land had no room for a house, the fire is all there is. */
  const { col, row } = huts.at(0)?.out ?? hearth
  const first = { col: Math.round(col), row: Math.round(row), far: 0 }
  const out = [first]
  const seen = new Set([0])
  for (let k = 0; k < out.length; k++) {
    const at = out[k]
    for (const [x, y] of at.far < SCRAPS.to ? AROUND : []) {
      const next = { col: at.col + x * SQUARE.col, row: at.row + y * SQUARE.row, far: at.far + lengthOf(x * SQUARE.col, y * SQUARE.row) }
      const key = ((next.row - first.row) / SQUARE.row) * g.w + (next.col - first.col) / SQUARE.col
      if (!seen.has(key) && walks(g, at, next)) {
        seen.add(key)
        out.push(next)
      }
    }
  }
  return out
}

/* What fell from the sky near a village, a lump and the shreds of a probe: on open ground, where one walks to it on dry feet or nearly so. Once it was seen it lies there for the whole world (`finds.strewn`); this lays only what was not seen yet, and nothing of it on the ground about `from`, off which she comes: there one would see it appear. */
export function scrapsOf(g: Ground, key: GroundKey, finds: Finds, open: (at: Cell) => boolean, from?: number): Thing[] {
  const lying = finds.strewn.on(key)
  const isNew = (at: Cell): boolean => from === undefined || lieOn(g.spot, at, from) === null
  return g.hamlets.flatMap((home, n) => {
    const ids = Array.from({ length: SCRAPS.least + (home.seed & 1) }, (_, k) => STREWN_ID + home.cell * SCRAPS.each + k)
    const wants = ids.filter((id) => !finds.strewn.has(key, id))
    const found: Thing[] = []
    const liked = wants.length === 0 ? [] : (g.strolls?.[n] ?? strollFrom(g, home)).filter((k) => k.far > SCRAPS.from).map((at) => ({ at, worth: hash(at.col, at.row + key.spot) + (at.far / SCRAPS.to) * SCRAPS.near })).sort((a, b) => a.worth - b.worth)
    for (const { at } of liked) {
      if (found.length === wants.length) {
        break
      }
      if ([...lying, ...found].every((k) => apart(k, at) > (isLoose(k.id) ? SCRAPS.loose : SCRAPS.apart)) && isNew(at) && open(at) && !overHomes(g.hamlets, at) && g.trees.every((k) => apart(k, at) > SCRAPS.tree)) {
        const id = wants[found.length]
        const k = ids.indexOf(id)
        found.push({ kind: 'iron', col: at.col, row: at.row, id, shape: k === 0 ? PLATES + (home.seed % LUMPS) : PROBE + ((k - 1) % (SHAPES.length - PROBE)), air: null })
      }
    }
    const left = found.filter((k) => !finds.gone(key, k.id))
    left.forEach((k) => finds.strewn.put(key, k))
    return left
  })
}
