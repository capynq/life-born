import { hash } from '../base/math'
import { DEEDS } from '../deeds/deeds.constants'
import type { Deeds } from '../deeds/deeds'
import { GLOVE } from '../glove/glove.constants'
import type { Bench } from '../hands/bench'
import { apart } from '../village/lay/lie'
import type { Hamlet } from '../village/village'
import { WHEN } from './danger.constants'

/* When a rock comes down on the village of a ground: none on a first visit, and none on most others. */
export class Dues {
  /* One comes a few seconds after he steps out, for tests and tools. */
  soon = false
  /* Seconds until it comes; null: none does this time. */
  private due: number | null = null
  private noted = false
  /* The same of each village he was at since she came out of space: to fly off and back spares it nothing. */
  private readonly known = new Map<number, number | null>()

  constructor(private readonly bench: Bench, private readonly deeds: Deeds, private readonly year: () => number) {}

  private get home(): Hamlet | undefined {
    return this.bench.yard.key === null ? undefined : this.bench.here.ground?.hamlets[0]
  }

  leave(): void {
    this.due = null
    this.noted = false
    this.known.clear()
  }

  /* On a ground she comes to, from space or from the one beside. */
  arrive(): void {
    const { home, bench: { yard: { key } } } = this
    this.due = null
    this.noted = false
    if (home === undefined || key === null) {
      return
    }
    this.noted = this.deeds.at(key, home.hearth, WHEN.near).some((k) => k.what === 'met')
    const known = this.known.get(home.id)
    this.due = known === undefined ? this.drawn(home) : known
  }

  private drawn({ seed }: Hamlet): number | null {
    if (this.soon) {
      return 3
    }
    const lot = Math.floor(this.year()) % 9973
    return this.noted && hash(seed, lot) * WHEN.one < 1 ? WHEN.from + WHEN.more * hash(seed, lot + 1) : null
  }

  /* She goes on to the ground beside. */
  parts(): void {
    const { home } = this
    if (home !== undefined) {
      this.known.set(home.id, this.due)
    }
  }

  /* He is outside, and nothing falls: the village one comes down on now. */
  step(dt: number): Hamlet | null {
    const { home, bench: { yard: { key }, pilot, gear } } = this
    if (home === undefined || key === null || apart(pilot, home.hearth) > WHEN.near) {
      return null
    }
    if (!this.noted) {
      this.noted = true
      this.deeds.add({ ground: key, ...home.hearth, what: 'met', by: 'pilot', year: this.year(), size: DEEDS.met })
    }
    if (this.due === null || gear?.wears(GLOVE) !== true) {
      return null
    }
    this.due -= dt
    if (this.due > 0) {
      return null
    }
    this.due = null
    return home
  }
}
