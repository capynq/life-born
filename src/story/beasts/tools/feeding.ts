import type { Item, Thing } from '../../hands/things/load'
import type { Loose } from '../../hands/things/loose'
import { GLAD } from '../../hands/things/inks.constants'
import { seenAt, type Bench } from '../../hands/bench'
import { hash } from '../../base/math'
import type { Cell } from '../../land/here'
import { apart } from '../../village/lay/lie'
import type { Beasts } from '../beasts'
import { wayTo, type Beast, type Led } from '../herd/beast'
import type { Land } from '../herd/footing'
import type { Herd } from '../herd/herd'
import { HABITS, USED } from '../herd/herd.constants'
import type { Kept } from './kept'
import { FOOD, KEPT } from './tools.constants'
import { minds, walksTo } from './walks'

/* What they eat of all he can carry. */
export const isFood = ({ kind }: Pick<Item, 'kind'>): boolean => kind === 'gourd' || kind === 'sheaf'

/* So near he may be while it goes to its food. */
const shyOf = ({ fed, tame, kind: { quirk } }: Beast): number => (tame ? 0 : FOOD.shy * Math.max(0, 1 - fed * FOOD.less) * (quirk === 'bold' ? FOOD.bold : quirk === 'keen' ? FOOD.keen : 1))

/* What he sets down for them, and what they make of it: one comes, waits till he is far enough off, eats, and is a little less shy. */
export class Feeding {
  private due = 0

  constructor(private readonly bench: Bench, private readonly loose: Loose, private readonly beasts: Beasts, private readonly kept: Kept) {}

  step(dt: number): void {
    this.due -= dt
    if (this.due > 0) {
      return
    }
    this.due = FOOD.every
    const { bench: { yard: { things } }, beasts: { herds, pilot, speed, bears } } = this
    const eaten = new Set(herds.flatMap((k) => k.beasts.map((q) => q.led?.of)))
    for (const food of things) {
      if (isFood(food) && food.laid === true && food.air === null && !eaten.has(food)) {
        this.finds(food, FOOD.smells, (who, herd) => this.eats(who, herd, food))
      }
    }
    if (pilot !== null && bears !== null && isFood(bears) && speed < USED.still && !herds.some((k) => k.beasts.some((q) => q.led?.is === 'comes'))) {
      this.finds(pilot, FOOD.draws, (who) => this.comes(who, pilot))
    }
  }

  /* The one that goes: the nearest, but rather one that was fed before. */
  private finds(to: Cell, reach: number, led: (who: Beast, herd: Herd) => Led): void {
    let least = Infinity
    let best: readonly [Beast, Herd] | null = null
    for (const herd of this.beasts.herds) {
      if (herd.runs || herd.leader !== null || herd.beasts.length === 0) {
        continue
      }
      for (const who of herd.beasts) {
        const far = apart(who, to)
        const worth = far - who.fed * FOOD.known
        if (!who.young && (who.led === null || who.led.is === 'comes') && far < reach && worth < least) {
          least = worth
          best = [who, herd]
        }
      }
    }
    if (best !== null) {
      const [who, herd] = best
      who.led = led(who, herd)
    }
  }

  /* To the food and round to its side of it, as near to him as it dares. */
  private eats(who: Beast, herd: Herd, food: Thing): Led {
    const { long, neck, fore } = who.kind.built
    const side = who.col <= food.col ? -1 : 1
    const at = { col: food.col + side * (long * 0.72 + fore * 0.4 + neck * FOOD.beside + 2), row: food.row + 0.6 }
    const { walk } = HABITS[who.kind.plan]
    let ate = 0
    let least = Infinity
    let still = 0
    return {
      is: 'food',
      of: food,
      step: (dt: number, land: Land): boolean => {
        const { pilot } = this.beasts
        if ((herd.runs && !who.tame) || food.air !== null || !this.bench.yard.things.includes(food)) {
          return false
        }
        if (ate > 0) {
          who.heeds = null
          who.bears = wayTo(who, food)
          who.go(dt, 0, () => true)
          ate += dt
          if (ate > FOOD.eats) {
            this.fed(who, herd, food)
          }
          return ate <= FOOD.eats
        }
        if (pilot !== null && apart(pilot, food) < shyOf(who) && apart(who, food) < shyOf(who) + 16) {
          minds(dt, who, land, pilot)
          return true
        }
        who.heeds = pilot !== null && !who.tame ? pilot : null
        const far = walksTo(dt, who, land, at, walk * (apart(who, at) > 40 ? FOOD.hurry : 1.15))
        still = far < least - 0.2 ? 0 : still + dt
        least = Math.min(least, far)
        if (far < 2.4 || (still > 2 && far < 12)) {
          who.begin('graze', FOOD.eats)
          ate = 0.001
        }
        return still < FOOD.slow
      },
    }
  }

  /* It is eaten: one more time that he was good to it. */
  private fed(who: Beast, herd: Herd, food: Thing): void {
    const { loose, bench: { here } } = this
    loose.spray(food, 'green', 7)
    loose.drop(food)
    this.wins(who, herd)
    if (who.kind.quirk === 'digs' && who.tame) {
      this.digs(who, herd)
    }
    loose.cheer({ x: who.col, y: seenAt(here, who) - who.kind.built.leg - 5 }, who.row + 1, who.tame ? FOOD.lights * 2 : FOOD.lights, who.tame ? 30 : 18, GLAD)
  }

  wins(who: Beast, herd: Herd): void {
    this.kept.feeds(herd, who, 1)
    who.shuns = who.tame ? 0 : who.shuns
  }

  /* With its feet out of the ground: old iron, once for each. */
  private digs(who: Beast, herd: Herd): void {
    const { kept, loose } = this
    const dug = kept.idOf(KEPT.dug, herd, who.id)
    if (!kept.is(dug)) {
      kept.notes(dug)
      loose.dust(who, 9)
      const way = who.yaw + 0.7
      loose.toss({ kind: 'iron', shape: Math.floor(hash(who.kind.seed + who.id, 251) * 3), id: kept.idOf(KEPT.iron, herd, who.id) }, who, { z: 2, vc: Math.cos(way) * 16, vr: Math.sin(way) * 12, vz: 44 })
    }
  }

  /* He stands there with food in his arms: it comes as near as it dares, and waits. */
  private comes(who: Beast, to: Cell): Led {
    const { walk } = HABITS[who.kind.plan]
    let s = 0
    return {
      is: 'comes',
      step: (dt: number, land: Land): boolean => {
        const { pilot, speed, bears } = this.beasts
        s += dt
        if (pilot === null || bears === null || !isFood(bears) || speed > USED.still * 5 || s > FOOD.slow * 4 || apart(to, pilot) > FOOD.offers) {
          return false
        }
        if (apart(who, pilot) > (who.tame ? FOOD.knows : Math.max(FOOD.knows, FOOD.offers - who.fed * 5)) + (who.does === 'watch' ? 3 : 0)) {
          who.heeds = pilot
          return walksTo(dt, who, land, pilot, walk) < Infinity
        }
        minds(dt, who, land, pilot)
        return true
      },
    }
  }
}
