import { clamp, mix } from '../../base/math'
import { Soft } from '../../base/soft'
import type { Plan } from '../plans/plan'
import { CLOSES } from '../berth.constants'
import { NEAR } from '../view/view.constants'
import { Ladder } from './ladder'
import { LEAST } from './zoom.constants'

/* How near a station is seen, by one who lies at it and by one who is out on it: the wheel of both is the same. Inside one is nearer by himself, until he turns the wheel there. */
export class StationZoom {
  private readonly out: Ladder
  private readonly within: Ladder
  private own = false
  /* The picture closes in by itself on her who has just come. */
  private closes: boolean
  private readonly closed = new Soft(0, CLOSES.eager)
  private heldS = 0

  constructor(private readonly plan: Pick<Plan, 'rests'>, private readonly calm = false) {
    const { rests } = plan
    const least = rests ?? LEAST
    this.out = new Ladder(least, rests ?? 1)
    this.within = new Ladder(least, NEAR.z)
    this.closes = rests !== undefined
  }

  /* From outside. */
  get z(): number {
    return this.out.z
  }

  /* For him who is `f` of the way in. */
  seen(f: number): number {
    const { out: { z }, inside } = this
    return f <= 0 ? z : f >= 1 ? inside : Math.exp(mix(Math.log(z), Math.log(inside), f))
  }

  private get inside(): number {
    return this.own ? this.within.z : Math.max(NEAR.z, this.out.z)
  }

  /* How far a view of that size is from all of it, 0, to its own cells, 1. */
  static close(z: number, least: number): number {
    return z >= 1 ? 1 : clamp(1 - Math.log(z) / Math.log(least))
  }

  get least(): number {
    return this.out.least
  }

  get rests(): boolean {
    return this.out.rests && !this.closes
  }

  /* It has all but come to rest by itself. */
  get settles(): boolean {
    return !this.closes || this.closed.x > CLOSES.shows
  }

  /* All of it is in the picture, and the wheel leads on from it to the whole system. */
  whole(inside: boolean): boolean {
    return inside && this.own ? this.within.whole : !inside && !this.closes && this.out.whole
  }

  /* The view goes on from here to the whole system and comes back here: from outside it is now as from inside. */
  leads(inside: boolean): void {
    if (inside && this.own) {
      this.out.put(this.within.z)
    }
  }

  turn(notches: number, inside: boolean): void {
    if (notches === 0) {
      return
    }
    this.closes = false
    if (inside && !this.own) {
      this.own = true
      this.within.put(Math.max(NEAR.z, this.out.z))
    }
    (inside ? this.within : this.out).turn(notches)
  }

  /* Back to its own cells. */
  home(inside: boolean): void {
    this.closes = false
    if (inside) {
      this.own = false
    } else {
      this.out.goes(1)
    }
  }

  /* She has gone, and comes anew one day. */
  fresh(): void {
    const { rests } = this.plan
    this.out.put(rests ?? 1)
    this.own = false
    this.closes = rests !== undefined
    this.closed.put(0)
    this.heldS = 0
  }

  /* `held`: she lies there. */
  step(dt: number, held = true): void {
    this.heldS = held ? this.heldS + dt : 0
    if (this.closes && this.heldS > CLOSES.after) {
      const x = this.closed.step(1, dt)
      this.closes = x <= 0.9985
      this.out.put(this.closes ? this.least ** (1 - x) : 1)
    }
    this.out.step(dt, this.calm)
    this.within.step(dt, this.calm)
  }
}
