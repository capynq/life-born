import type { Screen } from '../../../base/screen'
import type { Great } from '../../family'
import { paintRelief } from '../../look/paintRelief'
import type { Relief } from '../../look/relief'
import { FLAT } from '../../look/look.constants'
import type { Spot } from '../../look/lodeLine'
import type { Grit } from './grit'
import { PASSER } from '../rock.constants'

/* Another of the great rocks that comes by, touches this one far off and goes its way: seen long before, never where he works. */
export class Passer {
  /* On which side the next one touches. */
  private side: number
  private t = 0
  private next: number = PASSER.firstS

  /* `touch`: now, on that side. */
  constructor(private readonly on: Great, readonly is: Great, first: number, private readonly grit: Grit, private readonly touch: (side: number) => void) {
    this.side = first
  }

  /* Seconds until it touches; below 0 it goes away again. */
  get due(): number {
    return this.next - this.t
  }

  private get far(): number {
    return this.is.line.shape.r * PASSER.size
  }

  /* Where it touches. */
  private get place(): Spot {
    const { line } = this.on
    const x = Math.round(this.side * PASSER.at * line.shape.r)
    return { x, y: line.top(x) }
  }

  /* Its middle now, or null while it is nowhere near. */
  get at(): Spot | null {
    const { due, side, place } = this
    if (due > PASSER.comesS || due < -PASSER.leavesS) {
      return null
    }
    const n = Math.hypot(1, PASSER.slope)
    const d = (Math.abs(due) * PASSER.pace * (due < 0 ? 0.8 : 1)) / n
    return { x: place.x + side * (this.far * 0.5 + d * (due < 0 ? 0.6 : 1)), y: place.y - this.far * FLAT * 0.86 - d * (due < 0 ? 1.2 : PASSER.slope) }
  }

  step(dt: number): void {
    const was = this.due
    this.t += dt
    if (was > 0 && this.due <= 0) {
      for (let k = 0; k < PASSER.grit; k++) {
        this.grit.puff(this.place, -Math.PI / 2 - this.side * 0.4, 1.2, 2.4)
      }
      this.touch(this.side)
    }
    if (this.due < -PASSER.leavesS) {
      this.next += PASSER.everyS
      this.side *= -1
    }
  }

  paint(s: Screen, X: number, Y: number, star: number, m: Relief, inks: Uint32Array): void {
    const { at, is } = this
    if (at !== null && m.ready) {
      paintRelief(s, m, { x: X + at.x, y: Y + at.y, turn: is.turn + this.due * PASSER.spin * (this.due < 0 ? 2 : 1), size: PASSER.size, star }, inks)
    }
  }
}
