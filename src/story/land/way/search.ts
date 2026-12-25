import { lengthOf } from '../../village/lay/lie'
import type { Cell } from '../here'
import type { Floor } from './floor'
import { AROUND, BESIDE } from './way.constants'

const ALL = 255

/* The shortest way over the squares of a floor from one to another that hangs together with it, a little at a time. */
export class Search {
  private cost = new Float32Array(0)
  private from = new Int32Array(0)
  private done = new Uint8Array(0)
  /* The squares still to look at, the best first: a heap. */
  private readonly keys: number[] = []
  private readonly worth: number[] = []
  private start = -1
  private goal = -1
  private to: Cell = { col: 0, row: 0 }

  constructor(private readonly floor: Floor) {}

  begin(from: number, to: number): void {
    const n = this.floor.part.length
    if (this.cost.length !== n) {
      this.cost = new Float32Array(n)
      this.from = new Int32Array(n)
      this.done = new Uint8Array(n)
    }
    this.cost.fill(Infinity)
    this.done.fill(0)
    this.keys.length = 0
    this.worth.length = 0
    this.start = from
    this.goal = to
    this.to = this.floor.spot(to)
    this.cost[from] = 0
    this.push(from, 0)
  }

  /* Looks at no more than `n` squares; true when it is through. */
  work(n: number): boolean {
    for (let k = 0; k < n; k++) {
      const o = this.pop()
      if (o < 0 || o === this.goal) {
        return true
      }
      if (this.done[o] === 0) {
        this.done[o] = 1
        this.look(o)
      }
    }
    return false
  }

  private look(o: number): void {
    const { floor, cost, done, to } = this
    const { col, row, links, cols } = floor
    for (let k = 0; k < AROUND.length; k++) {
      const next = o + AROUND[k][1] * cols + AROUND[k][0]
      if ((links[o] & (1 << k)) === 0 || done[next] === 1) {
        continue
      }
      const all = cost[o] + lengthOf(col[next] - col[o], row[next] - row[o]) * floor.slow(next) * (links[next] === ALL ? 1 : BESIDE)
      if (all < cost[next]) {
        cost[next] = all
        this.from[next] = o
        this.push(next, all + lengthOf(to.col - col[next], to.row - row[next]))
      }
    }
  }

  /* The places on the way, and how long it is to each. */
  way(): { spots: Cell[]; sums: number[] } {
    const spots: Cell[] = []
    const sums: number[] = []
    for (let o = this.goal; ; o = this.from[o]) {
      spots.push(this.floor.spot(o))
      sums.push(this.cost[o])
      if (o === this.start || this.cost[o] === Infinity) {
        break
      }
    }
    return { spots: spots.reverse(), sums: sums.reverse() }
  }

  private push(o: number, worth: number): void {
    const { keys, worth: w } = this
    let k = keys.length
    while (k > 0) {
      const up = (k - 1) >> 1
      if (w[up] <= worth) {
        break
      }
      keys[k] = keys[up]
      w[k] = w[up]
      k = up
    }
    keys[k] = o
    w[k] = worth
  }

  private pop(): number {
    const { keys, worth: w } = this
    const top = keys[0] ?? -1
    const o = keys.pop()
    const worth = w.pop()
    if (o === undefined || worth === undefined || keys.length === 0) {
      return top
    }
    let k = 0
    for (;;) {
      let low = 2 * k + 1
      if (low >= keys.length) {
        break
      }
      low += low + 1 < keys.length && w[low + 1] < w[low] ? 1 : 0
      if (w[low] >= worth) {
        break
      }
      keys[k] = keys[low]
      w[k] = w[low]
      k = low
    }
    keys[k] = o
    w[k] = worth
    return top
  }
}
