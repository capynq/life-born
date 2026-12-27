import { clamp, mix, smooth } from '../../base/math'
import type { Screen } from '../../base/screen'
import { Soft } from '../../base/soft'
import { paintLit } from '../../dash/answer/paintAnswer'
import type { Goal } from '../../flight/course'
import type { Flight } from '../../flight/flight'
import type { Cue } from '../../hints/cue'
import type { Berth } from '../berth'
import { OFFERS } from '../berth.constants'
import type { Plan } from '../plans/plan'

/* What she can be brought to by a key is ringed while it is in her reach and he wishes for it. */
export class Offer {
  private readonly share = new Soft(0, OFFERS.fades)
  private t = 0
  lit = false
  /* It is what he goes for: nothing else is ringed. */
  wished = false

  constructor(private readonly berth: Berth, private readonly plan: Pick<Plan, 'box' | 'dock'>, private readonly flight: Pick<Flight, 'lens' | 'ship' | 'camera' | 'pilot' | 'whole'>, private readonly calm: boolean) {}

  /* `there`: all of it is painted. */
  step(dt: number, there: boolean): void {
    const { berth, flight: { ship, lens, camera, whole } } = this
    const { x, y } = this.ring
    const { edge, far } = OFFERS
    this.lit = there && camera.far === 1 && !whole.away && lens.all === 0 && berth.within(ship, far) && x > edge && y > edge && x < lens.w - edge && y < lens.h - edge
    this.share.step(this.lit && this.wished ? 1 : 0, dt)
    this.t += this.calm ? 0 : dt
  }

  get goal(): Goal {
    const { berth } = this
    return { x: 0, y: 0, world: berth.world, by: berth, close: true }
  }

  /* Its middle in the picture, and how wide it is there: about all of it from afar, and about its clamp from near by. */
  private get ring(): { x: number; y: number; r: number } {
    const { berth, plan: { box, dock }, flight: { lens } } = this
    const g = berth.size(lens.z)
    const at = lens.aside(berth.x, berth.y)
    const k = smooth(0, OFFERS.clamp, berth.near)
    const all = 1 - k
    return { x: lens.x(berth.x) + at.x + (box.left + box.w / 2 - dock.x) * g * all, y: lens.y(berth.y) + at.y + (box.top + box.h / 2 - dock.y) * g * all, r: mix(Math.hypot(box.w, box.h), dock.len, k) * 0.5 * g }
  }

  /* None while she is on her way there already, or off. */
  get cue(): Cue | null {
    if (!this.lit || this.berth.parts || this.flight.pilot.goal?.by === this.berth) {
      return null
    }
    const { x, y, r } = this.ring
    return { act: 'dock', x, y: y - r - OFFERS.over }
  }

  paint(s: Screen): void {
    const a = clamp(this.share.x)
    if (a > 0.02) {
      const { x, y, r } = this.ring
      paintLit(s, [{ x, y: y - r, r }], this.t, a)
    }
  }
}
