import { starTempK } from '../systems/spin'
import { bayer } from './dither'
import type { Framebuffer } from './framebuffer'
import { BALL_LIGHT, BALL_SWING, BLUE_BALL, BLUE_FROM_K, COOL_INKS, HOT_INKS } from './star.constants'

/* A ball of light: a hot middle, its own colour, a cooler rim. The tone moves between two inks by dither, so two masses never share one flat colour. */
export interface Ball {
  /* Along RAMP.star, 0 to 6. */
  pos: number
  blue: boolean
}

const CURVE_STEPS = 128

/* Hotter stars are heavier, so the line is one mass, found once. */
function blueFrom(): number {
  let lo = 1
  let hi = 1000
  for (let k = 0; k < 50; k++) {
    const mid = (lo + hi) / 2
    if (starTempK(mid) >= BLUE_FROM_K) {
      hi = mid
    } else {
      lo = mid
    }
  }
  return hi
}

let blueMass = 0

export function isBlue(mass: number): boolean {
  blueMass = blueMass === 0 ? blueFrom() : blueMass
  return mass >= blueMass
}

/* Where along its inks a ball stands, by the square of the distance from its middle over its radius squared. */
function curveOf(ball: Ball, small: boolean): Float32Array {
  const { pos, blue } = ball
  const { top, core, fall, limb, rim, drop } = BALL_LIGHT
  const rise = (pos < BALL_SWING.dullTo ? BALL_SWING.dull : pos < BALL_SWING.warmTo ? BALL_SWING.warm : BALL_SWING.bright) * (small ? BALL_SWING.small : 1)
  const sink = pos > BALL_SWING.paleFrom && !blue ? BALL_SWING.paleFall : 1
  return Float32Array.from({ length: CURVE_STEPS + 1 }, (_, k) => {
    const d = Math.sqrt(k / CURVE_STEPS)
    const f = d < core ? top : d < limb ? top - (d - core) * fall : rim - (d - limb) * drop
    const v = blue ? BLUE_BALL.mid + f * BLUE_BALL.gain - (pos - BLUE_BALL.from) * BLUE_BALL.shift : pos + 1 + f * (f > 0 ? rise : sink) * BALL_SWING.gain
    return Math.min((blue ? HOT_INKS : COOL_INKS).length - 1.001, Math.max(0, v))
  })
}

const curves = new Map<number, Float32Array>()

function curveFor(ball: Ball, small: boolean): Float32Array {
  const key = Math.round(ball.pos * 64) * 4 + (ball.blue ? 2 : 0) + (small ? 1 : 0)
  let curve = curves.get(key)
  if (curve === undefined) {
    curve = curveOf(ball, small)
    curves.set(key, curve)
  }
  return curve
}

/* Every pixel of a ball of radius r from its middle, between the bounds given. */
export function eachBallPixel(ball: Ball, r: number, x0: number, x1: number, y0: number, y1: number, put: (x: number, y: number, ink: number) => void): void {
  const curve = curveFor(ball, r < 2)
  const inks: readonly number[] = ball.blue ? HOT_INKS : COOL_INKS
  const rr = r * r
  const n = Math.ceil(r)
  for (let y = Math.max(-n, y0); y <= Math.min(n, y1); y++) {
    const half = Math.floor(Math.sqrt(Math.max(0, rr - y * y)))
    if (y * y > rr) {
      continue
    }
    for (let x = Math.max(-half, x0); x <= Math.min(half, x1); x++) {
      const v = curve[Math.floor(((x * x + y * y) / rr) * CURVE_STEPS)]
      const i = Math.floor(v)
      put(x, y, v - i > bayer(x, y) ? inks[i + 1] : inks[i])
    }
  }
}

/* The same ball flattened by its spin: `wide` times as wide as tall, leaning by `lean`. */
export function paintFlatBall(fb: Framebuffer, sx: number, sy: number, r: number, ball: Ball, wide: number, lean: number, dim = 1): void {
  const cx = Math.round(sx)
  const cy = Math.round(sy)
  const curve = curveFor(ball, r < 2)
  const inks: readonly number[] = ball.blue ? HOT_INKS : COOL_INKS
  const cos = Math.cos(lean) / wide
  const sin = Math.sin(lean) / wide
  const n = Math.ceil(r * wide)
  for (let y = Math.max(-n, -cy); y <= Math.min(n, fb.height - 1 - cy); y++) {
    for (let x = Math.max(-n, -cx); x <= Math.min(n, fb.width - 1 - cx); x++) {
      const out = ((x * cos + y * sin) ** 2 + ((y * cos - x * sin) * wide) ** 2) / (r * r)
      if (out <= 1 && (dim >= 1 || dim > bayer(cx + x, cy + y))) {
        const v = curve[Math.floor(out * CURVE_STEPS)]
        const i = Math.floor(v)
        fb.pixels[(cy + y) * fb.width + cx + x] = v - i > bayer(x, y) ? inks[i + 1] : inks[i]
      }
    }
  }
}

/* A ball too large to keep as a picture: a star past Z0 that is not the one looked at. */
export function paintBall(fb: Framebuffer, sx: number, sy: number, r: number, ball: Ball, dim = 1): void {
  const cx = Math.round(sx)
  const cy = Math.round(sy)
  const { pixels, width, height } = fb
  eachBallPixel(ball, r, -cx, width - 1 - cx, -cy, height - 1 - cy, (x, y, ink) => {
    if (dim >= 1 || dim > bayer(cx + x, cy + y)) {
      pixels[(cy + y) * width + cx + x] = ink
    }
  })
}
