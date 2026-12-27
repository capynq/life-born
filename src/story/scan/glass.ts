import type { Screen } from '../base/screen'
import { Soft } from '../base/soft'
import type { Input } from '../flight/input'
import { seenAt } from '../hands/bench'
import type { Works } from '../hands/works'
import { SHIP } from '../land/land.constants'
import type { Near } from '../land/near/near'
import { paintDevice } from './paintScan'
import type { Look } from './pick'
import { Scan } from './scan'
import { LINGERS, REACH } from './scan.constants'
import { KEYS } from '../flight/keys.constants'

/* Who holds the glass: he in his hand, or she before her nose. */
export type Holder = 'foot' | 'low'

/* A look across the ground is shorter up and down than along. */
const FLAT = { foot: 0.8, low: 0.75 } as const
const KEY = KEYS.look[0]

/* The scanner as one holds it: up with Q or the right button, turned toward the pointer or the way he looks. */
export class Glass {
  readonly scan: Scan
  private readonly dir = new Soft(0, 14)
  private by: Holder = 'foot'
  /* Seconds the light still stands after a tap. */
  private after = 0

  constructor(private readonly works: Works, private readonly input: Input) {
    this.scan = new Scan(works)
  }

  /* `by` is null where nobody can hold it. */
  step(dt: number, by: Holder | null): void {
    const { input } = this
    const tapped = input.took(KEY) && by !== null
    this.after = tapped ? LINGERS : Math.max(0, this.after - dt)
    const on = by !== null && (input.aim || input.down(KEY) === 1 || this.after > 0)
    this.by = by ?? this.by
    this.scan.step(dt, on ? this.look(this.by) : null)
    this.scan.growing.step(dt, by === 'foot')
    if (on && by === 'foot') {
      this.face()
    }
    const { sight } = this.scan
    if (sight !== null && by !== null) {
      const from = this.from(this.by)
      this.turn(Math.atan2(sight.y - from.y, sight.x - from.x), dt)
    } else {
      this.turn(this.way(this.by), dt)
    }
  }

  private turn(to: number, dt: number): void {
    const { dir } = this
    const off = Math.atan2(Math.sin(to - dir.x), Math.cos(to - dir.x))
    dir.step(dir.x + off, dt)
  }

  /* His breast, or her middle, in the picture of the ground. */
  private from(by: Holder): { x: number; y: number } {
    const { here, pilot, ship } = this.works.bench
    return by === 'foot' ? { x: pilot.col, y: seenAt(here, pilot) - pilot.climb - REACH.breast } : { x: ship.col, y: seenAt(here, ship) - ship.z.x - SHIP.leg }
  }

  private get aim(): { x: number; y: number } | null {
    const { input, works } = this
    const { view } = works.bench.here
    return input.aim || input.leads ? { x: input.mx - view.sx + view.cx, y: input.my - view.sy + view.cy } : null
  }

  private way(by: Holder): number {
    const { aim } = this
    const from = this.from(by)
    if (aim !== null) {
      return Math.atan2(aim.y - from.y, aim.x - from.x)
    }
    const { pilot, ship } = this.works.bench
    const a = by === 'foot' ? pilot.look : ship.heading
    return Math.atan2(Math.sin(a) * FLAT[by], Math.cos(a))
  }

  private look(by: Holder): Look {
    return { ...this.from(by), dir: this.way(by), aim: this.aim, reach: REACH[by] }
  }

  /* Standing still he turns to what he points at. */
  private face(): void {
    const { pilot } = this.works.bench
    const { aim } = this
    if (aim !== null && pilot.gait === 0) {
      const from = this.from('foot')
      pilot.turn((aim.x - from.x) * 1.4, aim.y - from.y)
    }
  }

  /* Where the light begins, on the screen. */
  private get tip(): { x: number; y: number } {
    const { here } = this.works.bench
    const { by, scan, dir } = this
    const at = this.from(by)
    const far = by === 'foot' ? REACH.arm * scan.up.x : REACH.nose
    return { x: here.x(at.x) + Math.cos(dir.x) * far, y: here.flat(at.y) + Math.sin(dir.x) * far * FLAT[by] }
  }

  /* Where his hand is with it, null while it is put away. */
  get hand(): { x: number; y: number } | null {
    return this.scan.up.x > 0.03 && this.by === 'foot' ? this.tip : null
  }

  /* In his hand, painted with him. */
  borne(p: Screen): void {
    if (this.scan.up.x > 0.03 && this.by === 'foot') {
      const { here } = this.works.bench
      const at = this.from('foot')
      const { x, y } = this.tip
      paintDevice(p, here.x(at.x), here.flat(at.y), x, y, this.scan.ink)
    }
  }

  over(p: Screen): void {
    this.scan.paint(p, this.tip)
    this.scan.ray.short(p, this.tip)
  }

  /* Over the picture itself. */
  told(p: Screen, near: Near): void {
    const { here } = this.works.bench
    const { x, y } = this.tip
    this.scan.show(p, { x: near.across(x), y: near.down(y) }, { x: (v) => near.across(here.x(v)), y: (v) => near.down(here.flat(v)), z: near.z })
  }
}
