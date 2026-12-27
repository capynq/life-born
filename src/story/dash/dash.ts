import { clamp } from '../base/math'
import { Screen } from '../base/screen'
import { Soft } from '../base/soft'
import type { Needs } from '../flight/needs'
import { ChartButton } from './chart/chartButton'
import { clockFace } from './clockFace'
import { PLACES, SILL } from './dash.constants'
import { airGauge, fuelGauge, hullGauge, stores } from './gauges'
import { Narrow } from './narrow'
import { halfAt, paintSill } from './sill'
import { lowOf, rim, rimLight } from './well'

/* The sill of her cockpit: three round windows for what she lives on, and her old clock. Shapes and light, no words. It has a sheet of its own, painted again thirty times a second and laid on every picture. */
export class Dash {
  /* What thin air does to the picture round it. */
  readonly narrow = new Narrow()
  /* The star map's button, beside it. */
  readonly chart = new ChartButton()
  private readonly sill = new Screen()
  private readonly sheet = new Screen()
  private readonly slosh = new Soft(0, 3.2)
  private wave = 0
  private t = 0
  private due = 0

  constructor() {
    this.sill.size(SILL.wide * 2 + 1, SILL.high, false)
    this.sheet.size(SILL.wide * 2 + 1, SILL.high, false)
    paintSill(this.sill, SILL.wide)
  }

  /* `pull` is how hard she is pushed sideways to the picture, so that the liquid leans. */
  step(dt: number, pull: number): void {
    this.t += dt
    this.due -= dt
    const was = this.slosh.x
    this.slosh.step(clamp(pull, -1, 1), dt)
    this.wave = clamp(this.wave * Math.exp(-dt * 0.9) + Math.abs(this.slosh.x - was) * 2.4)
  }

  /* `share` below 1 slides it up from under the picture. */
  paint(p: Screen, n: Needs, share = 1): void {
    if (this.due <= 0) {
      this.due = 1 / SILL.hz
      this.redraw(n)
    }
    const left = Math.round(p.w / 2) - SILL.wide
    const top = p.h - Math.round(SILL.high * share)
    for (let j = 0; j < SILL.high && top + j < p.h; j++) {
      const half = halfAt(j)
      const from = j * this.sheet.w + SILL.wide - half
      const to = (top + j) * p.w + left + SILL.wide - half
      for (let i = 0; i <= half * 2; i++) {
        p.px32[to + i] = this.sheet.px32[from + i]
      }
    }
    this.lights(p, n, left + SILL.wide, top + SILL.row)
  }

  private redraw(n: Needs): void {
    const { sheet: p, t } = this
    const cx = SILL.wide
    const y = SILL.row
    p.px32.set(this.sill.px32)
    fuelGauge(p, cx + PLACES.fuel, y, n.shown.fuel.x, this.slosh.x, this.wave, t)
    hullGauge(p, cx + PLACES.hull, y, n, t)
    airGauge(p, cx + PLACES.air, y, n.shown.air.x, t)
    clockFace(p, cx + PLACES.clock, y, n.clock, n.pace)
    stores(p, cx, n, t)
    rim(p, cx + PLACES.fuel, y, SILL.r, n.lit.fuel, lowOf(n.shown.fuel.x, t))
    rim(p, cx + PLACES.hull, y, SILL.r, n.lit.hull, 0)
    rim(p, cx + PLACES.air, y, SILL.r, n.lit.air, lowOf(n.shown.air.x, t))
    rim(p, cx + PLACES.clock, y, SILL.r - 2, 0, 0)
  }

  private lights(p: Screen, n: Needs, cx: number, y: number): void {
    rimLight(p, cx + PLACES.fuel, y, SILL.r, n.lit.fuel, lowOf(n.shown.fuel.x, this.t))
    rimLight(p, cx + PLACES.hull, y, SILL.r, n.lit.hull, 0)
    rimLight(p, cx + PLACES.air, y, SILL.r, n.lit.air, lowOf(n.shown.air.x, this.t))
  }
}
