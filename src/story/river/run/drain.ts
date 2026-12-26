import { PUFF } from '../../land/view/puff'
import type { Relief } from './relief'
import type { Cell } from '../../land/here'
import { LOST } from '../../yonder/yonder.constants'
import { FORE } from '../../land/ground/ground.constants'
import { DRAIN } from '../river.constants'

const { side } = DRAIN

/* Where all water of a ground runs: from the sea and the edges upward, the lowest way first, every square learns which one it runs to and how high water stands before it goes on. Made a slice at a time. */
export class Drain {
  readonly w: number
  readonly h: number
  /* How high each square lies, and how high water stands there before it runs on. */
  readonly high: Float32Array
  readonly full: Float32Array
  /* The square it runs to; itself where it ends. */
  readonly next: Int32Array
  ready = false
  private readonly heap: Int32Array
  private n = 0
  private readonly seen: Uint8Array

  /* `off`: a place that all water goes round, as if a hill stood there. */
  constructor(readonly ground: Relief, private readonly off: Cell | null = null) {
    this.w = Math.floor(ground.w / side)
    this.h = Math.floor(ground.rows / side)
    const all = this.w * this.h
    this.high = new Float32Array(all)
    this.full = new Float32Array(all)
    this.next = new Int32Array(all).fill(-1)
    this.heap = new Int32Array(all + 1)
    this.seen = new Uint8Array(all)
    this.begin()
  }

  at({ col, row }: Cell): number {
    const c = Math.max(0, Math.min(this.w - 1, Math.floor(col / side)))
    return Math.max(0, Math.min(this.h - 1, Math.floor(row / side))) * this.w + c
  }

  cell(k: number): Cell {
    return { col: (k % this.w) * side + side / 2, row: Math.floor(k / this.w) * side + side / 2 }
  }

  /* Whether a cell of the ground is kept dry. */
  isOff(o: number): boolean {
    const { ground: { w }, off } = this
    return off !== null && Math.hypot((o % w) - off.col, (Math.floor(o / w) - off.row) / FORE) < DRAIN.off
  }

  /* How much higher a square counts for being close to the place that is kept dry. */
  private hill(k: number): number {
    const at = this.cell(k)
    const near = this.off === null ? 1 : Math.hypot(at.col - this.off.col, (at.row - this.off.row) / FORE) / DRAIN.off
    return near < 1 ? DRAIN.hill * (2 - near) : 0
  }

  private begin(): void {
    const { ground: g, w, h, high } = this
    for (let k = 0; k < high.length; k++) {
      const c = k % w
      const r = (k - c) / w
      const o = (r * side + side / 2) * g.w + c * side + side / 2
      const noise = PUFF[(((r * 1.33) / DRAIN.patch) & 255) * 256 + ((c / DRAIN.patch) & 255)]
      high[k] = g.floor[o] + noise * DRAIN.wander + this.hill(k)
      if (c === 0 || r === 0 || c === w - 1 || r === h - 1 || g.wet[o] > 0 || g.floor[o] <= LOST) {
        this.push(k, high[k], k)
      }
    }
  }

  step(slice: number = DRAIN.slice): void {
    const { w, high, full } = this
    for (let q = 0; q < slice && this.n > 0; q++) {
      const k = this.pop()
      const c = k % w
      for (const [d, dc] of [[-1, -1], [1, 1], [-w, 0], [w, 0], [-w - 1, -1], [1 - w, 1], [w - 1, -1], [w + 1, 1]] as const) {
        const j = k + d
        if (j >= 0 && j < high.length && this.seen[j] === 0 && c + dc >= 0 && c + dc < w) {
          this.push(j, Math.max(full[k], high[j]), k)
        }
      }
    }
    this.ready = this.n === 0
  }

  private push(k: number, level: number, to: number): void {
    const { heap, full } = this
    this.seen[k] = 1
    this.full[k] = level
    this.next[k] = to
    let i = this.n++
    while (i > 0) {
      const up = (i - 1) >> 1
      if (full[heap[up]] <= level) {
        break
      }
      heap[i] = heap[up]
      i = up
    }
    heap[i] = k
  }

  private pop(): number {
    const { heap, full } = this
    const out = heap[0]
    const last = heap[--this.n]
    let i = 0
    for (;;) {
      let m = i * 2 + 1
      if (m >= this.n) {
        break
      }
      m += m + 1 < this.n && full[heap[m + 1]] < full[heap[m]] ? 1 : 0
      if (full[heap[m]] >= full[last]) {
        break
      }
      heap[i] = heap[m]
      i = m
    }
    heap[i] = last
    return out
  }
}
