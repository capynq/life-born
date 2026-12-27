import { hash } from '../../base/math'
import type { Answerer, Blow, By, Force, Target } from '../../force/force'
import type { Answerers } from '../../force/answerers'
import { seenAt, type Bench } from '../../hands/bench'
import type { Cell } from '../../land/here'
import type { Drift } from '../../land/line/heavy/drift'
import { apart, offBy } from '../../village/lay/lie'
import { beyond } from '../moved'
import { KINDLES, TREE, TRUNK } from '../storm/storm.constants'

/* Wood that burns by itself: a tree flares and goes out, a trunk burns to char and hands its heat on. */
export interface Brand {
  at: Cell
  /* Half its width and its height, in cells. */
  half: number
  high: number
  t: number
  lasts: number
  seed: number
  by: By
  log: Drift | null
}

export interface Scar {
  at: Cell & { high: number }
  s: number
}

/* Dry wood in the open: a strong spark sets it alight, and flames that are near do. */
export class Burns implements Answerer {
  brands: Brand[] = []
  /* Trees that have burned, black for a while. */
  scars: Scar[] = []
  private beat = 0

  constructor(private readonly bench: Bench, private readonly logs: () => readonly Drift[], private readonly blows: Answerers) {}

  aim(): Target | null {
    return null
  }

  around(force: Force, at: Cell, reach: number): Target[] {
    if (force !== 'shock' && force !== 'heat') {
      return []
    }
    const { here } = this.bench
    const logs = this.logs().filter((k) => k.is === 'log' && apart(k, at) <= reach + k.r).map((k) => this.target(k, k.r, 3, (blow) => this.kindles(k, blow)))
    const trees = force === 'heat' ? [] : (here.ground?.trees ?? []).filter((k) => apart(k, at) <= reach).map((k) => this.target(k, TREE.wide, k.high * 0.8, (blow) => this.flares(k, blow)))
    return [...logs, ...trees]
  }

  private target(at: Cell, wide: number, up: number, hit: (blow: Blow) => void): Target {
    return { at, off: 0, wide, poor: true, stand: offBy(at, 0, wide + 8), near: (from) => apart(from, at) < wide + 12, seen: () => ({ x: at.col, y: seenAt(this.bench.here, at) - up }), hit }
  }

  burns(at: Cell): boolean {
    return this.brands.some((k) => k.at === at)
  }

  private kindles(log: Drift, { force, strength, by }: Blow): void {
    if (log.char >= 1 || this.burns(log) || this.bench.here.wet(log.col, log.row) > 0 || (force === 'shock' && strength < KINDLES.least)) {
      return
    }
    this.brands.push({ at: log, half: log.r * 0.9, high: TRUNK.high, t: 0, lasts: TRUNK.s, seed: log.seed, by, log })
  }

  /* Each has its own: some are too green. */
  private flares(tree: Cell & { high: number }, { strength, by }: Blow): void {
    const seed = Math.round(tree.col * 31 + tree.row * 7)
    if (strength >= KINDLES.least && !this.burns(tree) && hash(seed, 641) < KINDLES.dry) {
      this.brands.push({ at: tree, half: TREE.half, high: tree.high * TREE.high, t: 0, lasts: TREE.s, seed, by, log: null })
      this.scars = [...this.scars.filter((k) => k.at !== tree), { at: tree, s: TREE.black }]
    }
  }

  /* She has flown on to the ground that lies `by` from the one before: a tree burns on and is black as the same tree of this one. A trunk that is not here burns out meanwhile. */
  carry(by: Cell): void {
    const { trees = [] } = this.bench.here.ground ?? {}
    const same = <T extends Cell>(at: T): T => {
      const to = beyond(at, by)
      return (trees.find((k) => apart(k, to) < 1) as T | undefined) ?? { ...at, ...to }
    }
    this.scars = this.scars.map((k) => ({ ...k, at: same(k.at) }))
    this.brands.filter((k) => k.log !== null).forEach((k) => (k.log!.char = 1))
    this.brands = this.brands.filter((k) => k.log === null).map((k) => ({ ...k, at: same(k.at) }))
  }

  clear(): void {
    this.brands = []
    this.scars = []
  }

  rest(dt: number): void {
    this.beat += dt
    this.scars = this.scars.filter((k) => (k.s -= dt) > 0)
    const beats = this.beat >= KINDLES.beat
    if (beats) {
      this.beat = 0
    }
    this.brands = this.brands.filter((k) => {
      k.t += dt
      if (k.log !== null) {
        k.log.char = Math.max(k.log.char, Math.min(1, k.t / k.lasts))
        if (this.bench.here.wet(k.log.col, k.log.row) > 0) {
          k.t = Math.max(k.t, k.lasts - 0.4)
        }
      }
      return k.t < k.lasts
    })
    if (beats) {
      for (const k of this.brands.filter((q) => q.log !== null && q.t > 2)) {
        this.blows.send({ force: 'heat', at: { col: k.at.col, row: k.at.row }, dir: { x: 0, y: 0 }, reach: KINDLES.reach, strength: KINDLES.heat, by: k.by })
      }
    }
  }
}
