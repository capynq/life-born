import { BAYER4 } from './dither'
import { hash32 } from '../sim/rng'
import type { Framebuffer } from './framebuffer'
import { BELT, BLUE, DUST, EXTENT, GRAIN_OF, GRAINS, KNOT, NO_LIGHT, OLD_DEEP, OLD_PALE, SCATTER_BELOW, TAIL_TONE, TIDE, TILT, TONE, TONE_MOST, TONES } from './galaxyForm.constants'
import { mix, smooth, type GalaxySpec } from './galaxyShape'
import { CELL, type GalaxySprite, type TideSprite } from './galaxySprite'

/* A galaxy as pixels, kept while nothing about it moves by a pixel: the size, tilt and turn are put on its sprite once and the picture is then only copied, at whole pixels, so it does not shimmer as it drifts. */
export class Stamp {
  half = 0
  side = 0
  pixels = new Uint8Array(0)

  fit(half: number): void {
    this.half = half
    this.side = 2 * half
    const size = this.side * this.side
    if (this.pixels.length < size) {
      this.pixels = new Uint8Array(size)
    }
    this.pixels.fill(CLEAR, 0, size)
  }
}

/* The light gathered for the stamp being painted, shared by all of them. */
const field = { old: new Float32Array(0), young: new Float32Array(0), dust: new Float32Array(0), knot: new Float32Array(0), still: new Float32Array(0) }

function clearField(size: number): void {
  if (field.old.length < size) {
    field.old = new Float32Array(size)
    field.young = new Float32Array(size)
    field.dust = new Float32Array(size)
    field.knot = new Float32Array(size)
    field.still = new Float32Array(size)
    return
  }
  field.old.fill(0, 0, size)
  field.young.fill(0, 0, size)
  field.dust.fill(0, 0, size)
  field.knot.fill(0, 0, size)
  field.still.fill(0, 0, size)
}

export interface StampLayer {
  sprite: GalaxySprite
  spec: GalaxySpec
  /* Axis ratio and position angle as the galaxy lies on screen. */
  q: number
  angle: number
  weight: number
}

export interface StampLook {
  R: number
  turn: number
  alpha: number
}

const CLEAR = 255
const TONE_OF = Float32Array.from({ length: TONES + 1 }, (_, i) => Math.pow((i / TONES) * TONE_MOST, TONE.gamma))
const toneAt = (light: number): number => TONE_OF[light <= 0 ? 0 : light >= TONE_MOST ? TONES : ((light * TONES) / TONE_MOST) | 0]
/* The stars of a ball seen as grain: more or less light a pixel, fixed on the picture. */
const SCATTER = Float32Array.from({ length: GRAINS }, (_, i) => hash32(991, i) / 4294967296)
const GRAIN = SCATTER.map((v) => 2.2 * v * v - 0.75)

/* The axis ratio a disc shows at a size: a small mark is opened a little so that its arms read, and it opens again as its real stars arrive, because they lie nearly face-on. */
export function tiltAt(q: number, R: number): number {
  return mix(mix(Math.max(TILT.least, q), q, smooth(TILT.small[0], TILT.small[1], R)), Math.max(TILT.open, q), smooth(TILT.near[0], TILT.near[1], R))
}

export const bulgeTilt = (disc: boolean, q: number): number => (disc ? mix(q, 1, TILT.bulge) : q)

const grainAt = (x: number, y: number, seed: number): number => (x * 37 + y * 1013 + seed) & (GRAINS - 1)

function step(v: number, x: number, y: number, seam: number): number {
  const i = Math.floor(v)
  return (v - i - 1 + seam) / seam > BAYER4[(y & 3) * 4 + (x & 3)] ? i + 1 : i
}

export function paintStamp(stamp: Stamp, layers: readonly StampLayer[], look: StampLook): void {
  stamp.fit(Math.ceil(look.R * EXTENT) + 1)
  clearField(stamp.side * stamp.side)
  let life = 0
  let old = 0
  let ball = 0
  for (const layer of layers) {
    gather(stamp, layer, look)
    life += layer.weight * smooth(0.1, 0.2, 0.03 + 0.17 * layer.spec.life)
    old += layer.weight * layer.spec.shape.old
    ball += layer.weight * (1 - 0.8 * layer.spec.disc) * (1 - layer.spec.clump)
  }
  colour(stamp, look, life, old, ball, layers[0].spec.seed)
}

