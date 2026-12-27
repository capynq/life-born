import { hash, smooth } from '../base/math'
import type { Answerers } from '../force/answerers'
import type { Bench } from '../hands/bench'
import type { Hamlet } from '../village/village'
import { RAIN } from './fire.constants'
import type { Blaze } from './fire'

/* A shower that comes over a village some time after it began to burn, where there is water in the air. It wets all below it, as any water does. */
export class Rain {
  /* How strong it falls, 0 to 1. */
  share = 0
  home: Hamlet | null = null
  /* Seconds since it began to burn, and until the shower is over. */
  private waits: number | null = null
  private left = 0
  private beat = 0

  constructor(private readonly bench: Bench, private readonly blows: Answerers, private readonly year: () => number) {}

  clear(): void {
    this.share = 0
    this.home = null
    this.waits = null
    this.left = 0
    this.beat = 0
  }

  begin(home: Hamlet): void {
    this.home = home
    this.left = RAIN.s
    this.beat = 0
  }

  /* The same village on the ground she flies on to, or none if it does not lie there. */
  carry(home: Hamlet | null): void {
    if (home === null) {
      this.clear()
    } else {
      this.home = home
    }
  }

  /* Whether one comes to this village this time. */
  private comes({ seed }: Hamlet): boolean {
    return this.bench.here.ground?.dry === false && hash(seed, Math.floor(this.year()) % 9973) * RAIN.one < 1
  }

  step(dt: number, burning: readonly Blaze[]): void {
    if (this.left > 0) {
      this.falls(dt)
      return
    }
    if (burning.length === 0) {
      this.waits = null
      return
    }
    this.waits ??= this.comes(burning[0].home) ? RAIN.after : Infinity
    this.waits -= dt
    if (this.waits <= 0) {
      this.waits = null
      this.begin(burning[0].home)
    }
  }

  private falls(dt: number): void {
    this.left = Math.max(0, this.left - dt)
    this.share = smooth(0, RAIN.comes, RAIN.s - this.left) * smooth(0, RAIN.comes, this.left)
    this.beat += dt
    if (this.home !== null && this.beat >= RAIN.beat) {
      this.beat = 0
      const { hearth: { col, row }, reach } = this.home
      this.blows.send({ force: 'water', at: { col, row }, dir: { x: 0, y: 0 }, reach: reach + RAIN.round, strength: RAIN.strength * this.share, by: 'world' })
    }
  }
}
