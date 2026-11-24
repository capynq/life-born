import type { Bodies } from './bodies'
import { cellsAcross, wrapDelta, wrapIndex, type Period } from './period'
import { SWEEP_MAX_CELLS, swept, sweepWrappedPairs } from './spatialHashSweep'

const EMPTY = -1
const HASH_MUL_X = 0x9e3779b1
const HASH_MUL_Y = 0x85ebca6b

/* Relative margin on squared distances: outside it the squared test agrees with Math.hypot(dx, dy) < radius, inside it the hypot decides, so callers keep their exact answers. */
const NEAR_EDGE = 1e-9

export function inside(dx: number, dy: number, radius: number): boolean {
  const d2 = dx * dx + dy * dy
  const r2 = radius * radius
  if (d2 < r2 * (1 - NEAR_EDGE)) {
    return true
  }
  if (d2 > r2 * (1 + NEAR_EDGE)) {
    return false
  }
  return Math.hypot(dx, dy) < radius
}

/* Sorts out[from, to) ascending in place; the lists are a few neighbours long. */
function sortRange(out: Int32Array, from: number, to: number): void {
  for (let p = from + 1; p < to; p++) {
    const v = out[p]
    let q = p - 1
    while (q >= from && out[q] > v) {
      out[q + 1] = out[q]
      q--
    }
    out[q + 1] = v
  }
}

function cellHash(cx: number, cy: number): number {
  const h = Math.imul(cx | 0, HASH_MUL_X) ^ Math.imul(cy | 0, HASH_MUL_Y)
  return h ^ (h >>> 15)
}

export class CellGrid {
  readonly cell: number
  readonly ascending: Int32Array
  readonly starts: Int32Array
  readonly members: Int32Array
  readonly cellX: Float64Array
  readonly cellY: Float64Array
  private readonly table: Int32Array
  private readonly mask: number
  private cells = 0
  private readonly wrapN: number
  private readonly wrapInverse: number
  private readonly originX: number
  private readonly originY: number
  private readonly size: number
  private nearTable = new Int32Array(0)
  private nearX = new Float64Array(0)
  private nearY = new Float64Array(0)
  private nearMask = -1

  /* In a periodic box the cells tile the period (n cells of side size / n, at least `cell`) and cell indices and separations wrap. */
  constructor(b: Bodies, include: (index: number) => boolean, cell: number, period: Period | null = null) {
    this.cell = cell
    this.wrapN = period === null ? 0 : cellsAcross(period.size, cell)
    this.wrapInverse = period === null ? 0 : this.wrapN / period.size
    this.originX = period === null ? 0 : period.lowX
    this.originY = period === null ? 0 : period.lowY
    this.size = period === null ? 0 : period.size
    const selected = new Int32Array(b.count)
    let n = 0
    for (let i = 0; i < b.count; i++) {
      if (include(i)) {
        selected[n++] = i
      }
    }
    this.ascending = selected.slice(0, n)
    let size = 16
    while (size < n * 2) {
      size *= 2
    }
    this.table = new Int32Array(size).fill(EMPTY)
    this.mask = size - 1
    this.cellX = new Float64Array(n)
    this.cellY = new Float64Array(n)
    const cellOf = new Int32Array(n)
    for (let k = 0; k < n; k++) {
      const i = this.ascending[k]
      cellOf[k] = this.intern(this.colOf(b.x[i]), this.rowOf(b.y[i]))
    }
    const starts = new Int32Array(this.cells + 1)
    for (let k = 0; k < n; k++) {
      starts[cellOf[k] + 1]++
    }
    for (let c = 0; c < this.cells; c++) {
      starts[c + 1] += starts[c]
    }
    const fill = starts.slice(0, this.cells)
    const members = new Int32Array(n)
    for (let k = 0; k < n; k++) {
      members[fill[cellOf[k]]++] = this.ascending[k]
    }
    this.starts = starts
    this.members = members
  }

  colOf(x: number): number {
    return this.wrapN === 0 ? Math.floor(x / this.cell) : wrapIndex(Math.floor((x - this.originX) * this.wrapInverse), this.wrapN)
  }

  rowOf(y: number): number {
    return this.wrapN === 0 ? Math.floor(y / this.cell) : wrapIndex(Math.floor((y - this.originY) * this.wrapInverse), this.wrapN)
  }

  within(b: Bodies, j: number, x: number, y: number, radius: number): boolean {
    return this.size === 0 ? inside(b.x[j] - x, b.y[j] - y, radius) : inside(wrapDelta(b.x[j] - x, this.size), wrapDelta(b.y[j] - y, this.size), radius)
  }

  separation(b: Bodies, j: number, x: number, y: number): number {
    return this.size === 0 ? Math.hypot(b.x[j] - x, b.y[j] - y) : Math.hypot(wrapDelta(b.x[j] - x, this.size), wrapDelta(b.y[j] - y, this.size))
  }

  get cellCount(): number {
    return this.cells
  }

