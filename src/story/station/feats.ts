import type { Solid } from './walk/solid'
import type { Walker } from './walk/walker'
import { GAP, WALK } from './walk/walk.constants'

const open = (on: Solid, x: number, y: number): boolean => on.floorUnder(x, y - 1, WALK.drop) === null

/* On which side of him a gap lies that a leap can cross, first where he looks; 0 for none. */
export function gapSide({ on, left, body: { x, y } }: Walker): number {
  return (left ? [-1, 1] : [1, -1]).find((side) => {
    let far: number = GAP.brink
    if (!open(on, x + side * far, y)) {
      return false
    }
    while (far < GAP.most && open(on, x + side * far, y)) {
      far += GAP.step
    }
    return far < GAP.most
  }) ?? 0
}

/* What he has done with his legs: a leap when he leaves the ground, a long one when he comes down beyond a gap. */
export class Feats {
  private leaps = 0
  private crossed = false

  step({ on, leaps, body, inside }: Walker): 'spring' | 'over' | null {
    if (leaps !== this.leaps) {
      this.leaps = leaps
      this.crossed = false
      return 'spring'
    }
    if (body.mode === 'air') {
      this.crossed ||= !inside && open(on, body.x, body.y)
      return null
    }
    const over = this.crossed && body.mode !== 'lost'
    this.crossed = false
    return over ? 'over' : null
  }
}
