import type { Led, Beast } from '../../beasts/herd/beast'
import { wayTo } from '../../beasts/herd/beast'
import { HABITS } from '../../beasts/herd/herd.constants'
import { isFood } from '../../beasts/tools/feeding'
import type { Bench } from '../../hands/bench'
import { seenAt } from '../../hands/bench'
import { GLAD } from '../../hands/things/inks.constants'
import type { Thing } from '../../hands/things/load'
import type { Loose } from '../../hands/things/loose'
import { apart, offBy } from '../../village/lay/lie'
import { FED } from '../hunters.constants'
import type { Field } from '../ways/field'
import type { Pack } from '../ways/pack'
import { sneaks, stares } from '../ways/sneak'

/* What he lays or throws down for them draws the nearest aside; it eats once he stands off. */
export class Bait {
  private due = 0

  /* `field`: what is about them now; `fed`: one has eaten. */
  constructor(private readonly bench: Bench, private readonly loose: Loose, private readonly field: () => Field, private readonly fed: () => void) {}

  step(dt: number, pack: Pack, may: (who: Beast) => boolean, reach: number): void {
    this.due -= dt
    if (this.due > 0) {
      return
    }
    this.due = FED.every
    const taken = new Set(pack.beasts.map((k) => k.led?.of))
    for (const food of this.bench.yard.things) {
      if (!isFood(food) || food.laid !== true || food.air !== null || taken.has(food)) {
        continue
      }
      const [who] = pack.beasts.filter((k) => k.led === null && !k.down && may(k) && apart(k, food) < reach).sort((a, b) => apart(a, food) - apart(b, food))
      if (who !== undefined) {
        who.led = this.goes(who, food, pack)
      }
    }
  }

  private goes(who: Beast, food: Thing, pack: Pack): Led {
    const { run } = HABITS[who.kind.plan]
    const { long, neck } = who.kind.built
    const side = who.col <= food.col ? -1 : 1
    const by = side * (long * 0.7 + neck + 3)
    let ate = 0
    let s = 0
    return {
      is: 'food',
      of: food,
      step: (dt) => {
        const field = this.field()
        const { him } = field
        s += dt
        if (food.air !== null || !this.bench.yard.things.includes(food)) {
          return false
        }
        if (ate > 0) {
          ate += dt
          who.heeds = null
          who.bears = wayTo(who, food)
          who.go(dt, 0, () => true)
          if (ate > FED.eats) {
            this.eaten(who, food)
          }
          return ate <= FED.eats
        }
        if (him !== null && who !== pack.friend && apart(him.at, food) < FED.shy && apart(who, food) < FED.shy + 24) {
          stares(dt, who, field, food, 0.5)
          return s < FED.slow * 4
        }
        if (sneaks(dt, who, field, offBy(food, by, 1), run * 0.5, 0.35) < 4) {
          who.begin('graze', FED.eats)
          who.crouch = 0
          ate = 0.001
        }
        return s < FED.slow * 4
      },
    }
  }

  private eaten(who: Beast, food: Thing): void {
    const { loose, bench: { here } } = this
    loose.spray(food, 'green', 7)
    loose.drop(food)
    this.fed()
    loose.cheer({ x: who.col, y: seenAt(here, who) - who.kind.built.leg - 5 }, who.row + 1, FED.lights * (who.tame ? 2 : 1), who.tame ? 30 : 18, GLAD)
  }
}