  cellAt(cx: number, cy: number): number {
    if (this.wrapN > 0) {
      cx = wrapIndex(cx, this.wrapN)
      cy = wrapIndex(cy, this.wrapN)
    }
    let slot = cellHash(cx, cy) & this.mask
    for (;;) {
      const c = this.table[slot]
      if (c === EMPTY) {
        return EMPTY
      }
      if (this.cellX[c] === cx && this.cellY[c] === cy) {
        return c
      }
      slot = (slot + 1) & this.mask
    }
  }

  /* Whether one of the nine cells around (x, y) holds a member, as membersInto would find: one probe into the cells beside an occupied cell. */
  touches(x: number, y: number): boolean {
    if (this.nearMask < 0) {
      this.buildNear()
    }
    const cx = this.colOf(x)
    const cy = this.rowOf(y)
    let slot = cellHash(cx, cy) & this.nearMask
    for (;;) {
      const at = this.nearTable[slot]
      if (at === EMPTY) {
        return false
      }
      if (this.nearX[at] === cx && this.nearY[at] === cy) {
        return true
      }
      slot = (slot + 1) & this.nearMask
    }
  }

  private buildNear(): void {
    let size = 16
    while (size < this.cells * 18) {
      size *= 2
    }
    this.nearTable = new Int32Array(size).fill(EMPTY)
    this.nearX = new Float64Array(this.cells * 9)
    this.nearY = new Float64Array(this.cells * 9)
    this.nearMask = size - 1
    let count = 0
    for (let c = 0; c < this.cells; c++) {
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const nx = this.wrapN > 0 ? wrapIndex(this.cellX[c] + dx, this.wrapN) : this.cellX[c] + dx
          const ny = this.wrapN > 0 ? wrapIndex(this.cellY[c] + dy, this.wrapN) : this.cellY[c] + dy
          let slot = cellHash(nx, ny) & this.nearMask
          for (;;) {
            const at = this.nearTable[slot]
            if (at === EMPTY) {
              this.nearTable[slot] = count
              this.nearX[count] = nx
              this.nearY[count] = ny
              count++
              break
            }
            if (this.nearX[at] === nx && this.nearY[at] === ny) {
              break
            }
            slot = (slot + 1) & this.nearMask
          }
        }
      }
    }
  }

  private intern(cx: number, cy: number): number {
    let slot = cellHash(cx, cy) & this.mask
    for (;;) {
      const c = this.table[slot]
      if (c === EMPTY) {
        const id = this.cells++
        this.table[slot] = id
        this.cellX[id] = cx
        this.cellY[id] = cy
        return id
      }
      if (this.cellX[c] === cx && this.cellY[c] === cy) {
        return c
      }
      slot = (slot + 1) & this.mask
    }
  }
}

export type MassGrid = CellGrid

let memberScratch: Int32Array = new Int32Array(256)

export function buildMassGrid(b: Bodies, kind: number, cell: number, period: Period | null = null): MassGrid {
  return new CellGrid(b, (i) => b.kind[i] === kind, cell, period)
}

export function massWithin(grid: MassGrid, b: Bodies, x: number, y: number, radius: number): number {
  const cx = grid.colOf(x)
  const cy = grid.rowOf(y)
  let total = 0
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      const c = grid.cellAt(cx + dx, cy + dy)
      if (c === EMPTY) {
        continue
      }
      for (let p = grid.starts[c]; p < grid.starts[c + 1]; p++) {
        const j = grid.members[p]
        if (grid.within(b, j, x, y, radius)) {
          total += b.mass[j]
        }
      }
    }
  }
  return total
}

/* Writes the grid members within `radius` of (x, y) to out[from, ...) in ascending index order and returns the end; `out` is grown (and returned through `grow`) when full. */
export function membersInto(grid: MassGrid, b: Bodies, x: number, y: number, radius: number, out: Int32Array, from: number, grow: (out: Int32Array) => void): number {
  const cx = grid.colOf(x)
  const cy = grid.rowOf(y)
  let buffer = out
  let end = from
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      const c = grid.cellAt(cx + dx, cy + dy)
      if (c === EMPTY) {
        continue
      }
      for (let p = grid.starts[c]; p < grid.starts[c + 1]; p++) {
        const j = grid.members[p]
        if (grid.within(b, j, x, y, radius)) {
          if (end === buffer.length) {
            const grown = new Int32Array(buffer.length * 2)
            grown.set(buffer)
            buffer = grown
            grow(buffer)
          }
          buffer[end++] = j
        }
      }
    }
  }
  sortRange(buffer, from, end)
  return end
}

export function membersWithin(grid: MassGrid, b: Bodies, x: number, y: number, radius: number): Int32Array {
  const count = membersInto(grid, b, x, y, radius, memberScratch, 0, (grown) => {
    memberScratch = grown
  })
  return memberScratch.slice(0, count)
}

let pairI = new Int32Array(256)
let pairJ = new Int32Array(256)
let byJ = new Int32Array(256)
let histogram = new Int32Array(256)

function pushPair(at: number, i: number, j: number): void {
  if (at === pairI.length) {
    const grownI = new Int32Array(at * 2)
    grownI.set(pairI)
    pairI = grownI
    const grownJ = new Int32Array(at * 2)
    grownJ.set(pairJ)
    pairJ = grownJ
  }
  pairI[at] = i
  pairJ[at] = j
}

