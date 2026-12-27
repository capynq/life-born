import type { Answerer, Blow, Force, Target } from '../../force/force'
import { hurtBy, healed } from '../../force/hurt'
import { PIECES } from '../../gear/pieces.constants'
import { ARM } from '../../hands/hands.constants'
import { seenAt } from '../../hands/bench'
import type { Loose } from '../../hands/things/loose'
import type { Beast } from '../../beasts/herd/beast'
import { backOf } from '../../beasts/body/kind'
import { blown } from '../../beasts/tools/blown'
import type { Cell, Here } from '../../land/here'
import { stunned } from '../../rod/answers/stun'
import { STUNS } from '../../rod/rod.constants'
import { apart } from '../../village/lay/lie'
import { PLUCK } from '../hunters.constants'

const HELD: ReadonlySet<Force> = new Set(['push', 'heat'])
const FELT: ReadonlySet<Force> = new Set(['push', 'heat', 'water', 'shock'])

/* How they answer a push, a fire, a shock and water. None of it kills them: it costs them the pluck to go on. */
export class HunterAnswers implements Answerer {
  constructor(private readonly here: Here, private readonly all: () => readonly Beast[], private readonly loose: Loose, private readonly struck: (who: Beast, much: number, blow: Blow) => void) {}

  aim(force: Force, x: number, y: number, reach = 0): Target | null {
    let out: Target | null = null
    for (const who of HELD.has(force) ? this.all() : []) {
      const back = backOf(who.kind)
      const [dx, dy] = [who.col - x, seenAt(this.here, who) - back * 0.6 - y]
      const off = Math.hypot(dx, dy)
      if (Math.abs(dx) < who.kind.built.long + 4 && Math.abs(dy) < back && off < (out?.off ?? Infinity)) {
        out = this.target(who, off, reach)
      }
    }
    return out
  }

  around(force: Force, at: Cell, reach: number): Target[] {
    return FELT.has(force) ? this.all().filter((k) => apart(k, at) <= reach).map((k) => this.target(k, 0, 0)) : []
  }

  rest(dt: number): void {
    for (const who of this.all()) {
      if (who.hurt !== undefined) {
        who.hurt = healed(who.hurt, dt)
      }
    }
  }

  private target(who: Beast, off: number, reach: number): Target {
    return { at: who, off, stand: who, near: (from) => apart(who, from) < Math.max(ARM.reach, reach), harms: true, hit: (blow, dt) => this.strike(who, blow, dt), over: () => who.down }
  }

  private strike(who: Beast, blow: Blow, dt: number): void {
    const { force, strength } = blow
    if (force === 'water') {
      who.wet = 1
      this.loose.spray(who, 'water', 12)
      this.struck(who, PLUCK.water, blow)
      return
    }
    if (force === 'heat') {
      who.hurt = hurtBy(who.hurt, blow, dt)
      who.hurt.pain = Math.min(0.8, who.hurt.pain)
      this.struck(who, PLUCK.heat * Math.max(dt, 0.02) * 4, blow)
      return
    }
    if (who.down) {
      return
    }
    if (force === 'shock' && strength < STUNS) {
      this.loose.dust(who, 3)
      this.struck(who, PLUCK.spark, blow)
      return
    }
    who.led = force === 'shock' ? stunned(who) : blown(who, blow, PIECES.glove.strength)
    this.loose.dust(who, 7)
    this.struck(who, PLUCK[force === 'shock' ? 'shock' : 'push'], blow)
  }
}
