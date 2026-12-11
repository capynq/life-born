import { hash32 } from '../sim/rng'
import { CORE_WARM_FROM, CORE_WARM_TO, DISC_BLUE, DISC_BLUE_TO, FORM_LOOK, FORM_REACH, HAZE_KNOT, KNOT_SOFT, LIT_HAZE, HAZE_OLD, HAZE_YOUNG, RES_MAX, RES_MIN, RES_STEP, SPRITE_CACHE, TAIL_REACH } from './galaxyForm.constants'
import { formLightAt, formSpecOf, isDiscForm, knotAt, smooth, valueNoise, type FormClass, type FormLight } from './galaxyForm'

/* A form's fields at one resolution, face-on and unrotated, spanning [-reach, reach] disc radii: the tone on the light ramp (0 to cap), youth, knot strength and colour, and the haze colour. The angle, tilt, size and dither are applied when it is drawn, so one sprite serves every angle and the dither stays still on screen. */
export interface FormSprite {
  res: number
  reach: number
  tone: Float32Array
  young: Float32Array
  knot: Float32Array
  pink: Uint8Array
  haze: Float32Array
  pixels: number
  litU: number
  litW: number
  hazeTotal: [number, number, number]
}

export function resSteps(): number[] {
  const out: number[] = []
  for (let r = RES_MIN; r < RES_MAX; r *= RES_STEP) {
    out.push(Math.round(r))
  }
  out.push(RES_MAX)
  return out
}

const STEPS = resSteps()

/* The smallest sprite step at least `needed` pixels across (capped at the largest). */
export function resFor(needed: number): number {
  for (const s of STEPS) {
    if (s >= needed) {
      return s
    }
  }
  return RES_MAX
}

function blank(res: number, reach: number): FormSprite {
  const n = res * res
  return { res, reach, tone: new Float32Array(n), young: new Float32Array(n), knot: new Float32Array(n), pink: new Uint8Array(n), haze: new Float32Array(n * 3), pixels: n, litU: 0, litW: 0, hazeTotal: [0, 0, 0] }
}

/* The half extents, in disc radii along the sprite's two axes, of every cell that paints or hazes (the blit visits only that box), and the haze summed over the face-on plane in square disc radii. */
function measureLit(s: FormSprite): FormSprite {
  const res = s.res
  const px = (2 * s.reach) / res
  let u = 0
  let w = 0
  for (let y = 0; y < res; y++) {
    for (let x = 0; x < res; x++) {
      const o = y * res + x
      if (s.tone[o] > 0 || s.knot[o] > KNOT_SOFT || s.haze[o * 3] + s.haze[o * 3 + 1] + s.haze[o * 3 + 2] > LIT_HAZE) {
        u = Math.max(u, Math.abs((x + 0.5) * px - s.reach) + px)
        w = Math.max(w, Math.abs((y + 0.5) * px - s.reach) + px)
      }
    }
  }
  s.litU = Math.min(s.reach, u)
  s.litW = Math.min(s.reach, w)
  const cell = px * px
  for (let o = 0; o < res * res; o++) {
    s.hazeTotal[0] += s.haze[o * 3] * cell
    s.hazeTotal[1] += s.haze[o * 3 + 1] * cell
    s.hazeTotal[2] += s.haze[o * 3 + 2] * cell
  }
  return s
}

function toneOf(light: number): number {
  return light > FORM_LOOK.floor ? Math.pow(Math.min(1, light), FORM_LOOK.gamma) * FORM_LOOK.cap : 0
}

function putHaze(s: FormSprite, o: number, light: number, young: number, knot: number, pink: boolean): void {
  const l = Math.min(1.2, light)
  const kr = knot * HAZE_KNOT * (pink ? 0.8 : 0.5)
  const kg = knot * HAZE_KNOT * (pink ? 0.35 : 0.8)
  const kb = knot * HAZE_KNOT * (pink ? 0.75 : 1)
  s.haze[o * 3] = l * ((1 - young) * HAZE_OLD[0] + young * HAZE_YOUNG[0]) + kr
  s.haze[o * 3 + 1] = l * ((1 - young) * HAZE_OLD[1] + young * HAZE_YOUNG[1]) + kg
  s.haze[o * 3 + 2] = l * ((1 - young) * HAZE_OLD[2] + young * HAZE_YOUNG[2]) + kb
}

