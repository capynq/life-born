import { hash } from '../base/math'
import { DEEDS } from '../deeds/deeds.constants'
import type { Deeds } from '../deeds/deeds'
import type { Answerer, Blow, By, Force, Target } from '../force/force'
import type { Answerers } from '../force/answerers'
import type { Bench } from '../hands/bench'
import type { GroundKey } from '../hands/finds'
import type { Cell } from '../land/here'
import { inHut } from '../village/homes'
import { apart, offBy } from '../village/lay/lie'
import { topOf } from '../village/folk/fires'
import type { Person } from '../village/folk/person'
import type { Hamlet, Hut } from '../village/village'
import { Away } from './away'
import { carryBurns, hutOf } from './carried'
import { hiss } from './hiss'
import { BURNS, DOUSE, LOSES, REBUILT, THATCH } from './fire.constants'

export interface Blaze {
  hut: Hut
  home: Hamlet
  /* Seconds it burns. */
  age: number
  /* What set it alight; it hands that on, and so it stays the doing of whoever began it and ends with the chain. */
  lit: Blow
  /* Seconds since it was put out, or since it had burnt down; null while it burns. */
  out: number | null
  beat: number
  /* How much of the water it takes to put it out it has had. */
  wet: number
  /* Those who carry water to it. */
  helpers: Person[]
}

interface Warmth {
  heat: number
  lit: Blow
}

/* The first of a chain. */
const spark = (at: Cell, by: By): Blow => ({ force: 'heat', at, dir: { x: 0, y: 0 }, reach: BURNS.reach, strength: BURNS.heat, by })

/* Houses that burn: each hands on the blow that lit it, weaker with every house, water puts it out, and what is left after its time stays burnt. */
export class Fire implements Answerer {
  readonly blazes: Blaze[] = []
  /* Those that are lost, and how long ago: seconds, or Infinity from before he came. */
  readonly lost = new Map<Hut, number>()
  private readonly warm = new Map<Hut, Warmth>()
  private readonly burnt = (ground: GroundKey, { col, row }: Cell, { lit: { by } }: Blaze): void => {
    this.deeds.add({ ground, col, row, what: 'burnt', by, year: this.year(), size: DEEDS.burnt })
  }
  /* Those that burn beyond the ground she is over. */
  readonly away = new Away(this.burnt)

  constructor(private readonly bench: Bench, private readonly deeds: Deeds, private readonly blows: Answerers, private readonly year: () => number) {}

  private get homes(): readonly Hamlet[] {
    return this.bench.here.ground?.hamlets ?? []
  }

  /* What was lost here in the last years is not built up yet. */
  arrive(): void {
    this.leave()
    this.settle()
  }

  private settle(): void {
    const { yard: { key } } = this.bench
    if (key === null) {
      return
    }
    for (const home of this.homes) {
      for (const k of this.deeds.at(key, home.hearth, home.reach + 20)) {
        const hut = k.what === 'burnt' && this.year() - k.year < REBUILT ? hutOf(home.huts, k) : undefined
        if (hut !== undefined) {
          this.lost.set(hut, Infinity)
        }
      }
    }
  }

  /* On the ground that lies `by` from the one before the same houses burn on. One that does not stand there burns on out of sight. */
  carry(by: Cell): void {
    const { yard: { key } } = this.bench
    const was = { blazes: [...this.blazes], lost: new Map(this.lost), warm: new Map(this.warm) }
    this.clear()
    this.settle()
    if (key !== null) {
      carryBurns(was, { blazes: this.blazes, lost: this.lost, warm: this.warm }, this.homes, key, by, this.away)
    }
  }

  leave(): void {
    this.away.leave()
    this.clear()
  }

  private clear(): void {
    this.blazes.length = 0
    this.lost.clear()
    this.warm.clear()
  }

  burns(hut: Hut): Blaze | undefined {
    return this.blazes.find((k) => k.hut === hut && k.out === null)
  }

  get burning(): Blaze[] {
    return this.blazes.filter((k) => k.out === null)
  }

  /* The house over a place. */
  over(at: Cell): { hut: Hut; home: Hamlet } | null {
    for (const home of this.homes) {
      const hut = home.huts.find((k) => inHut(k, at, 3))
      if (hut !== undefined) {
        return { hut, home }
      }
    }
    return null
  }

  /* Never more than a share of a village, and one house always stands. */
  private spares({ huts }: Hamlet): boolean {
    const gone = huts.filter((k) => this.lost.has(k) || this.burns(k) !== undefined).length
    return gone >= Math.min(huts.length - 1, Math.max(LOSES.least, Math.floor(huts.length * LOSES.share)))
  }

  light(hut: Hut, home: Hamlet, by: By, lit = spark(hut, by)): boolean {
    if (this.lost.has(hut) || this.burns(hut) !== undefined || this.spares(home)) {
      return false
    }
    this.warm.delete(hut)
    this.blazes.push({ hut, home, age: 0, lit, out: null, beat: 0, wet: 0, helpers: [] })
    return true
  }

