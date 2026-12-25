import { clamp, smooth } from '../base/math'
import { Soft } from '../base/soft'
import type { Input } from '../flight/input'
import { DRAW, KEYS } from './map.constants'
import type { Wheel } from './wheel'

/* How far the view is drawn back from her: 0 at the ship, 1 with the whole universe in the picture. */
export class Draw {
  private first: number = DRAW.stars
  private to = 0
  private idle = 0
  private holds = false
  private readonly at = new Soft(0, DRAW.eager)

  constructor(private readonly wheel: Pick<Wheel, 'take'>, private readonly input: Pick<Input, 'took'>, private readonly calm: boolean) {}

  /* Whether one asks for the view to draw back, while it is at her: whatever was drawn before is over. */
  asked(): boolean {
    const turned = this.wheel.take()
    this.idle = 0
    this.rest()
    if (this.input.took(KEYS.map)) {
      this.to = this.first
    } else if (turned > 0) {
      this.to = clamp(turned * DRAW.notch)
    }
    return this.to > 0
  }

  /* How far it is to the first view of the map; one on the way there goes there. */
  aim(first: number): void {
    this.to = this.to === this.first ? first : this.to
    this.first = first
  }

  /* `free`: the wheel moves it. `bound`: she is about to leap, and nothing does. */
  step(dt: number, free: boolean, bound = false): void {
    const turned = this.wheel.take() + this.keys(bound)
    if (free && turned !== 0) {
      this.turn(turned)
      this.idle = 0
    }
    this.idle += dt
    if (this.to < DRAW.least && this.idle > DRAW.backS) {
      this.to = 0
    }
    if (this.calm) {
      this.at.put(this.to)
    } else {
      this.at.step(this.to, dt)
    }
  }

  /* One and the same turn of the wheel never runs past the first view. */
  private turn(turned: number): void {
    const to = clamp(this.to + turned * DRAW.notch)
    this.holds &&= turned > 0 && this.idle < DRAW.holdS
    if (turned > 0 && this.to < this.first && to >= (this.to < DRAW.stars ? DRAW.goes : this.first)) {
      this.to = this.first
      this.holds = true
    } else if (!this.holds) {
      this.to = to
    }
  }

  /* Pressed in vain they are taken all the same, so that they do nothing later either. */
  private keys(bound: boolean): number {
    const { input } = this
    const goes = [KEYS.map, KEYS.home].map((key) => input.took(key)).includes(true)
    if (goes && !bound) {
      this.to = this.to >= DRAW.stars ? 0 : this.first
    }
    return (input.took(KEYS.out) ? 2 : 0) - (input.took(KEYS.near) ? 2 : 0)
  }

  /* At once back at her: the way out begins anew. */
  rest(): void {
    this.to = 0
    this.holds = false
    this.at.put(0)
  }

  get x(): number {
    return this.at.x
  }

  /* How far her system is closed to a point, 0 to 1. */
  get closed(): number {
    return clamp(this.at.x / DRAW.stars)
  }

  /* How far the universe is drawn in after that, 0 to 1. */
  get wide(): number {
    return smooth(0, 1, (this.at.x - DRAW.stars) / (1 - DRAW.stars))
  }

  /* On the way back to her. */
  get leaves(): boolean {
    return this.to < DRAW.least
  }

  get done(): boolean {
    return this.to === 0 && this.at.x < DRAW.home
  }
}
