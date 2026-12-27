import type { Answerer, Blow, By, Force, Target } from '../../force/force'
import { healed, hurtBy, isMeant } from '../../force/hurt'
import { seenAt } from '../../hands/bench'
import { ARM } from '../../hands/hands.constants'
import type { Cell, Here } from '../../land/here'
import { apart } from '../lay/lie'
import type { Folk } from '../folk/folk'
import type { Person } from '../folk/person'
import { STUNS } from '../../rod/rod.constants'
import { WHO } from './meet.constants'

const answered = (force: Force): boolean => force === 'push' || force === 'heat' || force === 'shock'

/* The people, as they answer a push, heat and a shock: they live, so only the core strikes them. */
export class FolkAnswers implements Answerer {
  constructor(private readonly here: Here, private readonly folk: Pick<Folk, 'places'>, private readonly wronged: (who: Person, by: By, careless: boolean) => void) {}

  aim(force: Force, x: number, y: number, reach = 0): Target | null {
    if (!answered(force)) {
      return null
    }
    let best = Infinity
    let out: Person | null = null
    for (const { folk } of this.folk.places) {
      for (const who of folk) {
        const dx = who.col - x
        const dy = seenAt(this.here, who) - WHO.up - y
        const d = Math.hypot(dx, dy)
        if (!who.hidden && Math.abs(dx) < WHO.half && Math.abs(dy) < WHO.high && d < best) {
          best = d
          out = who
        }
      }
    }
    return out === null ? null : this.target(out, best, reach)
  }

  around(force: Force, at: Cell, reach: number): Target[] {
    return answered(force) ? this.folk.places.flatMap((p) => p.folk.filter((who) => !who.hidden && apart(who, at) <= reach).map((who) => this.target(who, 0))) : []
  }

  rest(dt: number): void {
    for (const { folk } of this.folk.places) {
      for (const who of folk) {
        if (who.hurt !== undefined) {
          who.hurt = healed(who.hurt, dt)
        }
      }
    }
  }

  private target(who: Person, off: number, reach = 0): Target {
    return { at: who, off, stand: who, near: (from) => apart(who, from) < Math.max(ARM.reach, reach), harms: true, hit: (blow, dt) => this.strike(who, blow, dt), over: () => who.hidden }
  }

  /* Noted once for what is done to him, once more where the stranger adds to what the world did, and once more where his hand follows what was only careless. */
  private strike(who: Person, blow: Blow, dt: number): void {
    if (blow.force === 'shock' && blow.strength < STUNS) {
      return
    }
    const was = who.hurt
    if (was === undefined || (was.by === 'world' && blow.by !== 'world') || (isMeant(blow) && was.meant !== true)) {
      this.wronged(who, blow.by, blow.by !== 'world' && !isMeant(blow))
    }
    who.hurt = hurtBy(was, blow, dt)
  }
}
