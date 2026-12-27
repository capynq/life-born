import { castTo } from '../../flight/point/cast'
import type { Target } from '../../force/force'
import { ROD } from '../../rod/rod.constants'
import { seenAt } from '../bench'
import type { Hands } from '../hands'
import { AFAR, ARM } from '../hands.constants'
import { otherTool } from './tool'

interface Spot { x: number; y: number }

/* What the pointer is on answers the tool in his hand, but from too far: where that tool's reach ends on the way there. The line knows its own. */
export class Afar {
  end: Spot | null = null
  private due = 0

  /* Asked a few times a second. */
  step(dt: number, h: Hands): void {
    this.due -= dt
    if (h.pointer === null || h.busy || h.held.item !== null || !otherTool(h)) {
      this.end = null
      this.due = 0
    } else if (this.due <= 0) {
      this.due = 1 / AFAR.hz
      this.end = this.looks(h, h.pointer)
    }
  }

  private looks(h: Hands, on: Spot): Spot | null {
    if (h.gear.chosen === ROD) {
      return h.rod.short(on)
    }
    const target = h.pickAt(on.x, on.y)?.target ?? null
    return target === null || target.near(h.bench.pilot) ? null : endOf(h, target)
  }
}

/* So much nearer he would have to stand: that much short of the thing his reach ends. */
function endOf({ bench: { pilot, here } }: Hands, target: Target): Spot | null {
  const { at } = target
  const from = { x: pilot.col, y: seenAt(here, pilot) - ARM.breast }
  const to = { x: at.col, y: seenAt(here, at) }
  const [dx, dy] = [at.col - pilot.col, at.row - pilot.row]
  for (let k = 1; k <= AFAR.steps; k++) {
    const f = k / AFAR.steps
    if (target.near({ col: pilot.col + dx * f, row: pilot.row + dy * f })) {
      const d = Math.hypot(to.x - from.x, to.y - from.y)
      return castTo(from, to, 0, d * (1 - f))
    }
  }
  return null
}
