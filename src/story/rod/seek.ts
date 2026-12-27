import { NEARBY } from '../flight/point/pointing.constants'
import type { Dir, Target } from '../force/force'
import { FORE, WET } from '../land/ground/ground.constants'
import type { Cell, Here } from '../land/here'
import { apart, offBy } from '../village/lay/lie'
import { SEEK } from './rod.constants'

/* How little a place suits him who holds the rod that way: the cells to it, more beside his way; Infinity where the spark does not go. Close by it goes any way, and iron draws it from farther. */
function worthOf(from: Cell, dir: Dir, k: Target): number {
  const d = Math.max(0, apart(from, k.at) - (k.wide ?? 0) - (k.metal === true ? SEEK.draws : 0))
  const all = apart(from, k.at) || 1
  const cos = ((k.at.col - from.col) * dir.x + ((k.at.row - from.row) / FORE) * dir.y) / all
  if (d > SEEK.reach || (d > SEEK.about && cos < SEEK.cone)) {
    return Infinity
  }
  return d + (k.poor === true ? SEEK.poor : 0) + (1 - cos) * SEEK.about * SEEK.aside
}

/* What the spark goes to from his hand; null: into the ground. */
export function sought(from: Cell, dir: Dir, all: readonly Target[]): Target | null {
  let least = Infinity
  let out: Target | null = null
  for (const k of all) {
    const worth = worthOf(from, dir, k)
    if (worth < least) {
      least = worth
      out = k
    }
  }
  return out
}

/* Of what is in reach the one the pointer is on, or closest to it; null where none is by it. `off`: how far the pointer is from one. */
export function pointed(from: Cell, all: readonly Target[], off: (k: Target) => number): Target | null {
  let least: number = NEARBY.catch
  let out: Target | null = null
  for (const k of all) {
    const by = apart(from, k.at) - (k.wide ?? 0) > SEEK.reach ? Infinity : Math.max(0, off(k))
    if (by < least) {
      least = by
      out = k
    }
  }
  return out
}

/* Where it goes into the ground: the first water that way, or a few steps before him. */
export function grounded(here: Here, from: Cell, dir: Dir): Cell {
  for (let d = SEEK.step * 2; d <= SEEK.water; d += SEEK.step) {
    const at = offBy(from, dir.x * d, dir.y * d)
    if (here.wet(at.col, at.row) > WET.land) {
      return at
    }
  }
  return offBy(from, dir.x * SEEK.ground, dir.y * SEEK.ground)
}
