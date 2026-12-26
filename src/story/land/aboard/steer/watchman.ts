import type { Cell } from '../../here'
import { AGE, HERE, type Night, type Omen, type What } from './night'

/* What woke him: something that came, or the place has come to another age. */
export interface Woke extends Pick<Omen, 'slot' | 'to' | 'at'> {
  what: What | 'age'
  /* The age it has come to. */
  age: number
}

const AHEAD = AGE.stars

/* What befalls those who live here, or lived here till now. */
const BEFALLS: ReadonlySet<Woke['what']> = new Set(['ruin', 'moved', 'fall'])

/* What wakes him, and where on this ground one sees it: at its own place, or by the fire of those it is about. */
export function wokenBy({ what, slot = HERE, to, at }: Pick<Woke, 'what' | 'to' | 'at'> & { slot?: number }, { age, home, lost }: Night): Woke {
  const by: Cell | undefined = slot !== HERE ? undefined : what === 'age' ? home : BEFALLS.has(what) ? lost : undefined
  return { what, slot, to, at: at ?? by, age: age.at }
}

/* Wakes him when something comes, and once for each thing. */
export class Watchman {
  /* The age he wants to wake at, if he has asked for one. */
  goal: number | null = null
  private readonly known = new Set<string>()
  private at: number = AGE.bare

  /* What is so when he lies down is no news. */
  begin({ age, omens }: Night): void {
    this.goal = null
    this.at = age.at
    omens.forEach(({ key }) => this.known.add(key))
  }

  /* The next age, then the one after it, and at the last none. Where nobody lives the first people end every sleep. */
  ask({ age: { at } }: Night): void {
    const last = at < AGE.village ? AGE.village : AHEAD
    const next = Math.max(at, this.goal ?? at) + 1
    this.goal = next > last ? null : next
  }

  heed(night: Night): Woke | null {
    const { age: { at }, omens } = night
    const fresh = omens.filter(({ key }) => !this.known.has(key))
    fresh.forEach(({ key }) => this.known.add(key))
    const omen = fresh.find((k) => k.grave) ?? (this.goal === null ? fresh[0] : undefined)
    const was = this.at
    this.at = at
    if (omen !== undefined) {
      return wokenBy(omen, night)
    }
    if (was >= AGE.camps && at < AGE.camps) {
      return wokenBy({ what: 'ruin' }, night)
    }
    /* The first village of a people comes up before his eyes; the end of the run wakes him to it. */
    const rises = was < AGE.village && (at === AGE.camps || at === AGE.village) && at !== this.goal
    return at <= was || rises || at < (this.goal ?? 0) ? null : wokenBy({ what: 'age' }, night)
  }
}
