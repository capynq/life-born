import { hash } from '../../../base/math'
import { apart, offBy } from '../../../village/lay/lie'
import { inHomes } from '../../../village/homes'
import type { Ground } from '../../ground/ground'
import { FORE, MIDDLE } from '../../ground/ground.constants'
import type { Cell, Here } from '../../here'
import { Drift } from './drift'

const LAID = { log: 4, lump: 3, tries: 90, from: 46, to: 330, free: 34, apart: 60, level: 3 } as const

/* The heavy things that lie about on a ground, the same ones whenever he comes. */
export class Drifts {
  all: Drift[] = []
  private of: Ground | null = null

  constructor(private readonly here: Here, private readonly taken: (at: Cell) => boolean) {}

  look(): void {
    const g = this.here.ground
    if (g === this.of) {
      return
    }
    this.of = g
    this.all = g === null ? [] : [...this.lay(g, 'log'), ...this.lay(g, 'lump')]
  }

  /* Trunks lie where trees stand, boulders where stones are. */
  private lay(g: Ground, is: Drift['is']): Drift[] {
    const by = is === 'log' ? g.trees.filter((k) => k.high > 9) : g.stones.filter((k) => k.r > 3)
    const out: Drift[] = []
    const salt = Math.round(g.w * 7 + g.trees.length * 13 + g.stones.length * 5) + (is === 'log' ? 0 : 400)
    for (let n = 0; n < LAID.tries && by.length > 0 && out.length < LAID[is]; n++) {
      const near = by[Math.floor(hash(salt + n, 1) * by.length)]
      const at = offBy(near, (hash(salt + n, 2) - 0.5) * 60, 16 + hash(salt + n, 4) * 16)
      const d = apart(at, MIDDLE)
      if (d < LAID.from || d > LAID.to || !this.open(at) || out.some((k) => apart(k, at) < LAID.apart)) {
        continue
      }
      out.push(new Drift(Math.round(at.col), Math.round(at.row), is, is === 'log' ? 13 : 7 + Math.round(hash(salt + n, 5) * 2), salt + n))
    }
    return out
  }

  private open(at: Cell): boolean {
    const { here } = this
    const g = here.ground
    if (g === null || at.col < LAID.free || at.row < LAID.free || at.col > g.w - LAID.free || at.row > g.h - LAID.free || inHomes(g.hamlets, at) || this.taken(at)) {
      return false
    }
    const h = here.height(at.col, at.row)
    return [0, 1, 2, 3, 4, 5].every((k) => {
      const c = at.col + Math.cos(k) * 12
      const r = at.row + Math.sin(k) * 12 * FORE
      return here.wet(c, r) === 0 && !here.lost(c, r) && Math.abs(here.crown(c, r) - h) <= LAID.level
    })
  }
}
