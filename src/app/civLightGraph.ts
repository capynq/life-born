import type { CivBook } from './civBook'

const LINKS = 4

/* The sim's light graph on the page (LB-133): one node per settled system, whichever civs hold it, joined by every light's link columns, and its hop counts from one system. CivTrunk roots each piece of a civ that its own lanes do not join to the capital at the piece's light nearest the capital through the whole graph, so a civ split by another civ's lights still trades toward its capital side. */
export class LightGraph {
  private readonly node = new Map<number, number>()
  /* Each light row's node, -1 for a mark. */
  private nodeOf = new Int32Array(0)
  private start = new Int32Array(0)
  private next = new Int32Array(0)
  private ends = new Int32Array(0)
  private dist = new Int32Array(0)
  private wanted = new Uint8Array(0)
  private queue = new Int32Array(0)
  private size = 0

  build(book: CivBook): void {
    const { node } = this
    node.clear()
    if (this.nodeOf.length < book.count) {
      const room = Math.max(book.count, this.nodeOf.length * 2, 64)
      this.nodeOf = new Int32Array(room)
      this.ends = new Int32Array(2 * LINKS * room)
      this.next = new Int32Array(2 * LINKS * room)
    }
    for (let r = 0; r < book.count; r++) {
      let at = -1
      if (!book.isMark(r)) {
        at = node.get(book.sys[r]) ?? node.size
        node.set(book.sys[r], at)
      }
      this.nodeOf[r] = at
    }
    const n = node.size
    this.size = n
    if (this.start.length < n + 1) {
      const room = Math.max(n + 1, this.start.length * 2, 64)
      this.start = new Int32Array(room)
      this.dist = new Int32Array(room)
      this.wanted = new Uint8Array(room)
      this.queue = new Int32Array(room)
    }
    const { start, ends, next } = this
    start.fill(0, 0, n + 1)
    let links = 0
    for (let r = 0; r < book.count; r++) {
      const a = this.nodeOf[r]
      for (let l = 0; a >= 0 && l < LINKS; l++) {
        const b = node.get(book.linkOf(r, l))
        if (b !== undefined && b !== a) {
          ends[links++] = a
          ends[links++] = b
          start[a + 1]++
          start[b + 1]++
        }
      }
    }
    for (let k = 0; k < n; k++) {
      start[k + 1] += start[k]
    }
    const fill = this.queue
    fill.set(start.subarray(0, n))
    for (let k = 0; k < links; k += 2) {
      next[fill[ends[k]]++] = ends[k + 1]
      next[fill[ends[k + 1]]++] = ends[k]
    }
  }

  /* Hops from `sys` to the nodes of the light rows `rows[from..to)` (-1 where it does not reach), looking no further once it has them all; read with hopOf. */
  measureFrom(sys: number, rows: Int32Array, from: number, to: number): void {
    const { dist, wanted, queue, start, next } = this
    dist.fill(-1, 0, this.size)
    const root = this.node.get(sys)
    if (root === undefined) {
      return
    }
    wanted.fill(0, 0, this.size)
    let left = 0
    for (let k = from; k < to; k++) {
      const a = this.nodeOf[rows[k]]
      if (a >= 0 && wanted[a] === 0) {
        wanted[a] = 1
        left++
      }
    }
    let head = 0
    let tail = 0
    queue[tail++] = root
    dist[root] = 0
    left -= wanted[root]
    while (head < tail && left > 0) {
      const a = queue[head++]
      for (let e = start[a]; e < start[a + 1]; e++) {
        const b = next[e]
        if (dist[b] < 0) {
          dist[b] = dist[a] + 1
          left -= wanted[b]
          queue[tail++] = b
        }
      }
    }
  }

  /* The last measure's hops to a light row, or Infinity when it was not reached. */
  hopOf(row: number): number {
    const a = this.nodeOf[row]
    const d = a < 0 ? -1 : this.dist[a]
    return d < 0 ? Number.POSITIVE_INFINITY : d
  }
}
