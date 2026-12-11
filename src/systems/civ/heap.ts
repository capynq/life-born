/* The key heap: rows [year, prio, seq, kind, civ, a, b, launch] in one Float64Array, ordered by (year, prio, seq). seq is unique per push, so the order is total and never depends on how pushes were grouped. prio is 0 except for foundings, whose same-year ties go by (birth kind, sysId, slot). launch is the year a ship set out, written for settle and probe keys (-1 for every other key, and for a ship keyed before the column existed): it is never read by the model, only by the frame's ship table. `stride` marks a heap written with the column; one without it is widened on the first read after a restore (features/civs/state.ts). */
export const ROW = 8
export const LAUNCH_NONE = -1
const OLD_ROW = 7

export class KeyHeap {
  rows: Float64Array
  size = 0
  stride = ROW

  constructor(capacity = 64) {
    this.rows = new Float64Array(capacity * ROW)
  }

  private before(i: number, j: number): boolean {
    const r = this.rows
    const a = i * ROW
    const b = j * ROW
    if (r[a] !== r[b]) {
      return r[a] < r[b]
    }
    if (r[a + 1] !== r[b + 1]) {
      return r[a + 1] < r[b + 1]
    }
    return r[a + 2] < r[b + 2]
  }

  private swap(i: number, j: number): void {
    const r = this.rows
    for (let k = 0; k < ROW; k++) {
      const t = r[i * ROW + k]
      r[i * ROW + k] = r[j * ROW + k]
      r[j * ROW + k] = t
    }
  }

  push(year: number, prio: number, seq: number, kind: number, civ: number, a: number, b: number, launch = LAUNCH_NONE): void {
    if ((this.size + 1) * ROW > this.rows.length) {
      const grown = new Float64Array(this.rows.length * 2)
      grown.set(this.rows)
      this.rows = grown
    }
    const o = this.size * ROW
    const r = this.rows
    r[o] = year
    r[o + 1] = prio
    r[o + 2] = seq
    r[o + 3] = kind
    r[o + 4] = civ
    r[o + 5] = a
    r[o + 6] = b
    r[o + 7] = launch
    let i = this.size++
    while (i > 0) {
      const up = (i - 1) >> 1
      if (!this.before(i, up)) {
        break
      }
      this.swap(i, up)
      i = up
    }
  }

  peekYear(): number {
    return this.size === 0 ? Infinity : this.rows[0]
  }

  pop(out: Float64Array): void {
    const r = this.rows
    for (let k = 0; k < ROW; k++) {
      out[k] = r[k]
    }
    this.size--
    if (this.size === 0) {
      return
    }
    const last = this.size * ROW
    for (let k = 0; k < ROW; k++) {
      r[k] = r[last + k]
    }
    let i = 0
    for (;;) {
      const left = 2 * i + 1
      const right = left + 1
      let best = i
      if (left < this.size && this.before(left, best)) {
        best = left
      }
      if (right < this.size && this.before(right, best)) {
        best = right
      }
      if (best === i) {
        return
      }
      this.swap(i, best)
      i = best
    }
  }

  /* The live rows sorted by (year, prio, seq): a canonical form for the digest and the page. */
  sorted(): number[][] {
    const out: number[][] = []
    for (let i = 0; i < this.size; i++) {
      out.push(Array.from(this.rows.subarray(i * ROW, (i + 1) * ROW)))
    }
    return out.sort((x, y) => x[0] - y[0] || x[1] - y[1] || x[2] - y[2])
  }
}

/* A heap saved before the launch column (rules 18 and older): rows of 7 numbers, widened in place with no launch year. */
export function widenHeap(heap: KeyHeap): void {
  const old = heap.rows
  const rows = new Float64Array((old.length / OLD_ROW) * ROW)
  for (let i = 0; i < heap.size; i++) {
    rows.set(old.subarray(i * OLD_ROW, (i + 1) * OLD_ROW), i * ROW)
    rows[i * ROW + OLD_ROW] = LAUNCH_NONE
  }
  heap.rows = rows
  heap.stride = ROW
}
