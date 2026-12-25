import { NECK_DARK, PROFILE_STEPS } from './touching.constants'
import type { TouchBody } from './touchingShape'

/* The outline of two balls that run into one, by the way `s` along the line from A's middle to B's: round about that line the body is a turned one, so this says all of it. */

const TRIES = 24

export class TouchProfile {
  /* The square of the distance of the skin from A's middle, and how fast that grows with `s`. */
  readonly far = new Float64Array(PROFILE_STEPS + 1)
  readonly rise = new Float64Array(PROFILE_STEPS + 1)
  /* The way the skin faces there: along the line, and outward per pixel from it. */
  readonly along = new Float64Array(PROFILE_STEPS + 1)
  readonly outward = new Float64Array(PROFILE_STEPS + 1)
  /* One over the distance from each middle; whose skin it is, 0 for A to 1 for B; how much darker. */
  readonly nearA = new Float64Array(PROFILE_STEPS + 1)
  readonly nearB = new Float64Array(PROFILE_STEPS + 1)
  readonly half = new Float64Array(PROFILE_STEPS + 1)
  readonly dark = new Float64Array(PROFILE_STEPS + 1)
  /* Up to `pureA` the skin is A's own ball, from `pureB` on B's. */
  pureA = 0
  pureB = 0
  private from = 0
  private perPx = 1
  private key = ''

  /* The place of `s` in the tables. */
  at(s: number): number {
    const i = (s - this.from) * this.perPx
    return i <= 0 ? 0 : i >= PROFILE_STEPS ? PROFILE_STEPS : (i + 0.5) | 0
  }

  prepare({ ra, rb, d, neck }: Pick<TouchBody, 'ra' | 'rb' | 'd' | 'neck'>): void {
    /* The turn alone moves the lengths by no more than their last digits. */
    const key = `${ra.toFixed(3)}|${rb.toFixed(3)}|${d.toFixed(3)}|${neck.toFixed(3)}`
    if (key === this.key) {
      return
    }
    this.key = key
    this.from = -ra
    this.perPx = PROFILE_STEPS / (ra + d + rb)
    this.pureA = Math.min(ra, (ra * ra + d * d - (rb + neck) ** 2) / (2 * d))
    this.pureB = Math.max(d - rb, d - (rb * rb + d * d - (ra + neck) ** 2) / (2 * d))
    const seam = Math.min(d, Math.max(0, (ra * ra - rb * rb + d * d) / (2 * d)))
    for (let i = 0; i <= PROFILE_STEPS; i++) {
      this.fill(i, this.from + i / this.perPx, seam, ra, rb, d, neck)
    }
  }

  private fill(i: number, s: number, seam: number, ra: number, rb: number, d: number, neck: number): void {
    const [a2, b2] = [ra * ra - s * s, rb * rb - (s - d) ** 2]
    let out = Math.sqrt(Math.max(0, a2, b2))
    if (s > this.pureA && s < this.pureB) {
      let to = Math.max(out, Math.min(ra, rb)) + neck
      for (let k = 0; k < TRIES; k++) {
        const mid = (out + to) / 2
        if (skinGap(s, mid, ra, rb, d, neck) < 0) {
          out = mid
        } else {
          to = mid
        }
      }
    }
    const [da, db] = [Math.hypot(s, out), Math.hypot(s - d, out)]
    const h = shareB(da - ra, db - rb, neck)
    const [wa, wb] = [(1 - h) / Math.max(1e-6, da), h / Math.max(1e-6, db)]
    const [along, outward] = [s * wa + (s - d) * wb, wa + wb]
    const long = Math.max(1e-6, Math.hypot(along, outward * out))
    this.far[i] = s * s + out * out
    this.rise[i] = 2 * s - (2 * along) / Math.max(1e-6, outward)
    this.along[i] = along / long
    this.outward[i] = outward / long
    this.nearA[i] = 1 / Math.max(1e-6, da)
    this.nearB[i] = 1 / Math.max(1e-6, db)
    this.half[i] = h
    const way = s <= seam ? s / Math.max(1e-6, seam) : (d - s) / Math.max(1e-6, d - seam)
    const t = Math.min(1, Math.max(0, (way - NECK_DARK.from) / (1 - NECK_DARK.from)))
    this.dark[i] = neck > 0 ? NECK_DARK.by * t * t * (3 - 2 * t) : 0
  }
}

/* How much of the skin at two distances from the balls is B's. */
export function shareB(a: number, b: number, neck: number): number {
  return neck > 0 ? Math.min(1, Math.max(0, 0.5 + (0.5 * (a - b)) / neck)) : a > b ? 1 : 0
}

/* The nearer of two distances, with the corner between them drawn smooth. */
function smoothNearer(a: number, b: number, neck: number): number {
  const h = shareB(a, b, neck)
  return a + (b - a) * h - neck * h * (1 - h)
}

function skinGap(s: number, out: number, ra: number, rb: number, d: number, neck: number): number {
  return smoothNearer(Math.hypot(s, out) - ra, Math.hypot(s - d, out) - rb, neck)
}
