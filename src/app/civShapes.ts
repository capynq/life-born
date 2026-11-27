import { LIGHT_FLAG } from '../systems/civ/config'
import type { CivBook } from './civBook'

/* Each civ's map shape in table terms (LB-124), rebuilt only when the book's rows or lights change (`rev`): its settled light rows in one run (so the territory renderer meets a civ's stamps together), the row of its capital (none when the capital is a system it has not settled, such as a seat world at home before its home star is a light: the map then finds the capital by its system), its team for contact fronts (a breakaway and its parent share one, so they meet on a border, not a front), and its trade routes as row pairs from the light rows' link columns. A civ with no settled light (before the leap, or one that stayed home) keeps an empty run and is drawn at its home. */

export interface CivShape {
  civ: number
  from: number
  to: number
  capital: number
  team: number
}

const LINKS = 4
const MAX_ROUTES = 1200

export class CivShapes {
  readonly shapes: CivShape[] = []
  readonly byCiv = new Map<number, CivShape>()
  /* Light rows in civ runs; `shapes[k]` spans order[from..to). */
  order = new Int32Array(0)
  /* Pairs of light rows joined by a trade link. */
  routes = new Int32Array(0)
  routeCount = 0
  private rev = -1

  sync(book: CivBook): boolean {
    if (book.rev === this.rev) {
      return false
    }
    this.rev = book.rev
    this.rebuild(book)
    return true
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
      if (capital < 0 && capitalSys < 0) {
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
