import type { Bodies } from './bodies'
import { cellsAcross, wrapDelta, wrapIndex, type Period } from './period'

const MIN_TABLE = 16
const EMPTY = -1
const HASH_MUL_X = 0x9e3779b1
const HASH_MUL_Y = 0x85ebca6b
const KEY_SCALE = 2 ** 26
const FORWARD_NEIGHBOURS = [1, -1, 1, 0, 1, 1, 0, 1]
const COUNTING_SLACK = 16384

/* Relative margin on squared distances: clear of it the squared test agrees with Math.hypot(dx, dy) < reach, and near the edge the hypot itself decides, so the answer is exactly the hypot's. */
const NEAR_EDGE = 1e-9

function within(dx: number, dy: number, reach: number): boolean {
  const d2 = dx * dx + dy * dy
  const r2 = reach * reach
  if (d2 < r2 * (1 - NEAR_EDGE)) {
    return true
  }
  if (d2 > r2 * (1 + NEAR_EDGE)) {
    return false
  }
  return Math.hypot(dx, dy) < reach
}

export function overlaps(b: Bodies, i: number, j: number): boolean {
  const dx = b.x[i] - b.x[j]
  const dy = b.y[i] - b.y[j]
  const reach = b.radius[i] + b.radius[j]
  if (Math.abs(dx) >= reach || Math.abs(dy) >= reach) {
    return false
  }
  return within(dx, dy, reach)
}

export function overlapsWrapped(b: Bodies, i: number, j: number, size: number): boolean {
  const dx = wrapDelta(b.x[i] - b.x[j], size)
  const dy = wrapDelta(b.y[i] - b.y[j], size)
  const reach = b.radius[i] + b.radius[j]
  if (Math.abs(dx) >= reach || Math.abs(dy) >= reach) {
    return false
  }
  return within(dx, dy, reach)
}

function capacityFor(current: number, needed: number): number {
  let capacity = Math.max(MIN_TABLE, current)
  while (capacity < needed) {
    capacity *= 2
  }
  return capacity
}

function ensureInt32(current: Int32Array, needed: number): Int32Array {
  return current.length >= needed ? current : new Int32Array(capacityFor(current.length, needed))
}

function ensureUint32(current: Uint32Array, needed: number): Uint32Array {
  return current.length >= needed ? current : new Uint32Array(capacityFor(current.length, needed))
}

function ensureFloat64(current: Float64Array, needed: number): Float64Array {
  return current.length >= needed ? current : new Float64Array(capacityFor(current.length, needed))
}

function cellHash(cx: number, cy: number): number {
  const h = Math.imul(cx | 0, HASH_MUL_X) ^ Math.imul(cy | 0, HASH_MUL_Y)
  return h ^ (h >>> 15)
}

export class SpatialHash {
  private readonly inverse: number
  private readonly half: number
  private links: Int32Array = new Int32Array(0)
  private keyX: Float64Array = new Float64Array(0)
  private keyY: Float64Array = new Float64Array(0)
  private cellX: Float64Array = new Float64Array(0)
  private cellY: Float64Array = new Float64Array(0)
  private head: Int32Array = new Int32Array(0)
  private smalls: Int32Array = new Int32Array(0)
  private bigs: Int32Array = new Int32Array(0)
  private pairA: Uint32Array = new Uint32Array(0)
  private pairB: Uint32Array = new Uint32Array(0)
  private order: Uint32Array = new Uint32Array(0)
  private keys: Float64Array = new Float64Array(0)
  private pairCount = 0
  private hist: Int32Array = new Int32Array(0)
  private occupied: Int32Array = new Int32Array(0)
  private occupiedCount = 0
  private scratch: Uint32Array = new Uint32Array(0)
  private tableMask = 0
  private readonly cellSize: number
  private wrapN = 0
  private wrapInverse = 0
  private size = 0
  private originX = 0
  private originY = 0

  constructor(cellSize: number) {
    this.cellSize = cellSize
    this.inverse = 1 / cellSize
    this.half = cellSize / 2
  }

  /* In a periodic box the cells tile the period (n cells of side size / n, at least cellSize) and cell indices and separations wrap. */
  private setPeriod(period: Period | null): void {
    if (period === null) {
      this.wrapN = 0
      this.size = 0
      return
    }
    this.wrapN = cellsAcross(period.size, this.cellSize)
    this.wrapInverse = this.wrapN / period.size
    this.size = period.size
    this.originX = period.lowX
    this.originY = period.lowY
  }

  private colRaw(x: number): number {
    return this.wrapN === 0 ? Math.floor(x * this.inverse) : Math.floor((x - this.originX) * this.wrapInverse)
  }

  private rowRaw(y: number): number {
    return this.wrapN === 0 ? Math.floor(y * this.inverse) : Math.floor((y - this.originY) * this.wrapInverse)
  }

