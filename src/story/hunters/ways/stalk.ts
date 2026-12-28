import { clamp, hash, mix, smooth, turnTo } from '../../base/math'
import { wayTo, type Beast } from '../../beasts/herd/beast'
import { HABITS } from '../../beasts/herd/herd.constants'
import { apart, offBy } from '../../village/lay/lie'
import { BARS, PLUCK, STALK } from '../hunters.constants'
import type { Field, Him, Hunt } from './field'
import { Leap } from './leap'
import type { Pack } from './pack'
import { slips, sneaks, stares } from './sneak'

const near = (a: number, b: number): boolean => Math.abs(a - b) < STALK.settles

/* They are after him: on a ring that draws in, still where he looks, and one comes on where he does not. After three leaps that missed, or one that did not, they have had enough. */
export class Stalk implements Hunt {
  readonly of = 'him'
  leap: Leap | null = null
  /* The one that creeps up on him, and for how long. */
  creeps: Beast | null = null
  /* One has just leapt past him. */
  missed = false
  private crept = 0
  private misses = 0
  private s = 0
  private lost = 0
  private readonly stared = new Map<Beast, number>()

  /* `takes`: one has him; `rest`: seconds till the first of them comes on. */
  constructor(private readonly seed: number, private readonly takes: () => void, private rest: number = STALK.least) {}

  busy(who: unknown): boolean {
    return this.leap !== null && this.leap.who === who
  }

  step(dt: number, field: Field, pack: Pack): boolean {
    const { him } = field
    const all = pack.beasts.filter((k) => k.led === null && k !== pack.friend)
    if (this.creeps !== null && !all.includes(this.creeps)) {
      this.creeps = null
      this.rest = STALK.wary
    }
    this.lost = him === null ? this.lost + dt : 0
    if (him === null) {
      this.creeps = null
      all.filter((k) => !this.busy(k)).forEach((k) => stares(dt, k, field, field.bars[0]?.at ?? null, 0.4))
      return this.lost < STALK.lost && this.leaps(dt, field, pack)
    }
    const close = pack.beasts.some((k) => apart(k, him.at) < STALK.far * 1.4)
    this.s += close ? dt : 0
    this.rest -= close ? dt : 0
    if (!this.leaps(dt, field, pack) || this.s > STALK.most) {
      return false
    }
    for (const [n, who] of all.entries()) {
      if (this.busy(who)) {
        continue
      }
      if (who === this.creeps) {
        this.comes(dt, who, field, him, pack)
      } else {
        this.rings(dt, who, n, field, him, pack)
      }
    }
    if (this.leap === null && this.creeps === null && this.rest <= 0 && this.may(field, him)) {
      this.creeps = all.find((k) => apart(k, him.at) < STALK.from && this.offOf(k, him) > STALK.behind) ?? null
      this.crept = 0
    }
    return true
  }

  /* Never while anything holds them off or he has no chance to see it. */
  private may({ calm }: Field, { at, torch, rides, friend, out }: Him): boolean {
    return calm && !torch && !rides && !friend && out > STALK.out && at.down <= 0 && !at.sits
  }

  /* How far he looks past it: 0 straight at it. */
  private offOf(who: Beast, { at }: Him): number {
    return Math.abs(turnTo(at.look, wayTo(at, who)))
  }

  private leaps(dt: number, field: Field, pack: Pack): boolean {
    const { leap } = this
    this.missed = false
    if (leap === null) {
      return true
    }
    const flew = leap.phase === 'flies'
    const came = leap.step(dt, field)
    if (came === 'on') {
      this.missed = flew && leap.phase === 'open' && !leap.caught
      return true
    }
    this.leap = null
    this.rest = STALK.rest
    if (came === 'missed') {
      this.misses++
      pack.pluck -= PLUCK.miss
    }
    return came !== 'caught' && this.misses < STALK.misses
  }

  /* Low, on toward his back; it falls behind again where he turns to it. */
  private comes(dt: number, who: Beast, field: Field, him: Him, pack: Pack): void {
    const far = apart(who, him.at)
    this.crept += dt
    if (!this.may(field, him) || this.offOf(who, him) < STALK.turned || this.crept > STALK.late) {
      this.creeps = null
      this.rest = STALK.wary
      pack.pluck -= PLUCK.faced
      return
    }
    if (far < STALK.leaps && !him.at.aloft) {
      this.creeps = null
      this.leap = new Leap(who, him, this.takes)
      return
    }
    sneaks(dt, who, field, him.at, Math.min(HABITS[who.kind.plan].run * 0.85, STALK.creeps + him.speed), him.speed > STALK.slow ? 0.4 : 0.9)
  }

  /* Round about him, toward where he does not look. */
  private rings(dt: number, who: Beast, n: number, field: Field, him: Him, pack: Pack): void {
    const { walk, run } = HABITS[who.kind.plan]
    const far = apart(who, him.at)
    const off = this.offOf(who, him)
    const r = Math.max(him.torch ? BARS.torch + BARS.clear : 0, mix(STALK.far, STALK.near, smooth(0, STALK.in, this.s)) + (him.rides ? BARS.rides : 0) + n * 6)
    if (far < STALK.bold && off < STALK.turned) {
      pack.pluck -= dt * PLUCK.faced
      slips(dt, who, field, him.at, run * 0.8)
      return
    }
    const stared = off < STALK.faces && far < STALK.sees && far > r - 14 ? (this.stared.get(who) ?? 0) + dt : 0
    this.stared.set(who, stared)
    if (stared > 0 && stared < STALK.stands && him.speed < STALK.slow) {
      stares(dt, who, field, him.at, 0.85)
      return
    }
    const behind = him.at.look + Math.PI + (n - (pack.beasts.length - 1) / 2) * STALK.spread + (hash(this.seed + n, 353) - 0.5) * 0.7
    const a = wayTo(him.at, who)
    const turn = turnTo(a, behind)
    const to = a + clamp(turn, -STALK.stirs, STALK.stirs)
    if (near(far, r) && Math.abs(turn) < STALK.stirs / 2) {
      stares(dt, who, field, him.at, 0.75)
      return
    }
    const place = offBy(him.at, Math.cos(to) * r, Math.sin(to) * r)
    const goes = Math.min(run * 0.85, Math.max(walk, him.speed + (far - r) * 1.1))
    sneaks(dt, who, field, place, goes, goes > run * 0.5 ? 0.1 : 0.6)
    who.heeds = him.at
  }
}
