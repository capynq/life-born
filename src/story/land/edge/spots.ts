import { CELL_PX, FORE, MIDDLE } from '../ground/ground.constants'
import type { Cell } from '../here'
import { MAP } from '../spot'
import { GIRTH, inStep, ROUNDS } from './edge.constants'

const wrap = (v: number, n: number): number => ((v % n) + n) % n

/* A spot by its column and row, however far round the world one has gone. */
export const spotAt = (col: number, row: number): number => wrap(row, ROUNDS.rows) * ROUNDS.cols + wrap(col, ROUNDS.cols)

export const colOf = (spot: number): number => spot % ROUNDS.cols
export const rowOf = (spot: number): number => Math.floor(spot / ROUNDS.cols)

/* The cell of the world's map a spot stands for: past the poles it is one on the other side of the world. */
export function realCell(spot: number): number {
  const row = rowOf(spot)
  return row < MAP.rows ? spot : (ROUNDS.rows - 1 - row) * MAP.cols + ((colOf(spot) + MAP.cols / 2) % MAP.cols)
}

/* The short way round from one number to another. */
const near = (d: number, n: number): number => wrap(d + n / 2, n) - n / 2

/* How far apart two spots are, over and down. */
export const apartBy = (from: number, to: number): { cols: number; rows: number } => ({ cols: near(colOf(to) - colOf(from), ROUNDS.cols), rows: near(rowOf(to) - rowOf(from), ROUNDS.rows) })

/* How far a cell of the world is from a spot, over and down: over a pole where that is nearer. */
export function wayTo(spot: number, cell: number): { cols: number; rows: number } {
  const real = realCell(cell)
  const over = spotAt(colOf(real) + MAP.cols / 2, ROUNDS.rows - 1 - rowOf(real))
  const [a, b] = [apartBy(spot, real), apartBy(spot, over)]
  return Math.hypot(a.cols, a.rows) <= Math.hypot(b.cols, b.rows) ? a : b
}

/* The spot a cell of the world is about, as one comes to it from another. */
export function spotOf(from: number, cell: number): number {
  const { cols, rows } = wayTo(from, cell)
  return spotAt(colOf(from) + cols, rowOf(from) + rows)
}

/* Where the ground about a spot lies in the picture of its whole world. */
export const cornerOf = (spot: number): Cell => ({ col: inStep(colOf(spot) * CELL_PX), row: inStep(rowOf(spot) * CELL_PX * FORE) })

/* How far one ground lies over and down from another. */
export function shiftOf(from: number, to: number): Cell {
  const a = cornerOf(from)
  const b = cornerOf(to)
  return { col: near(b.col - a.col, GIRTH.col), row: near(b.row - a.row, GIRTH.row) }
}

/* Where the middle of one ground lies on another. */
export function middleOf(spot: number | null, on: number): Cell | null {
  const by = spot === null ? null : shiftOf(on, spot)
  return by === null ? null : { col: MIDDLE.col + by.col, row: MIDDLE.row + by.row }
}

/* Where a place of one ground lies on another of the same world, and whether it is seen there from beyond a pole, where all lies the other way round. */
export function placeOn(from: number, { col, row }: Cell, to: number): Cell & { over: boolean } {
  const [a, b] = [cornerOf(from), cornerOf(to)]
  const x = near(a.col + col - b.col - MIDDLE.col, GIRTH.col)
  const y = near(a.row + row - b.row - MIDDLE.row, GIRTH.row)
  const beyond = { x: near(x + GIRTH.col / 2, GIRTH.col), y: near((ROUNDS.rows - 1) * CELL_PX * FORE - a.row - row + MIDDLE.row - b.row, GIRTH.row) }
  const over = Math.hypot(beyond.x, beyond.y) < Math.hypot(x, y)
  return over ? { col: beyond.x + MIDDLE.col, row: beyond.y + MIDDLE.row, over } : { col: x + MIDDLE.col, row: y + MIDDLE.row, over }
}