export function buildFormSprite(seed: number, cls: FormClass, res: number): FormSprite {
  const spec = formSpecOf(seed, cls)
  const s = blank(res, FORM_REACH)
  const px = (2 * FORM_REACH) / res
  const light: FormLight = { light: 0, young: 0, dust: 0 }
  const radiusPx = res / (2 * FORM_REACH)
  const disc = isDiscForm(cls)
  for (let k = 0; k < spec.knots.length; k++) {
    const knot = knotAt(spec, k)
    const sig = Math.max(0.45, knot.size * radiusPx)
    const kx = (knot.a + FORM_REACH) / px
    const ky = (knot.b + FORM_REACH) / px
    const reach = Math.ceil(sig * 2.5)
    for (let y = Math.floor(ky) - reach; y <= Math.floor(ky) + reach; y++) {
      for (let x = Math.floor(kx) - reach; x <= Math.floor(kx) + reach; x++) {
        if (x < 0 || y < 0 || x >= res || y >= res) {
          continue
        }
        const g = Math.exp(-((x + 0.5 - kx) ** 2 + (y + 0.5 - ky) ** 2) / (2 * sig * sig)) * FORM_LOOK.knot
        const o = y * res + x
        if (g > s.knot[o]) {
          s.knot[o] = g
          s.pink[o] = knot.pink ? 1 : 0
        }
      }
    }
  }
  for (let y = 0; y < res; y++) {
    const b = (y + 0.5) * px - FORM_REACH
    for (let x = 0; x < res; x++) {
      const a = (x + 0.5) * px - FORM_REACH
      const o = y * res + x
      formLightAt(spec, a, b, light)
      const lit = light.light * (1 - Math.min(0.9, light.dust))
      s.tone[o] = toneOf(lit)
      const rr = Math.hypot(a, b)
      const young = Math.max(light.young, disc ? DISC_BLUE * smooth(CORE_WARM_TO, DISC_BLUE_TO, rr) : 0) * smooth(CORE_WARM_FROM, CORE_WARM_TO, rr)
      s.young[o] = young
      putHaze(s, o, light.light * (1 - Math.min(0.9, light.dust * 1.4)), young, s.knot[o], s.pink[o] === 1)
    }
  }
  return measureLit(s)
}

/* The tidal tails of a merging form, in a frame where the partner lies along +x: a long counter-tail swept away from it and a short bridge toward it. */
export function buildTailSprite(seed: number, res: number): FormSprite {
  const s = blank(res, TAIL_REACH)
  const px = (2 * TAIL_REACH) / res
  const r = (i: number): number => hash32(seed, 300 + i) / 4294967296
  const hand = r(0) < 0.5 ? 1 : -1
  const curves = [
    { a0: Math.PI * 0.75 + r(1) * 0.4, sweep: 2.1, from: 0.35, grow: 1.15, bright: 0.3 },
    { a0: -0.5 + r(2) * 0.3, sweep: 0.9, from: 0.35, grow: 0.8, bright: 0.24 },
  ]
  const radiusPx = res / (2 * TAIL_REACH)
  const lum = new Float32Array(res * res)
  for (const c of curves) {
    const steps = Math.ceil(60 + res)
    for (let k = 0; k < steps; k++) {
      const t = k / steps
      const ang = c.a0 + hand * c.sweep * t
      const rad = c.from + c.grow * t
      const cx = (rad * Math.cos(ang) + TAIL_REACH) / px
      const cy = (rad * Math.sin(ang) * 0.75 + TAIL_REACH) / px
      const sig = Math.max(0.6, (0.03 + 0.05 * t) * radiusPx)
      const amp = c.bright * (1 - t) ** 1.2 * (0.5 + valueNoise(t * 9, c.a0, seed))
      const reach = Math.ceil(sig * 2)
      for (let y = Math.floor(cy) - reach; y <= Math.floor(cy) + reach; y++) {
        for (let x = Math.floor(cx) - reach; x <= Math.floor(cx) + reach; x++) {
          if (x < 0 || y < 0 || x >= res || y >= res) {
            continue
          }
          const g = Math.exp(-((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2) / (2 * sig * sig))
          const o = y * res + x
          lum[o] = Math.max(lum[o], amp * g)
          s.young[o] = Math.max(s.young[o], 0.8 * g)
        }
      }
    }
  }
  for (let o = 0; o < res * res; o++) {
    s.tone[o] = toneOf(lum[o])
    putHaze(s, o, lum[o], s.young[o], 0, false)
  }
  return measureLit(s)
}

/* Sprites by seed, class (or tails) and resolution, least recently used dropped past SPRITE_CACHE. */
export class FormSprites {
  private readonly cache = new Map<string, FormSprite>()
  built = 0

  peek(seed: number, cls: FormClass | 'tails', res: number): FormSprite | undefined {
    const key = `${seed}:${cls}:${res}`
    const hit = this.cache.get(key)
    if (hit !== undefined) {
      this.cache.delete(key)
      this.cache.set(key, hit)
    }
    return hit
  }

  build(seed: number, cls: FormClass | 'tails', res: number): FormSprite {
    const sprite = cls === 'tails' ? buildTailSprite(seed, res) : buildFormSprite(seed, cls, res)
    this.built += sprite.pixels
    this.cache.set(`${seed}:${cls}:${res}`, sprite)
    while (this.cache.size > SPRITE_CACHE) {
      const oldest = this.cache.keys().next().value
      if (oldest === undefined) {
        break
      }
      this.cache.delete(oldest)
    }
    return sprite
  }

  get size(): number {
    return this.cache.size
  }
}