/* Pairs (i, j) with i < j between distinct cells a and c, tested from the lower index as the per-body scan tests them. */
function crossPairs(grid: CellGrid, b: Bodies, a: number, c: number, distance: number, count: number): number {
  const { starts, members } = grid
  for (let p = starts[a]; p < starts[a + 1]; p++) {
    const u = members[p]
    for (let q = starts[c]; q < starts[c + 1]; q++) {
      const v = members[q]
      const i = u < v ? u : v
      const j = u < v ? v : u
      if (grid.within(b, j, b.x[i], b.y[i], distance)) {
        pushPair(count++, i, j)
      }
    }
  }
  return count
}

let sweepSelected = new Int32Array(256)
let sweepCellX = new Float64Array(256)
let sweepCellY = new Float64Array(256)

/* The pairs of a periodic box through the sorted sweep: the same cells as CellGrid, each two adjacent cells met once and the same test, so the same pairs, pushed in another order that the sort below undoes. */
function sweepPairs(b: Bodies, include: (i: number) => boolean, distance: number, period: Period, n: number): number {
  if (sweepCellX.length < b.count) {
    const capacity = Math.max(256, 2 * b.count)
    sweepSelected = new Int32Array(capacity)
    sweepCellX = new Float64Array(capacity)
    sweepCellY = new Float64Array(capacity)
  }
  const inverse = n / period.size
  let selected = 0
  for (let i = 0; i < b.count; i++) {
    if (include(i)) {
      sweepSelected[selected++] = i
      sweepCellX[i] = wrapIndex(Math.floor((b.x[i] - period.lowX) * inverse), n)
      sweepCellY[i] = wrapIndex(Math.floor((b.y[i] - period.lowY) * inverse), n)
    }
  }
  const found = sweepWrappedPairs(b, sweepSelected, selected, sweepCellX, sweepCellY, n, period.size, 0.5 * distance)
  const { i: foundI, j: foundJ } = swept
  for (let k = 0; k < found; k++) {
    const u = foundI[k]
    const v = foundJ[k]
    pushPair(k, u < v ? u : v, u < v ? v : u)
  }
  return found
}

/* Every pair (i, j), i < j, of included bodies closer than `distance`, as [i, j, ...] ordered by i then j. Each cell meets itself and four forward neighbours once, and a two-pass counting sort puts the pairs in order. */
export function pairsWithin(b: Bodies, include: (i: number) => boolean, distance: number, period: Period | null = null): Uint32Array {
  const wrapN = period === null ? 0 : cellsAcross(period.size, distance)
  const count = period !== null && wrapN <= SWEEP_MAX_CELLS ? sweepPairs(b, include, distance, period, wrapN) : gridPairs(b, include, distance, period)
  return sortedPairsOf(b, count)
}

function gridPairs(b: Bodies, include: (i: number) => boolean, distance: number, period: Period | null): number {
  const grid = new CellGrid(b, include, distance, period)
  const { starts, members, cellX, cellY } = grid
  let count = 0
  for (let c = 0; c < grid.cellCount; c++) {
    for (let p = starts[c]; p < starts[c + 1]; p++) {
      const i = members[p]
      const xi = b.x[i]
      const yi = b.y[i]
      for (let q = p + 1; q < starts[c + 1]; q++) {
        const j = members[q]
        if (grid.within(b, j, xi, yi, distance)) {
          pushPair(count++, i, j)
        }
      }
    }
    const cx = cellX[c]
    const cy = cellY[c]
    for (let f = 0; f < 4; f++) {
      const d = f === 0 ? grid.cellAt(cx + 1, cy - 1) : f === 1 ? grid.cellAt(cx + 1, cy) : f === 2 ? grid.cellAt(cx + 1, cy + 1) : grid.cellAt(cx, cy + 1)
      if (d !== EMPTY) {
        count = crossPairs(grid, b, c, d, distance, count)
      }
    }
  }
  return count
}

function sortedPairsOf(b: Bodies, count: number): Uint32Array {
  const n = b.count + 1
  if (histogram.length < n) {
    histogram = new Int32Array(n)
  }
  if (byJ.length < count) {
    byJ = new Int32Array(pairI.length)
  }
  histogram.fill(0, 0, n)
  for (let k = 0; k < count; k++) {
    histogram[pairJ[k] + 1]++
  }
  for (let v = 1; v < n; v++) {
    histogram[v] += histogram[v - 1]
  }
  for (let k = 0; k < count; k++) {
    byJ[histogram[pairJ[k]]++] = k
  }
  histogram.fill(0, 0, n)
  for (let k = 0; k < count; k++) {
    histogram[pairI[k] + 1]++
  }
  for (let v = 1; v < n; v++) {
    histogram[v] += histogram[v - 1]
  }
  const out = new Uint32Array(2 * count)
  for (let t = 0; t < count; t++) {
    const k = byJ[t]
    const at = histogram[pairI[k]]++
    out[2 * at] = pairI[k]
    out[2 * at + 1] = pairJ[k]
  }
  return out
}
