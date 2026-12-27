import { hash } from '../../base/math'
import { wayTo } from '../../beasts/herd/beast'
import { HABITS } from '../../beasts/herd/herd.constants'
import type { Cell } from '../../land/here'
import { apart, offBy } from '../../village/lay/lie'
import type { Hamlet } from '../../village/village'
import { PROWL } from '../hunters.constants'
import type { Field, Hunt } from './field'
import type { Pack } from './pack'
import { sneaks, stares } from './sneak'

/* They go round a village, beyond the light of its fire, till those who watch there have driven them off. */
export class Prowl implements Hunt {
  readonly of = 'village'
  private s = 0
  private side: number
  /* Where the first of them was when it last came on, and for how long it has not. */
  private on: Cell | null = null
  private held = 0
  /* Where they turned last; to turn there again is to be penned in. */
  private shut: Cell | null = null
  private penned = false

  constructor(readonly home: Hamlet, private readonly seed: number) {
    this.side = hash(seed, 373) < 0.5 ? -1 : 1
  }

  busy(): boolean {
    return false
  }

  step(dt: number, field: Field, pack: Pack): boolean {
    const { home, side } = this
    const at = field.homes.find((k) => k.id === home.id)?.hearth
    if (at === undefined) {
      return false
    }
    const r = home.reach + PROWL.out
    const all = pack.beasts.filter((k) => k.led === null && k !== pack.friend)
    this.s += all.some((k) => apart(k, at) < r * 1.3) ? dt : 0
    for (const [n, who] of all.entries()) {
      const { run } = HABITS[who.kind.plan]
      const a = wayTo(at, who) + side * 0.35
      /* Now and then one stops and looks in. */
      if (apart(who, at) < r + 12 && Math.sin(this.s * 0.8 + n * 2 + hash(this.seed, 379) * 6) > 0.45) {
        stares(dt, who, field, at, 0.7)
      } else {
        sneaks(dt, who, field, offBy(at, Math.cos(a) * (r + n * 8), Math.sin(a) * (r + n * 8)), run * PROWL.pace, 0.5)
        if (n === 0) {
          this.turns(dt, who)
        }
      }
    }
    return this.s < PROWL.most && !this.penned
  }

  /* Water or a wall closes the way round: they go back the other way. Where that is closed too, by those who watch, they give it up. */
  private turns(dt: number, { col, row }: Cell): void {
    this.held += dt
    if (this.on === null || apart(this.on, { col, row }) > PROWL.on) {
      this.on = { col, row }
      this.held = 0
    } else if (this.held > PROWL.held) {
      this.penned = this.shut !== null && apart(this.shut, { col, row }) < PROWL.pen
      this.shut = { col, row }
      this.side = -this.side
      this.held = 0
    }
  }
}
