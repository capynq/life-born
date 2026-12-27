import type { Loose } from '../../hands/things/loose'
import { clamp } from '../../base/math'
import { WET } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import type { Haul } from '../../land/line/haul'
import { HAUL } from '../../land/line/line.constants'
import type { Beasts } from '../beasts'
import { backOf } from '../body/kind'
import type { Beast, Led } from '../herd/beast'
import { steps, wayRound } from '../herd/footing'
import { wayOff } from '../herd/fright'
import type { Herd } from '../herd/herd'
import { FOOTING, FRIGHT, HABITS } from '../herd/herd.constants'
import { weightOf } from './blown'
import type { Feeding } from './feeding'
import { ROPE } from './tools.constants'
import { minds } from './walks'

/* Its breath is spent: it stands where it is, and after a while it is its own again. */
const rests = (who: Beast, him: () => Cell | null): Led => {
  let s: number = ROPE.stands
  return {
    is: 'rest',
    step(dt, land) {
      s -= dt
      minds(dt, who, land, him())
      return s > 0
    },
  }
}

/* What the ropes on the beasts have in common. */
export class Ropes {
  private readonly on = new Map<Beast, Led>()
  /* Tired out once, and not yet at its breath again. */
  private readonly spent = new Set<Beast>()
  private dust = 0

  constructor(private readonly beasts: Beasts, private readonly feeding: Feeding, private readonly loose: Loose) {}

  *all(): Generator<{ haul: Haul; worth: number }> {
    for (const herd of this.beasts.herds) {
      for (const who of herd.beasts) {
        if (who.led?.is !== 'saddle') {
          yield { haul: this.haul(herd, who), worth: ROPE.worth }
        }
      }
    }
  }

  private holds(who: Beast): boolean {
    return who.led !== null && who.led === this.on.get(who)
  }

  private begins(herd: Herd, who: Beast): void {
    const led: Led = { is: 'rope', step: () => this.holds(who) }
    this.on.set(who, led)
    if (who.wind >= ROPE.rested) {
      this.spent.delete(who)
    }
    who.led = led
    who.down = false
    who.heeds = null
    who.sets(null)
    who.begin(who.tame ? 'walk' : 'flee', 0)
    if (!who.tame) {
      herd.scare(this.beasts.pilot ?? who, FRIGHT.lasts)
    }
  }

  /* So fast it runs from him now: null once its breath is gone, or if it knows him and comes along. */
  private strives(who: Beast, dt: number, from: Cell, leans: boolean): { vx: number; vy: number } | null {
    if (who.tame || who.wind <= ROPE.spent) {
      return null
    }
    const { land } = this.beasts
    who.wind = Math.max(0, who.wind - (dt * (leans ? ROPE.leans : 1)) / (ROPE.breath + weightOf(who) * ROPE.heavy))
    who.thinks -= dt
    if (who.thinks <= 0) {
      who.thinks = FOOTING.thinks
      who.bears = wayRound(land, who, wayOff(from, who), FOOTING.ahead * 2)
    }
    if (who.bears === null) {
      return { vx: 0, vy: 0 }
    }
    const pace = HABITS[who.kind.plan].run * ROPE.runs * (0.55 + 0.45 * who.wind)
    this.dust += dt
    if (this.dust > ROPE.dust) {
      this.dust = 0
      this.loose.dust(this.beasts.pilot ?? who, 1)
      this.loose.dust(who, 1)
    }
    return { vx: Math.cos(who.bears) * pace, vy: Math.sin(who.bears) * pace }
  }

  /* It turns the way it goes, or toward him who draws it. */
  private goes(who: Beast, to: Cell, vx: number, vy: number, dt: number): void {
    who.col = to.col
    who.row = to.row
    const fast = Math.hypot(vx, vy)
    who.speed = fast
    if (fast > 4) {
      const by = Math.atan2(vy, vx) - who.yaw
      who.yaw += clamp(Math.atan2(Math.sin(by), Math.cos(by)), -dt * 6, dt * 6)
    }
  }

  private haul(herd: Herd, who: Beast): Haul {
    const { beasts, on, spent } = this
    const him = (): Cell | null => beasts.pilot
    let over = false
    return {
      what: who,
      mass: weightOf(who),
      r: ROPE.r,
      up: backOf(who.kind) * ROPE.up * (who.young ? 0.6 : 1),
      holds: () => (beasts.land.here.wet(who.col, who.row) > WET.land ? HAUL.floats * 3 : HAUL.holds * 0.7),
      may: (col, row) => steps(beasts.land, who, { col, row }),
      goes: (col, row, vx, vy, dt) => this.goes(who, { col, row }, vx, vy, dt),
      strives: (dt, from, leans) => this.strives(who, dt, from, leans),
      lasts: () => !over && !who.dead && (on.has(who) ? this.holds(who) : who.led?.is !== 'saddle'),
      begins: () => this.begins(herd, who),
      /* It is tired out and stands by him: he took the rope off, and it has seen that he does it no harm. */
      comes: () => {
        if (!who.tame && who.wind > ROPE.spent) {
          return false
        }
        on.delete(who)
        who.speed = 0
        if (!who.tame && !spent.has(who)) {
          spent.add(who)
          this.feeding.wins(who, herd)
        }
        who.led = rests(who, him)
        return true
      },
      ends: () => {
        over = true
        if (this.holds(who)) {
          who.led = null
        }
        on.delete(who)
      },
    }
  }

  clear(): void {
    this.on.clear()
    this.spent.clear()
  }
}