/* Lays one shape's light into the stamp's fields, tilted and turned. */
function gather(stamp: Stamp, layer: StampLayer, look: StampLook): void {
  const { sprite, spec, q, angle, weight } = layer
  const { n, cells } = sprite
  const { side, half } = stamp
  const { old, young, dust, knot, still } = field
  const disc = spec.disc > 0
  const qb = bulgeTilt(disc, q)
  const k = n / (2 * EXTENT * look.R)
  const ca = Math.cos(angle)
  const sa = Math.sin(angle)
  const ct = Math.cos(look.turn)
  const st = Math.sin(look.turn)
  const uq = 1 / (disc ? q : 1)
  const ax = (ca * ct - sa * uq * st) * k
  const ay = (sa * ct + ca * uq * st) * k
  const bx = (-ca * st - sa * uq * ct) * k
  const by = (-sa * st + ca * uq * ct) * k
  const mid = n / 2
  const rim = (mid - 0.5) * (mid - 0.5)
  const open = 1 - (disc ? q : 1)
  const near = spec.nearSide
  const belt = open > 0.45 ? (0.25 + 0.75 * spec.life) * open * 1.2 : 0
  const reach = Math.min(half, Math.ceil(look.R * EXTENT) + 1)
  for (let y = half - reach; y < half + reach; y++) {
    const dy = y + 0.5 - half
    const span = Math.min(half, Math.ceil(Math.sqrt(Math.max(0, (look.R * EXTENT) ** 2 - dy * dy))) + 1)
    for (let x = half - span; x < half + span; x++) {
      const dx = x + 0.5 - half
      const a = dx * ax + dy * ay
      const b = dx * bx + dy * by
      const at = a * a + b * b
      const u = (dx * ca + dy * sa) * k
      const v = ((dy * ca - dx * sa) * k) / qb
      let ball = 0
      if (u * u + v * v < rim) {
        ball = cells[(((v + mid) | 0) * n + ((u + mid) | 0)) * CELL + 4]
      }
      const p = y * side + x
      if (at >= rim) {
        if (ball > 0) {
          old[p] += ball * weight
          still[p] += ball * weight
        }
        continue
      }
      const o = (((b + mid) | 0) * n + ((a + mid) | 0)) * CELL
      const light = cells[o]
      const fresh = cells[o + 1]
      let lane = cells[o + 2]
      /* The near half of a tilted disc lies in front of the bulge and its dust crosses it; the far half shines through. */
      const front = v * near > 0
      lane *= front ? 1 + open : 1 - 0.75 * open
      if (front && belt > 0) {
        const z = (Math.sqrt(at) / (k * look.R) - BELT.at) / BELT.wide
        if (z > -2.5 && z < 2.5) {
          lane = Math.max(lane, belt * Math.exp(-z * z))
        }
      }
      const keep = 1 - Math.min(0.88, lane)
      old[p] += (light * keep + ball * (front ? keep : 1)) * weight
      young[p] += fresh * keep * weight
      dust[p] += lane * (light + fresh + ball * 0.6) * weight
      still[p] += ball * weight
      const speck = cells[o + 3] * weight
      if (Math.abs(speck) > Math.abs(knot[p])) {
        knot[p] = speck
      }
    }
  }
}

