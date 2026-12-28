import { DEEDS } from '../deeds/deeds.constants'
import type { Deed, Deeds, SeenDeed } from '../deeds/deeds'
import type { Bench } from '../hands/bench'
import type { Cell } from '../land/here'
import { apart } from '../village/lay/lie'
import type { Hamlet } from '../village/village'
import { WHEN } from './danger.constants'
import { AFTER, REGARD } from './fear/fear.constants'

const isHarm = ({ what, size }: Deed): boolean => what === 'burnt' || (what === 'hurt' && size === DEEDS.hurt)

/* How a village takes him, by the last that he did to it: once each time he comes near, and at once when he does it before their eyes. */
export class Regard {
  /* Seconds they are still glad, and still keep their doors shut. */
  glad = 0
  shut = 0
  home: Hamlet | null = null
  private told: Deed | null = null
  private unasked = 0

  constructor(private readonly bench: Bench, private readonly deeds: Deeds, private readonly year: () => number) {}

  clear(): void {
    this.glad = 0
    this.shut = 0
    this.home = null
    this.told = null
    this.unasked = 0
  }

  /* The same village on the ground she flies on to; `home`: null if it does not lie there. */
  carry(home: Hamlet | null): void {
    const { told } = this
    if (home === null) {
      this.clear()
    }
    this.home = home
    this.told = told
  }

  step(dt: number, onFoot: boolean): void {
    this.glad = Math.max(0, this.glad - dt)
    this.shut = Math.max(0, this.shut - dt)
    this.unasked += dt
    if (this.unasked >= REGARD.asks) {
      this.unasked = 0
      if (onFoot) {
        this.look()
      }
    }
  }

  private look(): void {
    const { here: { ground }, pilot } = this.bench
    const off = ({ hearth }: { hearth: Cell }): number => apart(hearth, pilot)
    const home = (ground?.hamlets ?? []).reduce<Hamlet | null>((best, k) => (off(k) < (best === null ? WHEN.near : off(best)) ? k : best), null)
    const last = home === null ? null : this.last(home)
    if (home === null || last === null || last.deed === this.told) {
      return
    }
    this.told = last.deed
    this.home = home
    this.glad = last.what === 'saved' ? AFTER.dances : 0
    if (last.what === 'saved' && this.bench.gear !== undefined) {
      this.bench.gear.suit.saved = home.seed
    }
    this.shut = last.what !== 'saved' && this.year() - last.year < REGARD.years ? REGARD.shut : 0
  }

  /* The last good or bad that he did there on purpose. */
  private last({ hearth, reach }: Hamlet): SeenDeed | null {
    const { yard: { key } } = this.bench
    return key === null ? null : (this.deeds.at(key, hearth, reach + 20).filter((k) => k.by === 'pilot' && (k.what === 'saved' || isHarm(k))).at(-1) ?? null)
  }
}
