import type { Answerer, Blow, By, Force, Target } from '../../force/force'
import { healed, hurtBy } from '../../force/hurt'
import { seenAt } from '../../hands/bench'
import type { Loose } from '../../hands/things/loose'
import { ARM } from '../../hands/hands.constants'
import type { Cell, Here } from '../../land/here'
import { PIECES } from '../../gear/pieces.constants'
import { apart } from '../../village/lay/lie'
import { backOf } from '../body/kind'
import type { Beast } from '../herd/beast'
import type { Herd } from '../herd/herd'
import { FRIGHT } from '../herd/herd.constants'
import { stunned } from '../../rod/answers/stun'
import { STUNS } from '../../rod/rod.constants'
import { blown } from './blown'
import type { Kept } from './kept'
import { FELT } from './tools.constants'

const answered = (force: Force): boolean => force === 'push' || force === 'heat' || force === 'water' || force === 'shock'

/* The beasts, as they answer a push, heat, a shock and water: they live, so only the core strikes them. */
export class BeastAnswers implements Answerer {
  constructor(private readonly here: Here, private readonly field: { readonly herds: readonly Herd[] }, private readonly kept: Kept, private readonly loose: Loose, private readonly died: (at: Cell, by: By) => void) {}

  private *all(): Generator<readonly [Herd, Beast]> {
    for (const herd of this.field.herds) {
      for (const who of herd.beasts) {
        yield [herd, who]
      }
    }
  }

  aim(force: Force, x: number, y: number, reach = 0): Target | null {
    let least = Infinity
    let out: readonly [Herd, Beast] | null = null
    for (const one of force === 'push' || force === 'heat' ? this.all() : []) {
      const [, who] = one
      const back = backOf(who.kind)
      const dx = who.col - x
      const dy = seenAt(this.here, who) - back * 0.6 - y
      const d = Math.hypot(dx, dy)
      if (Math.abs(dx) < who.kind.built.long + 4 && Math.abs(dy) < back && d < least) {
        least = d
        out = one
      }
    }
    return out === null ? null : this.target(...out, least, reach)
  }

  around(force: Force, at: Cell, reach: number): Target[] {
    return answered(force) ? [...this.all()].filter(([, who]) => apart(who, at) <= reach).map(([herd, who]) => this.target(herd, who, 0)) : []
  }

  rest(dt: number): void {
    for (const [, who] of this.all()) {
      if (who.hurt !== undefined) {
        who.hurt = healed(who.hurt, dt)
      }
    }
  }

  private target(herd: Herd, who: Beast, off: number, reach = 0): Target {
    return { at: who, off, stand: who, near: (from) => apart(who, from) < Math.max(ARM.reach, reach), harms: true, hit: (blow, dt) => this.strike(herd, who, blow, dt), over: () => who.dead }
  }

  private strike(herd: Herd, who: Beast, blow: Blow, dt: number): void {
    if (who.dead) {
      return
    }
    if (blow.force === 'water') {
      this.wets(herd, who)
      return
    }
    herd.scare(blow.at, FRIGHT.lasts)
    if (blow.force === 'shock' && blow.strength < STUNS) {
      this.loose.dust(who, 3)
      return
    }
    who.hurt = hurtBy(who.hurt, blow, dt)
    if ((blow.force === 'push' || blow.force === 'shock') && !who.down) {
      who.led = blow.force === 'shock' ? stunned(who) : blown(who, blow, PIECES.glove.strength)
      this.loose.dust(who, 7)
      if (blow.by === 'pilot') {
        this.kept.feeds(herd, who, -FELT.forgets)
      }
    } else if (who.hurt.pain >= 1) {
      herd.loses(who)
      this.kept.died(herd, who)
      this.died(who, blow.by)
    }
  }

  /* It cools its burns and its fear, and is shaken off again. */
  private wets(herd: Herd, who: Beast): void {
    herd.calms(FELT.cools)
    who.wet = FELT.shakes
    this.loose.spray(who, 'water', 14)
    if (who.hurt !== undefined) {
      who.hurt.pain = Math.max(0, who.hurt.pain - FELT.heals)
    }
  }
}
