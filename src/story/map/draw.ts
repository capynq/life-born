import { clamp, smooth } from '../base/math'
import { Soft } from '../base/soft'
import type { Input } from '../flight/input'
import { DRAW } from './map.constants'
import type { Wheel } from './wheel'
import { KEYS } from '../flight/keys.constants'

/* How far the view is drawn back from her to the stars: 0 where she is, 1 with the whole universe in the picture. Its key and its button alone open and shut it; the wheel moves within it. */
export class Draw {
  private first: number = DRAW.stars
  private to = 0
  private pressed = false
  private readonly at = new Soft(0, DRAW.eager)

  /* `cut`: nothing may move, and this lets one picture go over into the next. */
  constructor(private readonly wheel: Pick<Wheel, 'take'>, private readonly input: Pick<Input, 'took'>, private readonly cut: (() => void) | null) {}

  /* Its button was pressed. */
  press(): void {
    this.pressed = true
  }

  /* Whether one asks for the stars, while the view is at her: whatever was drawn before is over. */
  asked(): boolean {
    this.rest()
    const wants = this.input.took(KEYS.map[0])
    this.to = wants || this.pressed ? this.first : 0
    this.pressed = false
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
    if (free && turned !== 0 && this.to > 0) {
      this.to = clamp(this.to + turned * DRAW.notch, Math.min(this.first, DRAW.stars), 1)
    }
    if (this.cut === null) {
      this.at.step(this.to, dt)
    } else if (this.at.x !== this.to) {
      this.at.put(this.to)
      this.cut()
    }
  }

  /* Pressed in vain they are taken all the same, so that they do nothing later either. */
  private keys(bound: boolean): number {
    const { input } = this
    const goes = [KEYS.map[0], KEYS.back[0]].map((key) => input.took(key)).includes(true) || this.pressed
    this.pressed = false
    if (goes && !bound) {
      this.to = this.leaves ? this.first : 0
    }
    return notchesOf(input)
  }

  /* At once back at her: the way out begins anew. */
  rest(): void {
    this.to = 0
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
    return this.to === 0
  }

  get done(): boolean {
    return this.to === 0 && this.at.x < DRAW.home
  }
}

/* The two keys that do what the wheel does, in its notches. */
export const notchesOf = (input: Pick<Input, 'took'>): number => (input.took(KEYS.farther[0]) ? DRAW.key : 0) - (input.took(KEYS.nearer[0]) ? DRAW.key : 0)
