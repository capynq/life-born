import { LIGHT_FLAG } from '../systems/civ/config'
import type { CivBook } from './civBook'

const LINKS = 4
const PER_ROW = 4 + LINKS
const PER_CIV = 7

/* Which light belongs to whom and how the lights are joined, as the book last had it (LB-133). The book's `rev` rises with every read that moves a stock or a flow, many times a second at a fast clock; what is built from the joins alone (CivShapes, CivTrunk, CivRings) is built again only when `version` rises. */
export class CivTopology {
  version = 0
  private was = new Int32Array(0)
  private now = new Int32Array(0)
  private size = -1

  /* True when the joins changed since the last call. */
  sync(book: CivBook): boolean {
    const size = book.count * PER_ROW + book.civs.size * PER_CIV
    if (this.now.length < size) {
      this.now = new Int32Array(Math.max(size, this.now.length * 2, 64))
    }
    const { now } = this
    let o = 0
    for (let r = 0; r < book.count; r++) {
      now[o++] = book.sys[r]
      now[o++] = book.host[r]
      now[o++] = book.civ[r]
      now[o++] = (book.isMark(r) ? 1 : 0) | ((book.flags[r] & LIGHT_FLAG.capital) !== 0 ? 2 : 0)
      for (let k = 0; k < LINKS; k++) {
        now[o++] = book.linkOf(r, k)
      }
    }
    for (const info of book.civs.values()) {
      now[o++] = info.id
      now[o++] = info.parent
      now[o++] = info.galaxy
      now[o++] = info.homeHost
      now[o++] = info.seatHost
      now[o++] = info.lights === 0 ? 1 : 0
      now[o++] = book.capitalSysOf(info)
    }
    if (size === this.size && same(now, this.was, size)) {
      return false
    }
    this.now = this.was
    this.was = now
    this.size = size
    this.version++
    return true
  }
}

function same(a: Int32Array, b: Int32Array, n: number): boolean {
  for (let k = 0; k < n; k++) {
    if (a[k] !== b[k]) {
      return false
    }
  }
  return true
}
