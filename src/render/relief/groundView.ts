import { bakeWithin, groundWidthFor } from './bakeBudget'
import { CloudView } from './cloudView'
import { groundBakeOf, groundKey, GROUND_WIDTHS, readyGround, wholeGround, type GroundLevel } from './groundBake'
import type { ReliefLook } from './reliefLook'

/* The ground levels one globe shows (LB-134). A new world shows a coarse level at once; finer ones are baked in slices inside a budget all globes share, and each takes over texel by texel in the dither pattern over a few draws, so detail comes in without a jump. */
export const DISSOLVE_STEPS = 8
const FIRST_WIDTH = GROUND_WIDTHS[1]

export class GroundView {
  shown: readonly GroundLevel[] = []
  /* While a level gives way to the next: the one before, and how far the change has come (0 to 1). */
  before: readonly GroundLevel[] | null = null
  share = 1
  /* The clouds above it, made from the same budget. */
  readonly clouds = new CloudView()
  private moved = 0
  private key = ''
  private step = DISSOLVE_STEPS

  /* Whether a finer level is still to come or fading in. */
  get pending(): boolean {
    return this.before !== null || this.waiting || this.clouds.pending
  }

  /* Moves whenever the picture of the ground or of its clouds does. */
  get stamp(): number {
    return this.moved + this.clouds.stamp
  }

  private waiting = false

  update(look: ReliefLook, R: number, bake: boolean): void {
    const want = groundWidthFor(R)
    const key = look.sides.map((side) => groundKey(side.surface)).join('|')
    if (key !== this.key) {
      this.key = key
      this.before = null
      this.step = DISSOLVE_STEPS
      this.show(this.best(look, want))
    }
    this.waiting = false
    if (bake) {
      this.clouds.first(look.sky, R)
      for (const { surface } of look.sides) {
        bakeWithin(groundBakeOf(surface), want)
      }
    }
    this.clouds.update(look.sky, R, bake)
    if (this.before !== null) {
      this.step++
      this.share = this.step / DISSOLVE_STEPS
      this.moved++
      if (this.step >= DISSOLVE_STEPS) {
        this.before = null
      }
    }
    const best = this.best(look, want)
    if (this.before === null && best.some((level, k) => level !== this.shown[k])) {
      const old = this.shown
      this.show(best)
      this.before = old
      this.step = 1
      this.share = 1 / DISSOLVE_STEPS
    }
    this.waiting = this.shown.some((level) => level.width !== want)
  }

  /* Everything at once, for a picture drawn a single time. */
  settle(look: ReliefLook, R: number): void {
    const want = groundWidthFor(R)
    for (const { surface } of look.sides) {
      wholeGround(surface, want)
    }
    this.clouds.settle(look.sky, R)
    this.key = look.sides.map((side) => groundKey(side.surface)).join('|')
    this.before = null
    this.step = DISSOLVE_STEPS
    this.waiting = false
    const best = this.best(look, want)
    if (best.some((level, k) => level !== this.shown[k])) {
      this.show(best)
    }
  }

  private show(levels: readonly GroundLevel[]): void {
    this.shown = levels
    this.share = 1
    this.moved++
  }

  private best(look: ReliefLook, want: number): GroundLevel[] {
    return look.sides.map(({ surface }) => readyGround(surface, want) ?? wholeGround(surface, Math.min(want, FIRST_WIDTH)))
  }
}
