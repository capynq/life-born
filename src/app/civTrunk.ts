import type { CivBook } from './civBook'
import { LightGraph } from './civLightGraph'
import type { CivShapes } from './civShapes'

/* Each civ's trade tree on the page (LB-133): a breadth-first tree over its trade links (the routes CivShapes lists) from its capital light, rebuilt only when the civs' shapes are. Per light row: its hops from the capital, its parent toward the capital, and its reach, the number of lights whose path to the capital runs through it (itself included). A lane on the tree carries the reach of its outer end, so a lane next to the capital carries most of the civ and a frontier leaf carries one: the busy core and the thin frontier come from the civ's own links. A piece of the civ the capital cannot reach (its links run only to its own civ's lights, so lights among another civ's split it) is rooted at its light nearest the capital through the whole light graph (hubOf). */

export class CivTrunk {
  hop = new Int32Array(0)
  parent = new Int32Array(0)
  reach = new Int32Array(0)
  private start = new Int32Array(0)
  private next = new Int32Array(0)
  private queue = new Int32Array(0)
  /* The shapes' version it was built from. */
  version = -1
  /* Dev readout: pieces the capital cannot reach, and the lights it does. */
  pieces = 0
  fromCapital = 0
  private readonly graph = new LightGraph()

  sync(book: CivBook, shapes: CivShapes): void {
    if (shapes.version === this.version) {
      return
    }
    this.version = shapes.version
    this.fit(book.count, shapes.routeCount)
    this.adjacency(book.count, shapes)
    this.hop.fill(-1, 0, book.count)
    this.parent.fill(-1, 0, book.count)
    this.reach.fill(1, 0, book.count)
    this.pieces = 0
    this.fromCapital = 0
    this.graph.build(book)
    for (const shape of shapes.shapes) {
      const info = book.civs.get(shape.civ)
      let measured = false
      if (shape.capital >= 0) {
        this.fromCapital += this.grow(book, shape.capital)
      }
      for (let k = shape.from; k < shape.to; k++) {
        const r = shapes.order[k]
        if (this.hop[r] < 0) {
          const alone = this.start[r] === this.start[r + 1]
          if (!alone && !measured) {
            this.graph.measureFrom(info === undefined ? -1 : book.capitalSysOf(info), shapes.order, shape.from, shape.to)
            measured = true
          }
          this.grow(book, alone ? r : this.hubOf(book, r))
          this.pieces++
        }
      }
    }
  }

  /* Whether row r roots a piece before row q: nearer the capital through the whole light graph, then more links, then the lower system id, so the order of the table's rows never matters. */
  private before(book: CivBook, r: number, q: number): boolean {
    const hr = this.graph.hopOf(r)
    const hq = this.graph.hopOf(q)
    if (hr !== hq) {
      return hr < hq
    }
    const dr = this.start[r + 1] - this.start[r]
    const dq = this.start[q + 1] - this.start[q]
    return dr !== dq ? dr > dq : book.sys[r] < book.sys[q]
  }

  /* The root of a piece the capital cannot reach through the civ's own lanes: its light nearest the capital through the whole light graph (LightGraph), so the piece's lights run toward the capital side; the graph is measured only for a people with such a piece, as it is the dear part of a rebuild. */
  private hubOf(book: CivBook, seed: number): number {
    const queue = this.queue
    let head = 0
    let tail = 0
    let best = seed
    queue[tail++] = seed
    this.hop[seed] = 0
    while (head < tail) {
      const r = queue[head++]
      if (this.before(book, r, best)) {
        best = r
      }
      for (let e = this.start[r]; e < this.start[r + 1]; e++) {
        const q = this.next[e]
        if (this.hop[q] < 0) {
          this.hop[q] = 0
          queue[tail++] = q
        }
      }
    }
    for (let k = 0; k < tail; k++) {
      this.hop[queue[k]] = -1
    }
    return best
  }

  /* The lane between light rows p and q, signed: positive when it runs from p to q, toward the capital. On the tree it carries its outer end's reach; a link off the tree carries one light, toward the end nearer the capital (the lower system id on a tie). */
  laneOf(p: number, q: number, sysP: number, sysQ: number): number {
    if (this.parent[p] === q) {
      return this.reach[p]
    }
    if (this.parent[q] === p) {
      return -this.reach[q]
    }
    const hp = this.hop[p]
    const hq = this.hop[q]
    return (hp !== hq ? hq < hp : sysQ < sysP) ? 1 : -1
  }

  private fit(rows: number, routes: number): void {
    if (this.hop.length < rows) {
      const size = Math.max(rows, this.hop.length * 2, 64)
      this.hop = new Int32Array(size)
      this.parent = new Int32Array(size)
      this.reach = new Int32Array(size)
      this.start = new Int32Array(size + 1)
      this.queue = new Int32Array(size)
    }
    if (this.next.length < 4 * routes) {
      this.next = new Int32Array(Math.max(4 * routes, this.next.length * 2, 64))
    }
  }

  /* A compact adjacency list: row r's neighbours are next[start[r]..start[r + 1]), in route order. */
  private adjacency(rows: number, shapes: CivShapes): void {
    const { routes, routeCount } = shapes
    const start = this.start
    start.fill(0, 0, rows + 1)
    for (let k = 0; k < 2 * routeCount; k++) {
      start[routes[k] + 1]++
    }
    for (let r = 0; r < rows; r++) {
      start[r + 1] += start[r]
    }
    const fill = this.queue
    fill.set(start.subarray(0, rows))
    for (let k = 0; k < routeCount; k++) {
      const p = routes[2 * k]
      const q = routes[2 * k + 1]
      this.next[fill[p]++] = q
      this.next[fill[q]++] = p
    }
  }

  /* Breadth first from `root` over rows not yet reached; then each row's parent is its neighbour one hop nearer with the lowest system id, so the tree does not depend on the order of the table's rows, and each row's reach is added to its parent's, outermost first. */
  private grow(book: CivBook, root: number): number {
    const queue = this.queue
    let head = 0
    let tail = 0
    queue[tail++] = root
    this.hop[root] = 0
    while (head < tail) {
      const r = queue[head++]
      for (let e = this.start[r]; e < this.start[r + 1]; e++) {
        const q = this.next[e]
        if (this.hop[q] < 0) {
          this.hop[q] = this.hop[r] + 1
          queue[tail++] = q
        }
      }
    }
    for (let k = 1; k < tail; k++) {
      const r = queue[k]
      let best = -1
      for (let e = this.start[r]; e < this.start[r + 1]; e++) {
        const q = this.next[e]
        if (this.hop[q] === this.hop[r] - 1 && (best < 0 || book.sys[q] < book.sys[best])) {
          best = q
        }
      }
      this.parent[r] = best
    }
    for (let k = tail - 1; k > 0; k--) {
      const r = queue[k]
      this.reach[this.parent[r]] += this.reach[r]
    }
    return tail
  }
}
