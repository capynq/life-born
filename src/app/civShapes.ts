import { wrapDelta } from '../sim/period'
import { LIGHT_FLAG } from '../systems/civ/config'
import type { CivBook } from './civBook'

/* Where the lights stand when the shapes are rebuilt: the frame the book was just read from. */
export interface ShapePlaces {
  x: ArrayLike<number>
  y: ArrayLike<number>
  period: number
}

/* Each civ's map shape in table terms (LB-124), rebuilt only when the book's rows or lights change (`rev`): its settled light rows in one run (so the territory renderer meets a civ's stamps together), the row of its capital, its team for contact fronts (a breakaway and its parent share one, so they meet on a border, not a front), and its trade routes as row pairs from the light rows' link columns. A civ with no settled light (before the leap, or one that stayed home) keeps an empty run and is drawn at its home. */

export interface CivShape {
  civ: number
  from: number
  to: number
  capital: number
  team: number
}

const LINKS = 4
const MAX_ROUTES = 1200
const MAX_SPACED = 600

export class CivShapes {
  readonly shapes: CivShape[] = []
  readonly byCiv = new Map<number, CivShape>()
  /* Light rows in civ runs; `shapes[k]` spans order[from..to). */
  order = new Int32Array(0)
  /* Pairs of light rows joined by a trade link. */
  routes = new Int32Array(0)
  routeCount = 0
  /* World spacing per run entry (same index as `order`): the wrapped distance to the second-nearest light of the same civ, the nearest when it has one other, 0 alone. A light's map reach follows it, so a civ's lights join into one region however sparse or dense it is. */
  space = new Float32Array(0)
  private rev = -1

  sync(book: CivBook, places?: ShapePlaces): boolean {
    if (book.rev === this.rev) {
      return false
    }
    this.rev = book.rev
    this.rebuild(book)
    this.spacing(book, places)
    return true
  }

  private spacing(book: CivBook, places: ShapePlaces | undefined): void {
    const total = this.shapes.length === 0 ? 0 : this.shapes[this.shapes.length - 1].to
    if (this.space.length < total) {
      this.space = new Float32Array(Math.max(total, this.space.length * 2, 64))
    }
    this.space.fill(0, 0, total)
    if (places === undefined) {
      return
    }
    const { x, y, period } = places
    const xs: number[] = []
    const ys: number[] = []
    for (const shape of this.shapes) {
      const n = Math.min(shape.to - shape.from, MAX_SPACED)
      if (n < 2) {
        continue
      }
      xs.length = 0
      ys.length = 0
      for (let k = 0; k < n; k++) {
        const i = book.indexOfRow(this.order[shape.from + k])
        xs.push(i < 0 ? Number.NaN : x[i])
        ys.push(i < 0 ? Number.NaN : y[i])
      }
      for (let a = 0; a < n; a++) {
        let d1 = Infinity
        let d2 = Infinity
        for (let b = 0; b < n; b++) {
          if (a === b) {
            continue
          }
          const dx = period > 0 ? wrapDelta(xs[b] - xs[a], period) : xs[b] - xs[a]
          const dy = period > 0 ? wrapDelta(ys[b] - ys[a], period) : ys[b] - ys[a]
          const d = dx * dx + dy * dy
          if (d < d1) {
            d2 = d1
            d1 = d
          } else if (d < d2) {
            d2 = d
          }
        }
        const pick = n === 2 ? d1 : d2
        this.space[shape.from + a] = Number.isFinite(pick) ? Math.sqrt(pick) : 0
      }
    }
  }

  private rebuild(book: CivBook): void {
    this.shapes.length = 0
    this.byCiv.clear()
    if (this.order.length < book.count) {
      this.order = new Int32Array(Math.max(book.count, this.order.length * 2, 64))
    }
    const rowsOf = new Map<number, number[]>()
    const rowOfSys = new Map<number, number>()
    for (let r = 0; r < book.count; r++) {
      if (book.isMark(r)) {
        continue
      }
      const civ = book.civ[r]
      let list = rowsOf.get(civ)
      if (list === undefined) {
        list = []
        rowsOf.set(civ, list)
      }
      list.push(r)
      rowOfSys.set(book.sys[r] * 65536 + civ, r)
    }
    const civs = [...new Set([...book.civs.keys(), ...rowsOf.keys()])].sort((a, b) => a - b)
    let n = 0
    for (const civ of civs) {
      const info = book.civs.get(civ)
      const rows = rowsOf.get(civ) ?? []
      const capitalSys = info === undefined ? -1 : book.capitalSysOf(info)
      let capital = -1
      for (const r of rows) {
        if (book.sys[r] === capitalSys) {
          capital = r
        }
      }
      if (capital < 0) {
        capital = rows.find((r) => (book.flags[r] & LIGHT_FLAG.capital) !== 0) ?? -1
      }
      const shape: CivShape = { civ, from: n, to: n + rows.length, capital, team: teamOf(book, civ) }
      for (const r of rows) {
        this.order[n++] = r
      }
      this.shapes.push(shape)
      this.byCiv.set(civ, shape)
    }
    this.buildRoutes(book, rowOfSys)
  }

  private buildRoutes(book: CivBook, rowOfSys: ReadonlyMap<number, number>): void {
    const pairs: number[] = []
    for (const shape of this.shapes) {
      for (let k = shape.from; k < shape.to && pairs.length < 2 * MAX_ROUTES; k++) {
        const r = this.order[k]
        for (let l = 0; l < LINKS; l++) {
          const sys = book.linkOf(r, l)
          if (sys <= book.sys[r]) {
            continue
          }
          const q = rowOfSys.get(sys * 65536 + shape.civ)
          if (q !== undefined) {
            pairs.push(r, q)
          }
        }
      }
    }
    if (this.routes.length < pairs.length) {
      this.routes = new Int32Array(Math.max(pairs.length, this.routes.length * 2, 64))
    }
    this.routes.set(pairs)
    this.routeCount = pairs.length / 2
  }
}

/* A civ's team: the oldest ancestor still known to the book, so a breakaway and its parent never flash a front at each other. */
function teamOf(book: CivBook, civ: number): number {
  let id = civ
  for (let hop = 0; hop < 8; hop++) {
    const parent = book.civs.get(id)?.parent ?? -1
    if (parent < 0) {
      return id
    }
    id = parent
  }
  return id
}
