import type { Bench } from '../../hands/bench'
import { PACE } from '../../village/folk/folk.constants'
import type { Person } from '../../village/folk/person'
import { REGARD } from './fear.constants'

/* A village that has had enough of him: all go home and shut their doors, and come out again one after the other. */
export class Indoors {
  private readonly within = new Map<Person, number>()

  constructor(private readonly bench: Bench) {}

  clear(): void {
    this.within.clear()
  }

  /* True while he is on his way in, or in. */
  leads(dt: number, who: Person, shut: boolean): boolean {
    const late = this.within.get(who)
    if (!shut) {
      return late !== undefined && this.waits(dt, who, late)
    }
    if (who.called) {
      return false
    }
    if (late === undefined) {
      const { here, ship } = this.bench
      who.waves = false
      who.load = null
      who.does = 'stand'
      if (!who.hidden && !who.go(dt, who.home.hut.out, PACE.haste, here, ship)) {
        return true
      }
      who.put(who.home.hut.door)
      who.hidden = true
      this.within.set(who, ((who.id * 61) % 100) / 100 * REGARD.more)
    }
    return true
  }

  private waits(dt: number, who: Person, late: number): boolean {
    if (late > 0) {
      this.within.set(who, late - dt)
      return true
    }
    this.out(who)
    return false
  }

  /* Out again before the door, whatever the reason. */
  private out(who: Person): void {
    this.within.delete(who)
    who.hidden = false
    who.put(who.home.hut.out)
  }

  /* Something worse is outside: nobody stays in. */
  leaves(who: Person): void {
    if (this.within.has(who)) {
      this.out(who)
    }
  }
}
