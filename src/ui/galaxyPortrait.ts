import type { Morphology } from '../galaxies/morphology'
import { C, PALETTE_RGB } from '../render/palette'
import { hash32 } from '../sim/rng'
import { artCanvas, PORTRAIT_ART } from './artUnit'

/* The galaxy card's portrait (LB-127): the galaxy as a picture in the frame every card portrait has, at the same art size. Its shape comes from the tracked morphology (an elliptical's smooth warm glow, a disc's bulge and thin disc, a spiral's two trailing arms, a bar, an irregular's clumps), seen at its axis ratio and turned to the position angle its member stars lie along; the member stars themselves are laid into the light where they sit, and each lights its own pixel. Dithered palette art kept below full brightness, so it reads as a picture and stays dim beside real bodies. It redraws only when its key changes (the galaxy, its type, its axis ratio, its size in coarse steps). */

export interface GalaxyLook {
  key: string
  seed: number
  morph: Morphology
  axisRatio: number
  /* Member stars as (dx, dy) pairs from the centre, in any length unit; read only when the key changes. */
  points(): Float64Array
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
const COOL = [C.abyss, C.deep, C.navy, C.indigo, C.slate, C.steel, C.haze, C.mist] as const
const WARM = [C.abyss, C.maroon, C.rust, C.ember, C.peach, C.starPale] as const
const COOL_STAR = C.mist
const WARM_STAR = C.starPale
const REACH = 0.4
const LEVEL = 0.9
const DUST = 0.3
const DUST_SIGMA = 1.6
const STARS_SHOWN = 48
const PITCH = 0.38
const CLUMPS = 6
/* Below this much light the dither would scatter a regular grid of lone dots over the frame; the picture ends there instead. */
const FLOOR = 0.07

interface Frame {
  cos: number
  sin: number
  q: number
  scale: number
}

/* The position angle and spread of the member stars: their second moments, the 75th-percentile distance as the frame's reach (a few far members do not shrink the picture). */
function frameOf(points: Float64Array, axisRatio: number): Frame {
  let xx = 0
  let yy = 0
  let xy = 0
  const n = points.length / 2
  const dist: number[] = []
  for (let k = 0; k < n; k++) {
    const x = points[2 * k]
    const y = points[2 * k + 1]
    xx += x * x
    yy += y * y
    xy += x * y
    dist.push(Math.hypot(x, y))
  }
  dist.sort((a, b) => a - b)
  const far = dist.length === 0 ? 1 : Math.max(1e-6, dist[Math.min(dist.length - 1, Math.floor(dist.length * 0.75))])
  const angle = 0.5 * Math.atan2(2 * xy, xx - yy)
  return { cos: Math.cos(angle), sin: Math.sin(angle), q: Math.min(1, Math.max(0.3, axisRatio)), scale: far }
}

function lightOf(morph: Morphology, a: number, b: number, seed: number): number {
  const r = Math.hypot(a, b)
  if (morph === 'ELLIPTICAL') {
    return 1.4 * Math.exp(-2.6 * Math.pow(r, 0.75))
  }
  if (morph === 'IRREGULAR') {
    let sum = 0.25 * Math.exp(-2.5 * r)
    for (let k = 0; k < CLUMPS; k++) {
      const h = hash32(seed, k)
      const cr = 0.55 * Math.sqrt((h & 0xffff) / 0x10000)
      const ct = ((h >>> 16) / 0x10000) * 2 * Math.PI
      const d2 = (a - cr * Math.cos(ct)) ** 2 + (b - cr * Math.sin(ct)) ** 2
      sum += 0.7 * Math.exp(-d2 / 0.018)
    }
    return sum
  }
  const bulge = 0.9 * Math.exp(-r / 0.08)
  let disc = 0.75 * Math.exp(-r / 0.3)
  if (morph === 'SPIRAL' || morph === 'BARRED SPIRAL') {
    const theta = Math.atan2(b, a)
    disc *= 0.3 + 1.1 * Math.max(0, Math.cos(2 * (theta - Math.log(r + 0.04) / Math.tan(PITCH)))) ** 2
  }
  const bar = morph === 'BARRED SPIRAL' ? 0.6 * Math.exp(-((a / 0.32) ** 2) - (b / 0.07) ** 2) : 0
  return bulge + disc + bar
}

/* The member stars blurred into a light map (a small Gaussian), normalised to its own peak. */
function dustOf(points: Float64Array, f: Frame, art: number, span: number): Float32Array {
  const raw = new Float32Array(art * art)
  const centre = art / 2
  const reach = Math.ceil(DUST_SIGMA * 2)
  const n = points.length / 2
  for (let k = 0; k < n; k++) {
    const px = centre + (points[2 * k] / f.scale) * span
    const py = centre + (points[2 * k + 1] / f.scale) * span
    for (let y = Math.max(0, Math.floor(py) - reach); y <= Math.min(art - 1, Math.floor(py) + reach); y++) {
      for (let x = Math.max(0, Math.floor(px) - reach); x <= Math.min(art - 1, Math.floor(px) + reach); x++) {
        raw[y * art + x] += Math.exp(-((x + 0.5 - px) ** 2 + (y + 0.5 - py) ** 2) / (2 * DUST_SIGMA * DUST_SIGMA))
      }
    }
  }
  let peak = 0
  for (const v of raw) {
    peak = Math.max(peak, v)
  }
  if (peak > 0) {
    for (let k = 0; k < raw.length; k++) {
      raw[k] /= peak
    }
  }
  return raw
}

function put(px: Uint8ClampedArray, o: number, colour: number): void {
  px[o * 4] = PALETTE_RGB[colour * 3]
  px[o * 4 + 1] = PALETTE_RGB[colour * 3 + 1]
  px[o * 4 + 2] = PALETTE_RGB[colour * 3 + 2]
  px[o * 4 + 3] = 255
}

export function renderGalaxy(look: GalaxyLook, points: Float64Array, px: Uint8ClampedArray, art: number): void {
  px.fill(0)
  const f = frameOf(points, look.axisRatio)
  const centre = art / 2
  const span = art * REACH
  const warm = look.morph === 'ELLIPTICAL'
  const ramp = warm ? WARM : COOL
  const dust = dustOf(points, f, art, span)
  for (let y = 0; y < art; y++) {
    for (let x = 0; x < art; x++) {
      const u = (x + 0.5 - centre) / span
      const v = (y + 0.5 - centre) / span
      const a = u * f.cos + v * f.sin
      const b = (v * f.cos - u * f.sin) / f.q
      const o = y * art + x
      const light = (1 - DUST) * lightOf(look.morph, a, b, look.seed) + DUST * dust[o]
      if (light < FLOOR) {
        continue
      }
      const level = Math.min(1, light) * LEVEL * (ramp.length - 1)
      const step = Math.floor(level)
      const index = level - step > (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 ? step + 1 : step
      if (index > 0) {
        put(px, o, ramp[Math.min(ramp.length - 1, index)])
      }
    }
  }
  const n = points.length / 2
  const every = Math.max(1, Math.floor(n / STARS_SHOWN))
  for (let k = 0; k < n; k += every) {
    const x = Math.floor(centre + (points[2 * k] / f.scale) * span)
    const y = Math.floor(centre + (points[2 * k + 1] / f.scale) * span)
    if (x >= 0 && x < art && y >= 0 && y < art) {
      put(px, y * art + x, warm ? WARM_STAR : COOL_STAR)
    }
  }
}

export class GalaxyPortrait {
  readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D | null
  private readonly image: ImageData | null
  private key = ''

  constructor() {
    this.canvas = document.createElement('canvas')
    this.canvas.className = 'galaxy-portrait'
    this.canvas.setAttribute('role', 'img')
    this.canvas.setAttribute('aria-label', 'Galaxy portrait')
    artCanvas(this.canvas, PORTRAIT_ART)
    this.ctx = this.canvas.getContext('2d')
    this.image = this.ctx?.createImageData(PORTRAIT_ART, PORTRAIT_ART) ?? null
  }

  /* Shown while a galaxy card has a look; redrawn only on a new key. */
  show(look: GalaxyLook | null): void {
    this.canvas.hidden = look === null
    if (look === null || look.key === this.key || this.ctx === null || this.image === null) {
      return
    }
    this.key = look.key
    renderGalaxy(look, look.points(), this.image.data, PORTRAIT_ART)
    this.ctx.putImageData(this.image, 0, 0)
  }
}
