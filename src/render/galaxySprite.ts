import { EXTENT, POINTS, POINTS_BATCH, POINT_GATHER, POINT_SALT, POINT_TRIES, SPRITE_FINER, SPRITE_LEAST, SPRITE_MOST, SPRITE_STEP, SUPERSAMPLE, TIDE, TONE } from './galaxyForm.constants'
import { stillLight, smoothNoise, turningLight, type FieldLight } from './galaxyField'
import { mix, smooth, unit, type GalaxySpec } from './galaxyShape'

/* The numbers of one cell: old light, new light, dust, knots (pink ones negative) and the light that does not turn. */
export const CELL = 5
const TAU = 2 * Math.PI

/* A galaxy's fields at one size, face-on and unturned, spanning EXTENT radii each way: tilt, turn, size and colour are put on when it is drawn. */
export interface GalaxySprite {
  n: number
  cells: Float32Array
  points: GalaxyPoints
}

/* Points of the galaxy's own light, laid where its paint is: position in its plane, whether it is new, bulge or old light, and how bright. */
export interface GalaxyPoints {
  a: Float32Array
  b: Float32Array
  /* 0 old light, 1 new light, 2 the bulge or ball. */
  kind: Uint8Array
  tone: Float32Array
  count: number
}

/* A piece of work cut into slices: `step` does about as many samples as it is given and says how many it did. */
export interface BakeJob {
  done: boolean
  step(samples: number): number
}

export function spriteSizeFor(R: number, extent = EXTENT): number {
  const need = 2 * extent * R * SPRITE_FINER
  const steps = Math.max(0, Math.ceil(Math.log(need / SPRITE_LEAST) / Math.log(SPRITE_STEP)))
  return Math.min(SPRITE_MOST, Math.round(SPRITE_LEAST * SPRITE_STEP ** steps))
}

function pointsOf(size: number): GalaxyPoints {
  return { a: new Float32Array(size), b: new Float32Array(size), kind: new Uint8Array(size), tone: new Float32Array(size), count: 0 }
}

export class SpriteJob implements BakeJob {
  readonly sprite: GalaxySprite
  done = false
  private row = 0
  private point = 0
  private most = 0
  private readonly light: FieldLight = { old: 0, young: 0, dust: 0 }

  /* `points`: whether the sprite is big enough that its galaxy may hand over to its stars. */
  constructor(readonly spec: GalaxySpec, n: number, private readonly points: boolean) {
    this.sprite = { n, cells: new Float32Array(n * n * CELL), points: pointsOf(points ? POINTS : 0) }
    this.layKnots()
  }

  step(samples: number): number {
    const { n } = this.sprite
    const side = n < SPRITE_LEAST ? 1 : n <= SUPERSAMPLE.small ? 3 : n <= SUPERSAMPLE.fine ? 2 : 1
    let spent = 0
    while (this.row < n && spent < samples) {
      this.bakeRow(this.row++, side)
      spent += n * side * side
    }
    while (this.row >= n && this.points && this.point < POINTS && spent < samples) {
      this.layPoints(Math.min(POINTS, this.point + POINTS_BATCH))
      spent += POINTS_BATCH
    }
    this.done = this.row >= n && (!this.points || this.point >= POINTS)
    return spent
  }

  private bakeRow(y: number, side: number): void {
    const { spec, light } = this
    const { n, cells } = this.sprite
    const fine = smooth(10, 40, n / (2 * EXTENT * SPRITE_FINER))
    const share = 1 / (side * side)
    for (let x = 0; x < n; x++) {
      const o = (y * n + x) * CELL
      for (let j = 0; j < side; j++) {
        const b = (((y + (j + 0.5) / side) / n) * 2 - 1) * EXTENT
        for (let i = 0; i < side; i++) {
          const a = (((x + (i + 0.5) / side) / n) * 2 - 1) * EXTENT
          if (a * a + b * b > EXTENT * EXTENT) {
            continue
          }
          turningLight(spec, a, b, fine, light)
          cells[o] += light.old * share
          cells[o + 1] += light.young * share
          cells[o + 2] += light.dust * share
          cells[o + 4] += stillLight(spec, a, b) * share
        }
      }
      this.most = Math.max(this.most, weightOf(cells, o))
    }
  }

  private layKnots(): void {
    const { n, cells } = this.sprite
    const toCell = n / (2 * EXTENT)
    for (const knot of this.spec.knots) {
      const size = Math.max(0.5, knot.size * toCell)
      const kx = (knot.a + EXTENT) * toCell
      const ky = (knot.b + EXTENT) * toCell
      const reach = Math.ceil(size * 1.9)
      for (let y = Math.max(0, Math.floor(ky) - reach); y <= Math.min(n - 1, Math.floor(ky) + reach); y++) {
        for (let x = Math.max(0, Math.floor(kx) - reach); x <= Math.min(n - 1, Math.floor(kx) + reach); x++) {
          const g = knot.light * Math.exp(-((x + 0.5 - kx) ** 2 + (y + 0.5 - ky) ** 2) / (2 * size * size))
          const o = (y * n + x) * CELL + 3
          if (g > Math.abs(cells[o])) {
            cells[o] = knot.pink ? -g : g
          }
        }
      }
    }
  }