  private colOf(x: number): number {
    return this.wrapN === 0 ? Math.floor(x * this.inverse) : wrapIndex(this.colRaw(x), this.wrapN)
  }

  private rowOf(y: number): number {
    return this.wrapN === 0 ? Math.floor(y * this.inverse) : wrapIndex(this.rowRaw(y), this.wrapN)
  }

  private meets(b: Bodies, i: number, j: number): boolean {
    return this.size === 0 ? overlaps(b, i, j) : overlapsWrapped(b, i, j, this.size)
  }

  findOverlaps(b: Bodies, include: (index: number) => boolean, out: Int32Array | null, period: Period | null = null): Uint32Array {
    this.setPeriod(period)
    const n = b.count
    this.links = out !== null && out.length >= n ? out : ensureInt32(this.links, n)
    this.cellX = ensureFloat64(this.cellX, n)
    this.cellY = ensureFloat64(this.cellY, n)
    this.smalls = ensureInt32(this.smalls, n)
    this.bigs = ensureInt32(this.bigs, n)
    this.pairCount = 0

    let smallCount = 0
    let bigCount = 0
    for (let i = 0; i < n; i++) {
      if (!include(i)) {
        continue
      }
      if (b.radius[i] > this.half) {
        this.bigs[bigCount++] = i
      } else {
        this.cellX[i] = this.colOf(b.x[i])
        this.cellY[i] = this.rowOf(b.y[i])
        this.smalls[smallCount++] = i
      }
    }

    this.buildTable(smallCount)
    if (this.wrapN >= 3) {
      this.collectWrappedPairs(b)
    } else {
      this.collectSmallPairs(b)
    }
    this.collectBigPairs(b, bigCount)
    return this.sortedPairs()
  }