/* The fields as palette colours: flat steps of old or new light with a thin mixed seam between them, dust, and knots. A fading galaxy goes dark from its rim in. */
function colour(stamp: Stamp, look: StampLook, life: number, oldShare: number, ball: number, seed: number): void {
  const { side, half, pixels } = stamp
  const { old, young, dust, knot, still } = field
  const { R, alpha } = look
  const cut = (1 - alpha) * TONE.cut
  const knots = R > TONE.knotFrom
  const rimSeam = R > 26 ? TONE.rimSeam : TONE.seam
  const plain = 0.5 + 0.4 * life
  const grain = ball * smooth(8, 24, R)
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const p = y * side + x
      let light = old[p]
      const fresh = young[p]
      if (light + fresh < NO_LIGHT) {
        continue
      }
      if (grain > 0) {
        const away = Math.sqrt((x + 0.5 - half) ** 2 + (y + 0.5 - half) ** 2) / R
        if (away > 0.05) {
          light *= 1 + grain * GRAIN_OF.share * smooth(GRAIN_OF.from[0], GRAIN_OF.from[1], away) * (1 - smooth(GRAIN_OF.to[0], GRAIN_OF.to[1], away)) * GRAIN[grainAt(x - half, y - half, seed)]
        }
      }
      const lo = toneAt(light) * alpha - cut
      const ln = toneAt(fresh) * alpha - cut * 0.8
      const kn = Math.abs(knot[p]) * alpha
      if (knots && kn > TONE.knot) {
        pixels[p] = knot[p] < 0 ? (kn > TONE.knotHot ? KNOT.pinkHot : KNOT.pink) : kn > TONE.knotHot ? KNOT.blueHot : KNOT.blue
        continue
      }
      let c = -1
      if (lo * TONE.oldWins >= ln) {
        const v = lo * TONE.old
        /* The dim parts of a ball thin out as scattered stars do, not as a pattern with an end. */
        const i = v < SCATTER_BELOW && ball > 0.5 ? Math.floor(v + SCATTER[grainAt(x - half, y - half, seed)]) : step(v, x, y, v < 1 ? rimSeam : TONE.seam)
        if (i >= 1) {
          c = (oldShare > BAYER4[(y & 3) * 4 + ((x + 3) & 3)] ? OLD_DEEP : OLD_PALE)[Math.min(6, i)]
        }
      } else {
        const t = ln * TONE.blue
        const v = t < 3.2 ? t - 0.75 * (1 - smooth(1.2, 3.2, t)) : t
        const i = step(v, x, y, v < 2.2 ? 1 : TONE.seam)
        if (i >= 1) {
          c = BLUE[Math.min(7, i)]
        }
      }
      if (c < 0) {
        continue
      }
      const d = dust[p]
      if (d * alpha > 0.035 && still[p] < plain && d * alpha > 0.035 + 0.1 * BAYER4[((y + 2) & 3) * 4 + ((x + 1) & 3)]) {
        c = light > fresh ? (lo > 0.5 ? DUST.lit : DUST.old) : d > 0.12 ? DUST.old : DUST.faint
      }
      pixels[p] = c
    }
  }
}

/* The tails of a galaxy that meets another, in the colour of its gas or, once that has gone, of its old stars. */
export function paintTide(stamp: Stamp, sprite: TideSprite, look: StampLook, gas: boolean): void {
  stamp.fit(Math.ceil(look.R * TIDE.reach) + 1)
  const { side, half, pixels } = stamp
  const { n, light } = sprite
  const k = n / (2 * TIDE.reach * look.R)
  const ca = Math.cos(look.turn) * k
  const sa = Math.sin(look.turn) * k
  const ramp = gas ? BLUE : OLD_PALE
  for (let y = 0; y < side; y++) {
    const dy = y + 0.5 - half
    for (let x = 0; x < side; x++) {
      const dx = x + 0.5 - half
      const a = dx * ca + dy * sa + n / 2
      const b = dy * ca - dx * sa + n / 2
      if (a < 0 || b < 0 || a >= n || b >= n) {
        continue
      }
      const l = light[(b | 0) * n + (a | 0)] * look.alpha
      if (l < 0.02) {
        continue
      }
      const i = step(Math.pow(l, TAIL_TONE.gamma) * TAIL_TONE.steps, x, y, TONE.seam)
      if (i >= 1) {
        pixels[y * side + x] = ramp[Math.min(TAIL_TONE.brightest, i + (gas ? 1 : 0))]
      }
    }
  }
}

/* The inks a lit galaxy's paint is raised to, on this share of its pixels. */
export interface Raise {
  inks: Uint8Array
  share: number
}

/* Copies a stamp with its middle at a whole pixel. Returns the pixels written. */
export function layStamp(out: Pick<Framebuffer, 'pixels' | 'width' | 'height'>, stamp: Stamp, cx: number, cy: number, raise: Raise | null = null): number {
  const { side, half, pixels } = stamp
  const left = Math.round(cx) - half
  const top = Math.round(cy) - half
  const x0 = Math.max(0, -left)
  const x1 = Math.min(side, out.width - left)
  let written = 0
  for (let y = Math.max(0, -top); y < Math.min(side, out.height - top); y++) {
    const row = y * side
    const to = (top + y) * out.width + left
    for (let x = x0; x < x1; x++) {
      const c = pixels[row + x]
      if (c !== CLEAR) {
        out.pixels[to + x] = raise !== null && raise.share > BAYER4[(y & 3) * 4 + (x & 3)] ? raise.inks[c] : c
        written++
      }
    }
  }
  return written
}
