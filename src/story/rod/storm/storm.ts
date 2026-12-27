import { clamp, hash } from '../../base/math'
import type { Answerers } from '../../force/answerers'
import type { Target } from '../../force/force'
import { seenAt, type Bench } from '../../hands/bench'
import type { Cell } from '../../land/here'
import { offBy } from '../../village/lay/lie'
import { beyond, moved } from '../moved'
import type { Arcs } from '../arcs/arcs'
import type { Rod } from '../rod'
import { ROD } from '../rod.constants'
import { CLOUD, STRIKES } from './storm.constants'

/* What the next lightning goes into, known a moment before. */
export interface Coming {
  to: Target | null
  /* Where that is now. */
  at: Cell
  him: boolean
  /* Seconds until it comes. */
  s: number
}

/* A cloud that hangs about one place of a ground: its lightning seeks iron, tall trees and a rod that is held up, and gives itself away first. */
export class Storm {
  t = 0
  coming: Coming | null = null
  /* How often it has struck. */
  n = 0
  /* 1 as it strikes: the cloud is lit from within. */
  flash = 0
  private due = 2.5

  /* `whole`: how much of its cloud has drawn together. */
  constructor(readonly home: Cell, readonly seed: number, public whole = 1) {}

  /* The middle of what is under it. */
  get at(): Cell {
    const a = this.t * CLOUD.pace + (this.seed % 60) / 10
    return offBy(this.home, Math.cos(a) * CLOUD.wander, Math.sin(a * 1.7) * CLOUD.wander * 0.5)
  }

  /* 1 in its midst, 0 beyond its rim. */
  over({ col, row }: Cell): number {
    const { at } = this
    return clamp((1 - Math.hypot((col - at.col) / CLOUD.rx, (row - at.row) / CLOUD.ry)) * 2.2) * this.whole
  }

  /* She has flown on to the ground that lies `by` from this one. What it was to strike there is no more, but for what has `come` along: it strikes the place. */
  carry(by: Cell, come: (at: Cell) => boolean): void {
    moved(this.home, by)
    const { coming } = this
    if (coming !== null) {
      const has = coming.to !== null && come(coming.to.at)
      this.coming = { ...coming, to: has ? coming.to : null, at: has ? coming.to!.at : beyond(coming.at, by) }
    }
  }

  /* `rod`: his, where he is out on foot. */
  step(dt: number, bench: Bench, { arcs, answerers, rod }: { arcs: Arcs; answerers: Answerers; rod: Rod | null }): void {
    this.t += dt
    this.flash = Math.max(0, this.flash - dt)
    this.whole = Math.min(1, this.whole + dt / CLOUD.gathers)
    const { coming } = this
    if (coming === null) {
      this.due -= this.whole < 1 ? 0 : dt
      if (this.whole === 1 && this.due <= STRIKES.tells) {
        this.coming = this.chosen(bench, answerers, rod)
      }
      return
    }
    coming.s -= dt
    if (coming.him) {
      coming.at = { col: bench.pilot.col, row: bench.pilot.row }
    }
    if (coming.s <= 0) {
      this.coming = null
      this.due = STRIKES.least + STRIKES.more * hash(this.seed + this.n, 931)
      this.strike(coming, bench, arcs, rod)
      this.n++
    }
  }

  private chosen({ pilot }: Bench, answerers: Answerers, rod: Rod | null): Coming {
    const { at, n, seed } = this
    const lot = hash(seed + n, 932)
    const s = STRIKES.tells
    if (n > 0 && rod?.worn === true && pilot.down <= 0 && this.over(pilot) > 0.25 && lot < STRIKES.him) {
      return { to: null, at: { col: pilot.col, row: pilot.row }, him: true, s }
    }
    const all = answerers.around('shock', at, CLOUD.ry).filter((k) => k.harms !== true)
    const iron = all.filter((k) => k.metal === true)
    /* The first goes into the rod: whoever sees it from afar sees the lamps wake. */
    const first = n % 3 === 0 ? iron.find((k) => 'kind' in k.at && k.at.kind === ROD) : undefined
    const from = lot < 0.66 && iron.length > 0 ? iron : lot < 0.85 ? all : []
    const to = first ?? from[Math.floor(hash(seed + n, 933) * from.length)] ?? null
    const wide = 0.75 * Math.sqrt(hash(seed + n, 934))
    const a = hash(seed + n, 935) * 6.283
    return { to, at: to?.at ?? offBy(at, Math.cos(a) * CLOUD.rx * wide, Math.sin(a) * CLOUD.ry * wide), him: false, s }
  }

  private strike({ to, at, him }: Coming, bench: Bench, arcs: Arcs, rod: Rod | null): void {
    this.flash = 1
    const { x, y } = to?.seen?.() ?? { x: at.col, y: seenAt(bench.here, at) }
    const from = { x: x + (hash(this.seed + this.n, 936) - 0.5) * 60, y: y - CLOUD.up }
    if (him && rod !== null) {
      rod.drinks()
      arcs.cast(from, { ...at, up: 24 }, STRIKES.much, 'world', bench.pilot)
    } else {
      arcs.cast(from, to ?? at, STRIKES.much, 'world')
    }
  }
}