  findProbeOverlaps(b: Bodies, probe: (index: number) => boolean, target: (index: number) => boolean, period: Period | null = null): Uint32Array {
    this.setPeriod(period)
    const n = b.count
    this.links = ensureInt32(this.links, n)
    this.cellX = ensureFloat64(this.cellX, n)
    this.cellY = ensureFloat64(this.cellY, n)
    this.smalls = ensureInt32(this.smalls, n)
    this.bigs = ensureInt32(this.bigs, n)
    this.pairCount = 0

    let smallCount = 0
    let bigCount = 0
    for (let i = 0; i < n; i++) {
      if (!target(i)) {
        continue
      }
      if (b.radius[i] > this.half) {
        this.bigs[bigCount++] = i
      } else {
        this.cellX[i] = this.colOf(b.x[i])
        this.cellY[i] = this.rowOf(b.y[i])
        this.smalls[smallCount++] = i
      }
    }

    this.buildTable(smallCount)
    for (let i = 0; i < n; i++) {
      if (!probe(i)) {
        continue
      }
      if (b.radius[i] > this.half) {
        this.probeAgainstAllTargets(b, i, smallCount, bigCount)
        continue
      }
      const cx = this.colOf(b.x[i])
      const cy = this.rowOf(b.y[i])
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          for (let j = this.cellHead(cx + dx, cy + dy); j !== EMPTY; j = this.links[j]) {
            if (j !== i && this.meets(b, i, j)) {
              this.push(b, i, j)
            }
          }
        }
      }
      for (let s = 0; s < bigCount; s++) {
        const big = this.bigs[s]
        if (big !== i && this.meets(b, i, big)) {
          this.push(b, i, big)
        }
      }
    }
    return this.sortedPairs()
  }

  private probeAgainstAllTargets(b: Bodies, probe: number, smallCount: number, bigCount: number): void {
    for (let s = 0; s < smallCount; s++) {
      const j = this.smalls[s]
      if (j !== probe && this.meets(b, probe, j)) {
        this.push(b, probe, j)
      }
    }
    for (let s = 0; s < bigCount; s++) {
      const j = this.bigs[s]
      if (j !== probe && this.meets(b, probe, j)) {
        this.push(b, probe, j)
      }
    }
  }

  private buildTable(smallCount: number): void {
    let size = MIN_TABLE
    while (size < smallCount * 2) {
      size *= 2
    }
    this.head = ensureInt32(this.head, size)
    this.keyX = ensureFloat64(this.keyX, size)
    this.keyY = ensureFloat64(this.keyY, size)
    this.head.fill(EMPTY, 0, size)
    this.tableMask = size - 1
    this.occupied = ensureInt32(this.occupied, smallCount)
    this.occupiedCount = 0
    for (let s = 0; s < smallCount; s++) {
      const i = this.smalls[s]
      const cx = this.cellX[i]
      const cy = this.cellY[i]
      let slot = cellHash(cx, cy) & this.tableMask
      while (this.head[slot] !== EMPTY && (this.keyX[slot] !== cx || this.keyY[slot] !== cy)) {
        slot = (slot + 1) & this.tableMask
      }
      if (this.head[slot] === EMPTY) {
        this.occupied[this.occupiedCount++] = slot
      }
      this.keyX[slot] = cx
      this.keyY[slot] = cy
      this.links[i] = this.head[slot]
      this.head[slot] = i
    }
  }

  /* cellHead for a cell already inside the wrapped index range */
  private wrappedHead(cx: number, cy: number): number {
    const { head, keyX, keyY, tableMask } = this
    let slot = cellHash(cx, cy) & tableMask
    for (;;) {
      const h = head[slot]
      if (h === EMPTY) {
        return EMPTY
      }
      if (keyX[slot] === cx && keyY[slot] === cy) {
        return h
      }
      slot = (slot + 1) & tableMask
    }
  }

  /* Pairs among the cells of a periodic box: each occupied cell against itself and its four forward neighbours, with neighbour indices wrapped by a compare instead of a modulo. The set of pairs is the one collectSmallPairs finds; the order does not matter, since sortedPairs orders them. */
  private collectWrappedPairs(b: Bodies): void {
    const n = this.wrapN
    const size = this.size
    const { links, keyX, keyY, head, occupied } = this
    const { x, y, radius } = b
    for (let o = 0; o < this.occupiedCount; o++) {
      const slot = occupied[o]
      const first = head[slot]
      for (let i = first; i !== EMPTY; i = links[i]) {
        const xi = x[i]
        const yi = y[i]
        const ri = radius[i]
        for (let j = links[i]; j !== EMPTY; j = links[j]) {
          const dx = wrapDelta(xi - x[j], size)
          const dy = wrapDelta(yi - y[j], size)
          const reach = ri + radius[j]
          if (Math.abs(dx) < reach && Math.abs(dy) < reach && within(dx, dy, reach)) {
            this.push(b, i, j)
          }
        }
      }
      const cx = keyX[slot]
      const cy = keyY[slot]
      const right = cx + 1 === n ? 0 : cx + 1
      const down = cy - 1 < 0 ? n - 1 : cy - 1
      const up = cy + 1 === n ? 0 : cy + 1
      for (let f = 0; f < 4; f++) {
        const neighbour = f === 0 ? this.wrappedHead(right, down) : f === 1 ? this.wrappedHead(right, cy) : f === 2 ? this.wrappedHead(right, up) : this.wrappedHead(cx, up)
        if (neighbour === EMPTY) {
          continue
        }
        for (let i = first; i !== EMPTY; i = links[i]) {
          const xi = x[i]
          const yi = y[i]
          const ri = radius[i]
          for (let j = neighbour; j !== EMPTY; j = links[j]) {
            const dx = wrapDelta(xi - x[j], size)
            const dy = wrapDelta(yi - y[j], size)
            const reach = ri + radius[j]
            if (Math.abs(dx) < reach && Math.abs(dy) < reach && within(dx, dy, reach)) {
              this.push(b, i, j)
            }
          }
        }
      }
    }
  }

  private cellHead(cx: number, cy: number): number {
    if (this.wrapN > 0) {
      cx = wrapIndex(cx, this.wrapN)
      cy = wrapIndex(cy, this.wrapN)
    }
    let slot = cellHash(cx, cy) & this.tableMask
    while (this.head[slot] !== EMPTY) {
      if (this.keyX[slot] === cx && this.keyY[slot] === cy) {
        return this.head[slot]
      }
      slot = (slot + 1) & this.tableMask
    }
    return EMPTY
  }

  private collectSmallPairs(b: Bodies): void {
    const size = this.tableMask + 1
    for (let slot = 0; slot < size; slot++) {
      const head = this.head[slot]
      if (head === EMPTY) {
        continue
      }
      for (let i = head; i !== EMPTY; i = this.links[i]) {
        for (let j = this.links[i]; j !== EMPTY; j = this.links[j]) {
          if (this.meets(b, i, j)) {
            this.push(b, i, j)
          }
        }
      }
      const cx = this.keyX[slot]
      const cy = this.keyY[slot]
      for (let f = 0; f < FORWARD_NEIGHBOURS.length; f += 2) {
        const neighbour = this.cellHead(cx + FORWARD_NEIGHBOURS[f], cy + FORWARD_NEIGHBOURS[f + 1])
        if (neighbour === EMPTY) {
          continue
        }
        for (let i = head; i !== EMPTY; i = this.links[i]) {
          for (let j = neighbour; j !== EMPTY; j = this.links[j]) {
            if (this.meets(b, i, j)) {
              this.push(b, i, j)
            }
          }
        }
      }
    }
  }

  private collectBigPairs(b: Bodies, bigCount: number): void {
    for (let s = 0; s < bigCount; s++) {
      const big = this.bigs[s]
      const reach = b.radius[big] + this.half
      let x0 = this.colRaw(b.x[big] - reach) - 1
      let x1 = this.colRaw(b.x[big] + reach) + 1
      let y0 = this.rowRaw(b.y[big] - reach) - 1
      let y1 = this.rowRaw(b.y[big] + reach) + 1
      if (this.wrapN > 0 && x1 - x0 >= this.wrapN) {
        x0 = 0
        x1 = this.wrapN - 1
      }
      if (this.wrapN > 0 && y1 - y0 >= this.wrapN) {
        y0 = 0
        y1 = this.wrapN - 1
      }
      for (let cx = x0; cx <= x1; cx++) {
        for (let cy = y0; cy <= y1; cy++) {
          for (let j = this.cellHead(cx, cy); j !== EMPTY; j = this.links[j]) {
            if (this.meets(b, big, j)) {
              this.push(b, big, j)
            }
          }
        }
      }
    }
    for (let p = 0; p < bigCount; p++) {
      for (let q = p + 1; q < bigCount; q++) {
        const i = this.bigs[p]
        const j = this.bigs[q]
        if (this.meets(b, i, j)) {
          this.push(b, i, j)
        }
      }
    }
  }

  private push(b: Bodies, i: number, j: number): void {
    if (this.pairCount === this.pairA.length) {
      const capacity = capacityFor(this.pairA.length, this.pairCount + 1)
      const nextA = new Uint32Array(capacity)
      const nextB = new Uint32Array(capacity)
      nextA.set(this.pairA.subarray(0, this.pairCount))
      nextB.set(this.pairB.subarray(0, this.pairCount))
      this.pairA = nextA
      this.pairB = nextB
    }
    const idI = b.id[i]
    const idJ = b.id[j]
    this.pairA[this.pairCount] = idI < idJ ? idI : idJ
    this.pairB[this.pairCount] = idI < idJ ? idJ : idI
    this.pairCount++
  }

  private countingSortedPairs(result: Uint32Array, m: number, maxId: number): Uint32Array {
    const a = this.pairA
    const bb = this.pairB
    const size = maxId + 2
    this.hist = ensureInt32(this.hist, size)
    this.scratch = ensureUint32(this.scratch, m)
    this.order = ensureUint32(this.order, m)
    const hist = this.hist
    const byB = this.scratch
    const order = this.order
    hist.fill(0, 0, size)
    for (let k = 0; k < m; k++) {
      hist[bb[k] + 1]++
    }
    for (let v = 1; v < size; v++) {
      hist[v] += hist[v - 1]
    }
    for (let k = 0; k < m; k++) {
      byB[hist[bb[k]]++] = k
    }
    hist.fill(0, 0, size)
    for (let k = 0; k < m; k++) {
      hist[a[k] + 1]++
    }
    for (let v = 1; v < size; v++) {
      hist[v] += hist[v - 1]
    }
    for (let t = 0; t < m; t++) {
      const p = byB[t]
      order[hist[a[p]]++] = p
    }
    for (let k = 0; k < m; k++) {
      const p = order[k]
      result[2 * k] = a[p]
      result[2 * k + 1] = bb[p]
    }
    return result
  }

  private sortedPairs(): Uint32Array {
    const m = this.pairCount
    const a = this.pairA
    const bb = this.pairB
    const result = new Uint32Array(m * 2)
    let maxB = 0
    for (let k = 0; k < m; k++) {
      if (bb[k] > maxB) {
        maxB = bb[k]
      }
    }
    if (maxB <= 2 * m + COUNTING_SLACK) {
      return this.countingSortedPairs(result, m, maxB)
    }
    if (maxB < KEY_SCALE) {
      this.keys = ensureFloat64(this.keys, m)
      const keys = this.keys.subarray(0, m)
      for (let k = 0; k < m; k++) {
        keys[k] = a[k] * KEY_SCALE + bb[k]
      }
      keys.sort()
      for (let k = 0; k < m; k++) {
        const key = keys[k]
        const first = Math.floor(key / KEY_SCALE)
        result[2 * k] = first
        result[2 * k + 1] = key - first * KEY_SCALE
      }
      return result
    }
    this.order = ensureUint32(this.order, m)
    const order = this.order.subarray(0, m)
    for (let k = 0; k < m; k++) {
      order[k] = k
    }
    order.sort((p, q) => a[p] - a[q] || bb[p] - bb[q])
    for (let k = 0; k < m; k++) {
      const p = order[k]
      result[2 * k] = a[p]
      result[2 * k + 1] = bb[p]
    }
    return result
  }
}
