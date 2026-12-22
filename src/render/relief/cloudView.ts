import type { SkyLook } from './cloudCut'
import { bakeWithin, groundWidthFor } from './bakeBudget'
import { CLOUD_FIRST, CLOUD_WIDEST, FORM_STEPS } from './cloud.constants'
import { CloudVeil } from './cloudVeil'
import { readyLevel, wholeLevel, type GroundLevel } from './groundBake'

export function cloudWidthFor(R: number): number {
  return Math.min(CLOUD_WIDEST, groundWidthFor(R))
}

/* The clouds a globe shows (LB-134). A world whose clouds are still to be made shows a clear sky, and they form in it over a few draws, as each finer level does after them. */
export class CloudView {
  shown: GroundLevel | null = null
  /* While a level forms over the one before it, or over a clear sky: how far it has come (0 to 1). */
  before: GroundLevel | null = null
  share = 1
  /* Both as they stand over the ground just now. */
  readonly veil = new CloudVeil()
  readonly oldVeil = new CloudVeil()
  stamp = 0
  pending = false
  private key = ''

  /* The first level comes before the ground's own finer ones: a sky without clouds is the greater lack. */
  first(sky: SkyLook | null, R: number): void {
    if (sky !== null) {
      bakeWithin(sky.bake, Math.min(CLOUD_FIRST, cloudWidthFor(R)))
    }
  }

  update(sky: SkyLook | null, R: number, bake: boolean): void {
    const want = cloudWidthFor(R)
    const key = sky?.bake.key ?? ''
    if (key !== this.key) {
      this.key = key
      this.show(sky === null ? null : readyLevel(key, want))
    }
    if (sky === null) {
      this.pending = false
      return
    }
    if (bake) {
      bakeWithin(sky.bake, want)
    }
    const best = readyLevel(key, want)
    if (this.share < 1) {
      this.share = Math.min(1, this.share + 1 / FORM_STEPS)
      this.before = this.share < 1 ? this.before : null
      this.stamp++
    } else if (best !== null && best !== this.shown && (best.width >= CLOUD_FIRST || best.width === want)) {
      this.before = this.shown
      this.shown = best
      this.share = 1 / FORM_STEPS
      this.stamp++
    }
    this.pending = this.share < 1 || this.shown?.width !== want
  }

  /* Everything at once, for a picture drawn a single time. */
  settle(sky: SkyLook | null, R: number): void {
    const level = sky === null ? null : wholeLevel(sky.bake, cloudWidthFor(R))
    this.key = sky?.bake.key ?? ''
    this.pending = false
    if (level !== this.shown || this.share < 1) {
      this.show(level)
    }
  }

  private show(level: GroundLevel | null): void {
    this.shown = level
    this.before = null
    this.share = 1
    this.stamp++
  }
}