  /* Points fall where the paint is bright, each at its own fixed place, in an order that is also the order they go in. */
  private layPoints(until: number): void {
    const { n, cells, points } = this.sprite
    const seed = this.spec.seed ^ POINT_SALT
    for (; this.point < until; this.point++) {
      const base = this.point * (3 * POINT_TRIES + 1)
      for (let t = 0; t < POINT_TRIES; t++) {
        const r = Math.sqrt(unit(seed, base + 3 * t))
        const angle = unit(seed, base + 3 * t + 1) * TAU
        const a = r * Math.cos(angle)
        const b = r * Math.sin(angle)
        const o = (Math.floor(((b / EXTENT + 1) / 2) * n) * n + Math.floor(((a / EXTENT + 1) / 2) * n)) * CELL
        const weight = weightOf(cells, o)
        if (weight <= 0.02 || (weight / this.most) ** POINT_GATHER < unit(seed, base + 3 * t + 2)) {
          continue
        }
        const k = points.count++
        const pick = unit(seed, base + 3 * POINT_TRIES) * weight
        points.a[k] = a
        points.b[k] = b
        points.kind[k] = pick < toneOf(cells[o + 1]) ? 1 : pick < toneOf(cells[o + 1]) + toneOf(cells[o + 4]) ? 2 : 0
        points.tone[k] = Math.min(1, toneOf(cells[o] + cells[o + 1] + cells[o + 4]))
        break
      }
    }
  }
}

export function toneOf(light: number): number {
  return light <= 0 ? 0 : Math.pow(Math.min(1.25, light), TONE.gamma)
}

function weightOf(cells: Float32Array, o: number): number {
  const keep = 1 - Math.min(0.88, cells[o + 2])
  return toneOf(cells[o] * keep) + toneOf(cells[o + 1] * keep) + toneOf(cells[o + 4])
}

/* The tides of a galaxy that meets another, in a frame where the partner lies along +x, spanning TIDE.reach radii each way: a long tail flung away from it and a bridge toward it, thinning and breaking into knots. */
export interface TideSprite {
  n: number
  light: Float32Array
}

const TIDE_STEPS = 140

export class TideJob implements BakeJob {
  readonly sprite: TideSprite
  done = false
  private at = 0

  constructor(private readonly seed: number, private readonly hand: number, n: number) {
    this.sprite = { n, light: new Float32Array(n * n) }
  }

  step(samples: number): number {
    let spent = 0
    while (!this.done && spent < samples) {
      spent += this.lay(this.at++)
      this.done = this.at > 2 * TIDE_STEPS + 1
    }
    return spent
  }

  private lay(at: number): number {
    const { n, light } = this.sprite
    const { seed, hand } = this
    const tail = at <= TIDE_STEPS
    const curve = tail ? { from: Math.PI * 0.82, sweep: 1.75, long: 1.35, light: 1 } : { from: -0.55 * hand, sweep: 0.75, long: 1.25, light: 0.7 }
    const s = (tail ? at : at - TIDE_STEPS - 1) / TIDE_STEPS
    const r = 0.55 + curve.long * s
    const angle = curve.from - hand * curve.sweep * s
    const toCell = n / (2 * TIDE.reach)
    const x = (r * Math.cos(angle) + TIDE.reach) * toCell
    const y = (r * Math.sin(angle) * 0.85 + TIDE.reach) * toCell
    const wide = mix(0.1, 0.05, s) * (0.7 + 0.6 * smoothNoise(s * 11, curve.from, seed + 3)) * mix(1, 0.6, smooth(25, 80, toCell))
    const size = Math.max(0.6, wide * toCell)
    const bright = curve.light * (1 - s) ** 0.7 * (0.55 + 0.75 * smoothNoise(s * 16, 5 + curve.from, seed + 4))
    const reach = Math.ceil(size * 2)
    for (let py = Math.max(0, Math.floor(y) - reach); py <= Math.min(n - 1, Math.floor(y) + reach); py++) {
      for (let px = Math.max(0, Math.floor(x) - reach); px <= Math.min(n - 1, Math.floor(x) + reach); px++) {
        const g = bright * Math.exp(-((px + 0.5 - x) ** 2 + (py + 0.5 - y) ** 2) / (2 * size * size))
        light[py * n + px] = Math.max(light[py * n + px], g)
      }
    }
    return ((2 * reach + 1) * (2 * reach + 1)) >> 3
  }
}
