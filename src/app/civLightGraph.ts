import type { CivBook } from './civBook'

const LINKS = 4

/* The sim's light graph on the page (LB-133): one node per settled system, whichever civs hold it, joined by every light's link columns, and its hop counts from one system. CivTrunk roots each piece of a civ that its own lanes do not join to the capital at the piece's light nearest the capital through the whole graph, so a civ split by another civ's lights still trades toward its capital side. */
export class LightGraph {
  private readonly node = new Map<number, number>()
  private start = new Int32Array(0)
  private next = new Int32Array(0)
  private dist = new Int32Array(0)
  private queue = new Int32Array(0)
  private size = 0

  build(book: CivBook): void {
    this.node.clear()
    for (let r = 0; r < book.count; r++) {
      if (!book.isMark(r) && !this.node.has(book.sys[r])) {
        this.node.set(book.sys[r], this.node.size)
      }
    }
    const n = this.node.size
    this.size = n
    if (this.start.length < n + 1) {
      const room = Math.max(n + 1, this.start.length * 2, 64)
      this.start = new Int32Array(room)
      this.dist = new Int32Array(room)
      this.queue = new Int32Array(room)
    }
    if (this.next.length < 2 * LINKS * book.count) {
      this.next = new Int32Array(Math.max(2 * LINKS * book.count, this.next.length * 2, 64))
    }
    const start = this.start
    start.fill(0, 0, n + 1)
    this.eachLink(book, (a, b) => {
      start[a + 1]++
      start[b + 1]++
    })
    for (let k = 0; k < n; k++) {
      start[k + 1] += start[k]
    }
    const fill = this.queue
    fill.set(start.subarray(0, n))
    this.eachLink(book, (a, b) => {
      this.next[fill[a]++] = b
      this.next[fill[b]++] = a
    })
  }

  /* Hops from `sys` to every node (-1 where it does not reach); read with hopOf. */
  measureFrom(sys: number): void {
    this.dist.fill(-1, 0, this.size)
    const root = this.node.get(sys)
    if (root === undefined) {
      return
    }
    let head = 0
    let tail = 0
    this.queue[tail++] = root
    this.dist[root] = 0
    while (head < tail) {
      const a = this.queue[head++]
      for (let e = this.start[a]; e < this.start[a + 1]; e++) {
        const b = this.next[e]
        if (this.dist[b] < 0) {
          this.dist[b] = this.dist[a] + 1
          this.queue[tail++] = b
        }
      }
    }
  }

  /* The last measure's hops to `sys`, or Infinity when it was not reached. */
  hopOf(sys: number): number {
    const a = this.node.get(sys)
    const d = a === undefined ? -1 : this.dist[a]
    return d < 0 ? Number.POSITIVE_INFINITY : d
  }

  private eachLink(book: CivBook, visit: (a: number, b: number) => void): void {
    for (let r = 0; r < book.count; r++) {
      if (book.isMark(r)) {
        continue
      }
      const a = this.node.get(book.sys[r])
      for (let l = 0; a !== undefined && l < LINKS; l++) {
        const b = this.node.get(book.linkOf(r, l))
        if (b !== undefined && b !== a) {
          visit(a, b)
        }
      }
    }
  }
}
