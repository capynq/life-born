import { clamp } from '../../base/math'
import type { Spot } from '../plans/plan'
import type { Walker } from '../walk/walker'
import type { Hide, Home } from './homes.constants'
import { HIDE, ON_LEGS } from './keeper.constants'

/* What he can get behind, and he there: next to no weight holds him down, so his legs drift out, and he has to draw them in. */
export class Hiding {
  /* Behind that he is, or null. */
  at: Hide | null = null
  /* How far his legs have drifted out, 0 to 1. */
  legs = 0

  constructor(private readonly home: Home) {}

  /* What he could get behind from here. */
  near({ middle, inside, body }: Walker, r: number = HIDE.reach): Hide | null {
    if (!inside || body.mode === 'lost' || this.home.floor - body.y > HIDE.over) {
      return null
    }
    return this.home.hides.find((k) => Math.abs(k.x - middle.x) < r) ?? null
  }

  goes(at: Hide, walker: Walker): void {
    this.at = at
    this.legs = 0
    walker.stop()
    walker.put(at.x, walker.on.floorUnder(at.x, this.home.floor - 12, 24) ?? this.home.floor)
    walker.left = at.out > 0 ? false : true
  }

  leaves(): void {
    this.at = null
    this.legs = 0
  }

  /* His legs are so far out that one sees them. */
  get shows(): boolean {
    return this.at !== null && this.legs > HIDE.shows
  }

  /* What of him the light can fall on. */
  get points(): readonly (readonly [number, number])[] | null {
    const { at, legs } = this
    return at === null || !this.shows ? null : ON_LEGS.map(([x, y]) => [at.out * (HIDE.draws + x * legs), y] as const)
  }

  /* What it keeps its light on: him, or the legs of his that hang out. */
  legsAt(him: Spot): Spot {
    const { at, points } = this
    if (at === null || points === null) {
      return him
    }
    const [x, y] = points[1]
    return { x: him.x + x, y: him.y + y }
  }

  /* `draws`: he draws them in; `off`: he asks to go. True while he is behind it. */
  step(dt: number, { draws, off }: { draws: boolean; off: boolean }): boolean {
    if (this.at === null) {
      return false
    }
    if (off) {
      this.leaves()
      return false
    }
    this.legs = draws ? 0 : clamp(this.legs + dt / HIDE.driftsS)
    return true
  }
}
