import { clamp } from '../../base/math'
import type { Cell } from '../here'
import { CELL_PX, FORE, FRAME } from '../ground/ground.constants'
import { showsLot, type Lot } from './lots'
import { MEETS, OVER, STEP } from './edge.constants'
import { apartBy, colOf, rowOf, shiftOf, spotAt } from './spots'

/* What is seen of a ground: the middle of the picture and half of its size, in cells. */
export interface Sight extends Cell {
  halfCols: number
  halfRows: number
}

/* The ground she comes to next, and in how many seconds she is at the end of this one. */
export interface Onward {
  spot: number
  s: number
}

/* When one that moves by `v` is at the end of what is `all` wide; never if it stands or goes away from it. */
const untilEnd = (at: number, v: number, half: number, all: number): number => (v > OVER.slowest ? Math.max(0, all - half - at) / v : v < -OVER.slowest ? Math.max(0, at - half) / -v : Infinity)

const untilOut = ({ col, row, halfCols, halfRows }: Sight, v: Cell): number => Math.min(untilEnd(col, v.col, halfCols, FRAME.w), untilEnd(row, v.row, halfRows, FRAME.h))

const holds = ({ col, row, halfCols, halfRows }: Sight): boolean => col >= halfCols && col <= FRAME.w - halfCols && row >= halfRows && row <= FRAME.h - halfRows

/* A step that is a little too long is made in two. */
const nearer = (d: number, by: number, most: number, less: number): number[] => (Math.abs(d) <= by ? [d] : Math.abs(d) <= most ? [d - Math.sign(d) * less] : [])

interface Step {
  cols: number
  rows: number
}

/* What is known of the spots of this world: those she would rather come to, those that cannot be made, and what lies on one ground only. */
export interface Known {
  steads: Iterable<number>
  lost: ReadonlyMap<number, unknown>
  lots: ReadonlyMap<number, readonly Lot[]>
}

/* How far it is to the grounds beside: a picture too large to lie on both goes over by a shorter step. */
export const stepFor = ({ x, y }: { x: number; y: number }): Step => ({
  cols: clamp(Math.floor((FRAME.w - (x + OVER.slack) * 2) / CELL_PX), 1, STEP.cols),
  rows: clamp(Math.floor((FRAME.h - (y + OVER.slack) * 2) / (CELL_PX * FORE)), 1, STEP.rows),
})

/* The spots one may come to from here: those about it, and those that lead back to one she knows. */
function spotsBeside(spot: number, step: Step, known: Iterable<number>): Map<number, number> {
  const out = new Map<number, number>()
  const add = (cols: number, rows: number, worth: number): void => {
    const to = spotAt(colOf(spot) + cols, rowOf(spot) + rows)
    if (to !== spot) {
      out.set(to, Math.max(worth, out.get(to) ?? -Infinity))
    }
  }
  for (const cols of [0, -step.cols, step.cols]) {
    for (const rows of [0, -step.rows, step.rows]) {
      add(cols, rows, cols === 0 || rows === 0 ? 0 : -0.1)
    }
  }
  for (const k of known) {
    const { cols, rows } = apartBy(spot, k)
    for (const c of nearer(cols, STEP.cols, MEETS.cols, MEETS.colsBy)) {
      for (const r of nearer(rows, STEP.rows, MEETS.rows, MEETS.rowsBy)) {
        add(c, r, OVER.known)
      }
    }
  }
  return out
}

/* Where she comes to as she flies now: the ground that holds the whole picture when she is at the end of this one, and on which she can fly on the longest. For one that is `lost`, one a little nearer will do; one where something would come into the picture from nowhere is the last she takes. */
export function onward(spot: number, sight: Sight, v: Cell, step: Step, { steads, lost, lots }: Known): Onward | null {
  const s = untilOut(sight, v)
  if (s === Infinity) {
    return null
  }
  const at = { ...sight, col: sight.col + (Math.abs(v.col) > OVER.slowest ? v.col * s : 0), row: sight.row + (Math.abs(v.row) > OVER.slowest ? v.row * s : 0) }
  let best: Onward | null = null
  let most = -Infinity
  const beside = [...spotsBeside(spot, step, steads), ...(lost.size === 0 ? [] : spotsBeside(spot, { cols: step.cols - 1, rows: step.rows - 1 }, []))]
  for (const [to, worth] of beside.filter(([k]) => !lost.has(k))) {
    const by = shiftOf(spot, to)
    const there = { ...at, col: at.col - by.col, row: at.row - by.row }
    const lasts = untilOut(there, v)
    const all = lasts + worth - (showsLot(lots.get(to) ?? [], there) ? OVER.leaps : 0)
    if (holds(there) && lasts > 0 && all > most) {
      most = all
      best = { spot: to, s }
    }
  }
  return best
}
