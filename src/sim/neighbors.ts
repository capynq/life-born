import type { Bodies } from './bodies'
import { cellsAcross, wrapDelta, wrapIndex, type Period } from './period'

const EMPTY = -1
const HASH_MUL_X = 0x9e3779b1
const HASH_MUL_Y = 0x85ebca6b

function cellHash(cx: number, cy: number): number {
  const h = Math.imul(cx | 0, HASH_MUL_X) ^ Math.imul(cy | 0, HASH_MUL_Y)
  return h ^ (h >>> 15)
}

export class CellGrid {
  readonly cell: number
  readonly ascending: Int32Array
  readonly starts: Int32Array
  readonly members: Int32Array
  private readonly cellX: Float64Array
  private readonly cellY: Float64Array
  private readonly table: Int32Array
  private readonly mask: number
  private cells = 0
  private readonly wrapN: number
  private readonly wrapInverse: number
  private readonly originX: number
  private readonly originY: number
  private readonly size: number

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

  separation(b: Bodies, j: number, x: number, y: number): number {
    return this.size === 0 ? Math.hypot(b.x[j] - x, b.y[j] - y) : Math.hypot(wrapDelta(b.x[j] - x, this.size), wrapDelta(b.y[j] - y, this.size))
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

let memberScratch = new Int32Array(256)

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
        if (grid.separation(b, j, x, y) < radius) {
          total += b.mass[j]
        }
      }
    }
  }
  return total
}

export function membersWithin(grid: MassGrid, b: Bodies, x: number, y: number, radius: number): Int32Array {
  const cx = grid.colOf(x)
  const cy = grid.rowOf(y)
  let count = 0
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      const c = grid.cellAt(cx + dx, cy + dy)
      if (c === EMPTY) {
        continue
      }
      for (let p = grid.starts[c]; p < grid.starts[c + 1]; p++) {
        const j = grid.members[p]
        if (grid.separation(b, j, x, y) < radius) {
          if (count === memberScratch.length) {
            const grown = new Int32Array(memberScratch.length * 2)
            grown.set(memberScratch)
            memberScratch = grown
          }
          memberScratch[count++] = j
        }
      }
    }
  }
  const found = memberScratch.slice(0, count)
  found.sort()
  return found
}

export function pairsWithin(b: Bodies, include: (i: number) => boolean, distance: number, period: Period | null = null): Uint32Array {
  const grid = new CellGrid(b, include, distance, period)
  let found = new Int32Array(64)
  let out = new Uint32Array(128)
  let len = 0
  for (let k = 0; k < grid.ascending.length; k++) {
    const i = grid.ascending[k]
    const cx = grid.colOf(b.x[i])
    const cy = grid.rowOf(b.y[i])
    let count = 0
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const c = grid.cellAt(cx + dx, cy + dy)
        if (c === EMPTY) {
          continue
        }
        for (let p = grid.starts[c]; p < grid.starts[c + 1]; p++) {
          const j = grid.members[p]
          if (j > i && grid.separation(b, j, b.x[i], b.y[i]) < distance) {
            if (count === found.length) {
              const grown = new Int32Array(found.length * 2)
              grown.set(found)
              found = grown
            }
            found[count++] = j
          }
        }
      }
    }
    found.subarray(0, count).sort()
    if (len + 2 * count > out.length) {
      const grown = new Uint32Array(Math.max(out.length * 2, len + 2 * count))
      grown.set(out.subarray(0, len))
      out = grown
    }
    for (let q = 0; q < count; q++) {
      out[len++] = i
      out[len++] = found[q]
    }
  }
  return out.slice(0, len)
}
