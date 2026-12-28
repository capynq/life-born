import { BAYER, clamp, TAU, turnTo, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { BEAM } from './look.constants'
import type { Plate } from './plate'

export interface Lamp {
  x: number
  y: number
  /* How far before the wall it hangs. */
  z: number
  r: number
  c: RGB
  a: number
}

/* So many powers are taken in one step. */
const AT_ONCE = 12000
/* How much of a lamp's light is left so far from it, by the square of that way: both stand on whole cells, and a power for each cell is dear. */
const FALLS = new Map<number, Float64Array>()

function fallOf(r: number): Float64Array {
  let left = FALLS.get(r)
  if (left === undefined) {
    left = new Float64Array(Math.ceil(r * r))
    fades(left, r, 0, left.length)
    FALLS.set(r, left)
  }
  return left
}

function fades(left: Float64Array, r: number, from: number, to: number): void {
  for (let k = from; k < to; k++) {
    left[k] = (1 - Math.sqrt(k) / r) ** 1.6
  }
}

/* The same worked out in steps before a lamp first shines. */
export function* learns(r: number): Generator<void> {
  if (FALLS.has(r)) {
    return
  }
  const left = new Float64Array(Math.ceil(r * r))
  for (let k = 0; k < left.length; k += AT_ONCE) {
    fades(left, r, k, Math.min(left.length, k + AT_ONCE))
    yield
  }
  FALLS.set(r, left)
}

/* Whether any of a lamp's light can come to a piece. */
export const falls = ({ box: { left, top, w, h } }: Plate, { x, y, r }: Lamp): boolean => x + r >= left && y + r >= top && x - r < left + w && y - r < top + h

/* A lamp's light on what is there, in dithered steps: what leans toward it takes it up. `share` tells how much of it goes a way, `seen` is told of each cell it falls on. */
export function shine(s: Screen, p: Plate, X: number, Y: number, l: Lamp, share: ((dx: number, dy: number, d: number) => number) | null = null, seen: Uint8Array | null = null): void {
  /* All of it is read once, before the first cell: lamps of many makes come here, and to ask each for its parts at every cell is dear. */
  const { px, w: wide, h: high } = s
  const { z, r, a } = l
  const [red, green, blue] = l.c
  const { there, ink, lean } = p
  const { left: LEFT, top: TOP, w: W, h: H } = p.box
  const lx = Math.floor(l.x)
  const ly = Math.floor(l.y)
  const left = fallOf(r)
  for (let y = Math.max(TOP, ly - r, -Y); y <= Math.min(TOP + H - 1, ly + r, high - 1 - Y); y++) {
    for (let x = Math.max(LEFT, lx - r, -X); x <= Math.min(LEFT + W - 1, lx + r, wide - 1 - X); x++) {
      const o = (y - TOP) * W + x - LEFT
      const dx = x - lx
      const dy = y - ly
      const d2 = dx * dx + dy * dy
      if (there[o] === 0 || d2 >= left.length) {
        continue
      }
      const goes = share === null ? 1 : share(dx, dy, Math.sqrt(d2))
      if (goes <= 0) {
        continue
      }
      const far = Math.sqrt(d2 + z * z)
      const toward = (-dx * lean[o * 3] - dy * lean[o * 3 + 1] + z * lean[o * 3 + 2]) / (127 * far)
      const k = clamp(toward * 1.25) * left[d2] * a * goes
      const q = Math.floor(k * 8 + BAYER[(y & 3) * 4 + (x & 3)] * 0.9) / 8
      if (q > 0) {
        if (seen !== null) {
          seen[o] = 1
        }
        const t = ((Y + y) * wide + X + x) * 4
        px[t] += (ink[o * 3] * red * q) / 255
        px[t + 1] += (ink[o * 3 + 1] * green * q) / 255
        px[t + 2] += (ink[o * 3 + 2] * blue * q) / 255
      }
    }
  }
}

/* The way to each cell about a lamp, as a number of a ray: looked up, for a root and an arc a cell are dear. */
const WIDE = BEAM.r * 2 + 1
const PER = BEAM.fine / BEAM.rays
const WAYS = Uint16Array.from({ length: WIDE * WIDE }, (_, k) => {
  const a = Math.atan2(Math.floor(k / WIDE) - BEAM.r, (k % WIDE) - BEAM.r)
  return Math.floor((a / TAU + 1) * BEAM.fine) % BEAM.fine
})

/* Where each ray goes, one step of a cell: over, then down. */
const RAYS = Float64Array.from({ length: BEAM.rays * 2 }, (_, k) => (k % 2 === 0 ? Math.cos : Math.sin)(((k >> 1) / BEAM.rays) * TAU))

/* How wide a lamp's light is and how soft its edge, how far it is asked for, and how near to it all is lit round about. */
export interface Cone { r: number; half: number; soft: number; near: number }

/* How far the light of a helmet goes each way round before something stops it. Its lamp stands on a whole cell. */
export class Beam {
  private readonly far = new Float32Array(BEAM.rays)
  private readonly cone = new Float32Array(BEAM.fine)
  /* Where it was cast from: walls stand still, so from there it goes as far again. */
  private from = { x: NaN, y: NaN }

  constructor(private readonly of: Cone = BEAM) {}

  cast(x: number, y: number, stops: (x: number, y: number) => boolean): void {
    if (x === this.from.x && y === this.from.y) {
      return
    }
    this.from = { x, y }
    for (let k = 0; k < BEAM.rays; k++) {
      const c = RAYS[k * 2]
      const n = RAYS[k * 2 + 1]
      let d = 0
      while (d < this.of.r && !stops(x + c * d, y + n * d)) {
        d += 2
      }
      this.far[k] = d + 4
    }
  }

  /* What stops it is another now. */
  forget(): void {
    this.from.x = NaN
  }

  /* The lamp looks along `way`. */
  toward(way: number): void {
    const { cone, of: { half, soft } } = this
    const [fine, mid] = [BEAM.fine, Math.round((way / TAU) * BEAM.fine)]
    const wide = Math.min(fine >> 1, Math.ceil(((half + soft) / TAU) * fine) + 1)
    cone.fill(0)
    for (let j = mid - wide; j <= mid + wide; j++) {
      const k = ((j % fine) + fine) % fine
      cone[k] = clamp((half + soft - Math.abs(turnTo(way, (k / fine) * TAU))) / soft)
    }
  }

  /* How much of it goes to a place so far from the lamp. */
  readonly share = (dx: number, dy: number, d: number): number => {
    const k = WAYS[(dy + BEAM.r) * WIDE + dx + BEAM.r]
    if (d > this.far[(k / PER) | 0]) {
      return 0
    }
    return Math.max(this.cone[k], 0.55 * clamp(1 - d / this.of.near))
  }
}
