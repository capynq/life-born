import type { Surface } from '../../surface/types'
import { bakeSlice, groundKey, GROUND_WIDTHS, readyGround, wholeGround, type GroundLevel } from './groundBake'
import type { ReliefLook } from './reliefLook'

/* The ground levels one globe shows (LB-134). A new world shows a coarse level at once; finer ones are baked in slices inside a budget all globes share, and each takes over texel by texel in the dither pattern over a few draws, so detail comes in without a jump. */
const FRAME_MS = 8
const BUDGET_MS = 1.5
export const DISSOLVE_STEPS = 8
const FIRST_WIDTH = GROUND_WIDTHS[1]
/* A globe reads the finest level whose texels are still about a pixel wide, so nothing flickers between pixels as it turns. */
const WIDTH_PER_R = 8.2
const NO_GROUND: GroundLevel = { width: 2, texels: new Int32Array(2) }

let windowStart = Number.NEGATIVE_INFINITY
let spent = 0

export function groundWidthFor(R: number): number {
  let best = GROUND_WIDTHS[0]
  for (const w of GROUND_WIDTHS) {
    if (w <= R * WIDTH_PER_R) {
      best = w
    }
  }
  return best
}

/* Bakes toward a level while this frame's budget lasts. */
export function bakeWithin(surface: Surface, width: number): void {
  let now = performance.now()
  if (now - windowStart > FRAME_MS) {
    windowStart = now
    spent = 0
  }
  const from = now
  const left = BUDGET_MS - spent
  while (now - from < left && bakeSlice(surface, width)) {
    now = performance.now()
  }
  spent += now - from
}

export class GroundView {
  shown: readonly GroundLevel[] = []
  /* While a level gives way to the next: the one before, and how far the change has come (0 to 1). */
  before: readonly GroundLevel[] | null = null
  share = 1
  /* Moves whenever the picture of the ground does. */
  stamp = 0
  private key = ''
  private step = DISSOLVE_STEPS

  /* Whether a finer level is still to come or fading in. */
  get pending(): boolean {
    return this.before !== null || this.waiting
  }

  private waiting = false

  update(look: ReliefLook, R: number, bake: boolean): void {
    const want = groundWidthFor(R)
    const key = look.sides.map((side) => (side.surface === null ? '-' : groundKey(side.surface))).join('|')
    if (key !== this.key) {
      this.key = key
      this.before = null
      this.step = DISSOLVE_STEPS
      this.show(this.best(look, want))
    }
    this.waiting = false
    if (bake) {
      for (const { surface } of look.sides) {
        if (surface !== null) {
          bakeWithin(surface, want)
        }
      }
    }
    if (this.before !== null) {
      this.step++
      this.share = this.step / DISSOLVE_STEPS
      this.stamp++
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
    this.waiting = this.shown.some((level) => level !== NO_GROUND && level.width !== want)
  }

  /* The picture has no ground (a cloud deck): nothing is shown, and nothing is waited for. */
  rest(): void {
    this.key = ''
    this.shown = []
    this.before = null
    this.step = DISSOLVE_STEPS
    this.waiting = false
  }

  /* Everything at once, for a picture drawn a single time. */
  settle(look: ReliefLook, R: number): void {
    const want = groundWidthFor(R)
    for (const { surface } of look.sides) {
      if (surface !== null) {
        wholeGround(surface, want)
      }
    }
    this.key = look.sides.map((side) => (side.surface === null ? '-' : groundKey(side.surface))).join('|')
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
    this.stamp++
  }

  private best(look: ReliefLook, want: number): GroundLevel[] {
    return look.sides.map(({ surface }) => (surface === null ? NO_GROUND : readyGround(surface, want) ?? wholeGround(surface, Math.min(want, FIRST_WIDTH))))
  }
}