  /* A house that burns wants water, wherever on it or its flames one points. */
  aim(force: Force, x: number, y: number): Target | null {
    if (force !== 'water') {
      return null
    }
    return this.toDouse(({ hut }) => Math.max(Math.abs(x - hut.col) - hut.hw, Math.abs(y - hut.row + topOf(hut) * 0.7) - topOf(hut) * 0.7), DOUSE.round)
  }

  ahead(force: Force, from: Cell): Target | null {
    return force === 'water' ? this.toDouse(({ hut }) => apart(hut, from) - hut.r, DOUSE.near) : null
  }

  private toDouse(offOf: (k: Blaze) => number, most: number): Target | null {
    const k = this.burning.reduce<Blaze | null>((best, q) => (offOf(q) < (best === null ? most : offOf(best)) ? q : best), null)
    return k === null ? null : { ...this.target(k.hut, (blow) => this.quench(k, blow.strength)), off: Math.max(0, offOf(k)), over: () => k.out !== null }
  }

  around(force: Force, at: Cell, reach: number): Target[] {
    if (force === 'water') {
      return this.burning.filter(({ hut }) => apart(hut, at) <= reach + hut.r).map((k) => this.target(k.hut, (blow) => this.quench(k, blow.strength)))
    }
    if (force === 'shock') {
      return this.homes.flatMap((home) => home.huts.filter((k) => apart(k, at) <= reach + k.r && !this.lost.has(k)).map((hut) => ({ ...this.target(hut, (blow) => this.sparks(hut, home, blow)), wide: hut.r, poor: true })))
    }
    if (force !== 'heat') {
      return []
    }
    return this.homes.flatMap((home) => home.huts.filter((k) => apart(k, at) <= reach + k.r).map((hut) => this.target(hut, (blow, dt) => this.heat(hut, home, blow, dt))))
  }

  private target(hut: Hut, hit: (blow: Blow, dt: number) => void): Target {
    const { pilot } = this.bench
    const d = apart(pilot, hut) || 1
    const far = hut.r + DOUSE.stand
    return { at: hut, off: 0, stand: offBy(hut, ((pilot.col - hut.col) / d) * far, ((pilot.row - hut.row) / d) * far), near: (from) => apart(from, hut) < hut.r + DOUSE.near, hit }
  }

  private heat(hut: Hut, home: Hamlet, blow: Blow, dt: number): void {
    if (this.lost.has(hut) || this.burns(hut) !== undefined) {
      return
    }
    /* By hand it may be far hotter or cooler than a fire: that one begins a chain of its own. */
    const lit = blow.hop === undefined ? spark(hut, blow.by) : blow
    const was = this.warm.get(hut)
    const heat = (was?.heat ?? 0) + blow.strength * dt
    const first = was === undefined || (lit.hop ?? 0) <= (was.lit.hop ?? 0) ? lit : was.lit
    this.warm.set(hut, { heat, lit: first })
    if (heat >= 1) {
      this.light(hut, home, first.by, first)
    }
  }

  /* A strong spark sets dry thatch alight at once, and only warms the rest. A storm by itself burns nobody's home. */
  private sparks(hut: Hut, home: Hamlet, blow: Blow): void {
    if (blow.by === 'world') {
      return
    }
    if (blow.strength >= THATCH.least && hash(hut.seed, 71) < THATCH.dry) {
      this.light(hut, home, blow.by)
    } else {
      this.heat(hut, home, blow, blow.strength > 0 ? THATCH.warms : 0)
    }
  }

  private quench(k: Blaze, much: number): void {
    k.wet += much
    if (k.wet < 0.99) {
      return
    }
    k.out = 0
    hiss(this.bench, k.hut)
    if (k.age > BURNS.saved) {
      this.lose(k)
    }
  }

  private lose(k: Blaze): void {
    const { yard: { key } } = this.bench
    this.lost.set(k.hut, 0)
    if (key !== null) {
      this.burnt(key, k.hut, k)
    }
  }

  rest(dt: number): void {
    this.away.rest(dt)
    for (const [hut, k] of this.warm) {
      k.heat -= BURNS.cools * dt
      if (k.heat <= 0) {
        this.warm.delete(hut)
      }
    }
    for (const [hut, s] of this.lost) {
      this.lost.set(hut, s + dt)
    }
    for (const k of this.blazes) {
      if (k.out !== null) {
        k.out += dt
        continue
      }
      k.age += dt
      k.beat += dt
      if (k.beat >= BURNS.beat) {
        k.beat = 0
        this.spread(k)
      }
      if (k.age >= BURNS.s) {
        k.out = 0
        this.lose(k)
      }
    }
  }

  /* It heats what is near once it burns well. */
  private spread({ hut, lit, age }: Blaze): void {
    if (age > BURNS.grows) {
      this.blows.send({ ...lit, at: hut, reach: BURNS.reach })
    }
  }
}
