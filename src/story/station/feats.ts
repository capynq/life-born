import { floorUnder } from './walk/solid'
import type { Walker } from './walk/walker'
import { GAP, WALK } from './walk/walk.constants'

const open = (x: number, y: number): boolean => floorUnder(x, y - 1, WALK.drop) === null

/* He stands at a gap that a leap can cross, on one side of him or the other. */
export function atGap({ x, y }: { x: number; y: number }): boolean {
  return [-1, 1].some((side) => {
    let far: number = GAP.brink
    if (!open(x + side * far, y)) {
      return false
    }
    while (far < GAP.most && open(x + side * far, y)) {
      far += GAP.step
    }
    return far < GAP.most
  })
}

/* What he has done with his legs: a leap when he leaves the ground, a long one when he comes down beyond a gap. */
export class Feats {
  private leaps = 0
  private crossed = false

  step({ leaps, body, inside }: Walker): 'spring' | 'over' | null {
    if (leaps !== this.leaps) {
      this.leaps = leaps
      this.crossed = false
      return 'spring'
    }
    if (body.mode === 'air') {
      this.crossed ||= !inside && open(body.x, body.y)
      return null
    }
    const over = this.crossed && body.mode !== 'lost'
    this.crossed = false
    return over ? 'over' : null
  }
}
