import { FORE } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import { puff } from '../../land/view/puff'
import type { Rooted } from '../../village/village'
import { AGED, KEEP, RUN, SITE } from '../river.constants'

/* Water that stands `level` high over a cell of a hollow; a lake that sinks stands between two whole levels. */
export interface Pool extends Cell {
  level: number
  /* Of a lake: where the stone lay, and how high it stood when it was full. */
  mouth?: Cell
  full?: number
}

/* A lake that a stone holds back, and where the stone lies. */
export interface Lake extends Pool {
  mouth: Cell
}

/* One that is still held: the way that what seeps by the stone goes, written as a leg is, and whether the stone is ice. */
export interface Held extends Lake {
  trail: number[]
  ice: boolean
}

/* The way of its water from the stone to the foot of its hills: what seeps has long found it. */
export const outOf = ({ trail, mouth }: Held): Cell[] => longOf(trail).filter((k) => Math.hypot(k.col - mouth.col, (k.row - mouth.row) / FORE) < SITE.rim * SITE.ragged.foot)

/* A river as it is kept: its legs from the spring on, each a row of columns and rows by turns, broken where it goes through a hollow; what it has filled, how wide the pond at its spring is and how much wider than its length it runs, and whether it came out of the lake. */
export interface Course {
  legs: number[][]
  pools: Pool[]
  pond: number
  flood: number
  lake: boolean
  /* Where the stone of the lake came to rest. */
  stone?: Rolled
}

/* A stone the water took along, and how far it has turned. */
export interface Rolled extends Cell {
  turn: number
}

/* A river of a world as its ground is asked for: its number, on which ground it runs and how long it has run, and the villages that stood by it when he was there last. */
export interface KeptRiver {
  id: number
  course: Course
  spot: number
  years: number
  homes?: readonly Rooted[]
}

/* Whether a place lies on a ground: a river may go on over the end of it. */
export const isWithin = ({ w, h }: { w: number; h: number }, { col, row }: Cell): boolean => Math.round(col) >= 0 && Math.round(row) >= 0 && Math.round(col) < w && Math.round(row) < h

/* How old a river looks, 0 to 1: a young one changes soon, an old one hardly any more. */
export const ageOf = (years: number): number => Math.min(1, Math.log10(1 + Math.max(0, years)) / AGED.decades)

/* The same in the few steps that are worth another ground. */
export const stageOf = (years: number): number => (years < AGED.sees ? 0 : Math.floor(ageOf(years) * AGED.stages))

/* How far its bank is from its middle, so many cells below the spring. */
export const bankAt = (long: number, flood: number): number => Math.max(RUN.least, RUN.from + RUN.wide * Math.min(1, long / RUN.by) + RUN.flood * flood + (puff(long * 2, 0) - 0.5) * RUN.uneven)

/* How far a place is from the way between two others. */
function besides(p: Cell, a: Cell, b: Cell): number {
  const x = b.col - a.col
  const y = (b.row - a.row) / FORE
  const u = p.col - a.col
  const v = (p.row - a.row) / FORE
  const k = Math.max(0, Math.min(1, (u * x + v * y) / (x * x + y * y || 1)))
  return Math.hypot(u - k * x, v - k * y)
}

/* The places of a way that are needed to know the others by. */
function needed(way: readonly Cell[], from: number, to: number, out: number[]): void {
  let far: number = KEEP.off
  let at = -1
  for (let k = from + 1; k < to; k++) {
    const d = besides(way[k], way[from], way[to])
    if (d > far) {
      far = d
      at = k
    }
  }
  if (at > 0) {
    needed(way, from, at, out)
    needed(way, at, to, out)
  } else {
    out.push(to)
  }
}

/* A way as few numbers. */
export function shortOf(way: readonly Cell[]): number[] {
  if (way.length === 0) {
    return []
  }
  const at = [0]
  if (way.length > 1) {
    needed(way, 0, way.length - 1, at)
  }
  return at.flatMap((k) => [Math.round(way[k].col), Math.round(way[k].row)])
}

/* And cell by cell again. */
export function longOf(leg: readonly number[]): Cell[] {
  const out: Cell[] = leg.length < 2 ? [] : [{ col: leg[0], row: leg[1] }]
  for (let k = 2; k + 1 < leg.length; k += 2) {
    const [col, row, toCol, toRow] = leg.slice(k - 2, k + 2)
    const n = Math.max(1, Math.round(Math.hypot(toCol - col, (toRow - row) / FORE)))
    for (let q = 1; q <= n; q++) {
      out.push({ col: col + ((toCol - col) * q) / n, row: row + ((toRow - row) * q) / n })
    }
  }
  return out
}
