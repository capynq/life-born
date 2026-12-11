import { Flag, Kind } from '../sim/bodies'
import { GIANT_TEMP_K, limbDarkeningOf } from '../render/closeStarLook'
import { rampFor } from '../render/closeStar'
import { whiteDwarfTempK } from '../render/closeRemnant'
import { discTone } from '../render/closeHoleShade'
import { holeFeedBucket, renderHolePortrait } from '../render/holePortrait'
import { C, PALETTE_RGB } from '../render/palette'
import { colourSuns } from '../systems/star'
import { starTempK } from '../systems/spin'
import { artCanvas, PORTRAIT_ART } from './artUnit'
import { renderCometPortrait } from './cometPortrait'
import type { CometLook } from '../render/cometBody'

export const STAR_PORTRAIT_ART = 48
/* The info card's portrait (LB-127): the same look at more art pixels, every length scaled from the 48-pixel frame. */
export const CARD_STAR_ART = PORTRAIT_ART
const GRANULE = 4
const GRANULE_DEPTH = 0.16
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
const DIM = 0.3
const SURFACE_LEVEL = 0.82
const WHITE_DWARF_LEVEL = 0.64
const ROGUE_RAMP = [C.abyss, C.deep, C.slate, C.steel] as const
const ROGUE_LEVEL = 0.7
const ROGUE_LIMB = 0.55
const ROGUE_RADIUS = 12

export type StarPortraitKind = 'star' | 'giant' | 'white' | 'neutron' | 'black' | 'rogue' | 'comet'

export interface StarLook {
  kind: StarPortraitKind
  tempK: number
  radius: number
  lambda?: number
  /* A binary's companion (LB-127), drawn beside this star in the same frame at its own size and colour; `close` for a pair in one shared envelope, drawn touching. */
  pair?: { look: StarLook; close: boolean }
  /* A comet's card picture (LB-129): drawn by drawCometBody, not by this file. */
  comet?: CometLook & { key: number }
}

/* The gap between a pair's two stars and the frame's margin, in art pixels of the 48-pixel frame. */
const PAIR_GAP = 3
const PAIR_MARGIN = 3
const PAIR_TILT = 0.3

const HOLE_PORTRAIT_QUIET_RADIUS = 9
const HOLE_PORTRAIT_FEEDING_RADIUS = 5

/* The look of a body's card portrait (a hole's is drawn by the hole renderer, smaller while its disc is lit so the disc fits the frame), from the same temperature and colour ramp its close-up uses: a star's map-dot temperature (a giant's fixed 3,500 K), a white dwarf's cooling by age, a rogue planet's cold night-side globe. */
export function starLook(kind: number, flags: number, mass: number, age = 0, lambda = 0): StarLook {
  if (kind === Kind.Planet) {
    return { kind: 'rogue', tempK: 0, radius: ROGUE_RADIUS }
  }
  if (kind === Kind.WhiteDwarf) {
    return { kind: 'white', tempK: Math.round(whiteDwarfTempK(age)), radius: 3 }
  }
  if (kind === Kind.NeutronStar) {
    return { kind: 'neutron', tempK: 20000, radius: 1 }
  }
  if (kind === Kind.BlackHole) {
    return { kind: 'black', tempK: 0, radius: discTone(lambda).on ? HOLE_PORTRAIT_FEEDING_RADIUS : HOLE_PORTRAIT_QUIET_RADIUS, lambda }
  }
  const suns = colourSuns(mass)
  if ((flags & Flag.Giant) !== 0) {
    return { kind: 'giant', tempK: GIANT_TEMP_K, radius: 16 }
  }
  return { kind: 'star', tempK: Math.round(starTempK(mass)), radius: 9 + 2 * Math.min(suns, 2) }
}

export function blackbody(tempK: number): [number, number, number] {
  const t = tempK / 100
  const r = t <= 66 ? 255 : 329.7 * Math.pow(t - 60, -0.133)
  const g = t <= 66 ? 99.47 * Math.log(t) - 161.1 : 288.1 * Math.pow(t - 60, -0.0755)
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5 * Math.log(t - 10) - 305
  return [r, g, b].map((c) => Math.min(255, Math.max(0, Math.round(c)))) as [number, number, number]
}

function bayer(x: number, y: number): number {
  return (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16
}

function speckle(x: number, y: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

function put(px: Uint8ClampedArray, i: number, rgb: readonly number[], alpha: number): void {
  const a = Math.min(1, Math.max(0, alpha))
  const prior = px[i + 3] / 255
  const out = a + prior * (1 - a)
  if (out <= 0) {
    return
  }
  for (let c = 0; c < 3; c++) {
    px[i + c] = Math.round((rgb[c] * a + px[i + c] * prior * (1 - a)) / out)
  }
  px[i + 3] = Math.round(out * 255)
}

function paletteRgb(index: number): readonly number[] {
  return [PALETTE_RGB[index * 3], PALETTE_RGB[index * 3 + 1], PALETTE_RGB[index * 3 + 2]]
}

function rampColour(ramp: readonly number[], level: number, x: number, y: number): readonly number[] {
  const last = ramp.length - 1
  const s = Math.min(1, Math.max(0, level)) * last
  const i = Math.floor(s)
  return paletteRgb(i >= last ? ramp[last] : s - i > bayer(x, y) ? ramp[i + 1] : ramp[i])
}

/* Smooth cell noise in 0..1 over GRANULE-pixel cells: the granulation that a larger portrait has the pixels to show. */
function granule(x: number, y: number): number {
  const gx = x / GRANULE
  const gy = y / GRANULE
  const x0 = Math.floor(gx)
  const y0 = Math.floor(gy)
  const fx = gx - x0
  const fy = gy - y0
  const sx = fx * fx * (3 - 2 * fx)
  const sy = fy * fy * (3 - 2 * fy)
  const top = speckle(x0, y0) + (speckle(x0 + 1, y0) - speckle(x0, y0)) * sx
  const bottom = speckle(x0, y0 + 1) + (speckle(x0 + 1, y0 + 1) - speckle(x0, y0 + 1)) * sx
  return top + (bottom - top) * sy
}

/* `art` is the frame's size in pixels; lengths in the look are for a 48-pixel frame and scale with it. A frame larger than 48 adds the granulation and the dwarf's limb, which 48 pixels cannot hold. A binary draws both stars side by side on a slight tilt, the pair shrunk together when it would not fit. */
export function renderStar(look: StarLook, px: Uint8ClampedArray, art: number = STAR_PORTRAIT_ART): void {
  px.fill(0)
  if (look.kind === 'comet' && look.comet !== undefined) {
    renderCometPortrait(look.comet, px, art)
    return
  }
  const k = art / STAR_PORTRAIT_ART
  const centre = art / 2
  if (look.kind === 'black') {
    renderHolePortrait(px, art, k === 1 ? look.radius : Math.floor(look.radius * k), look.lambda ?? 0)
    return
  }
  const pair = look.pair
  if (pair === undefined) {
    paintBody(look, px, art, centre, centre, look.radius * k, k)
    return
  }
  const rA = look.radius
  const rB = pair.look.radius
  const between = rA + rB + (pair.close ? -0.5 * Math.min(rA, rB) : PAIR_GAP)
  const s = k * Math.min(1, (STAR_PORTRAIT_ART - 2 * PAIR_MARGIN) / (between + rA + rB))
  const offA = ((between + rB - rA) / 2) * s
  const offB = between * s - offA
  const ux = Math.cos(PAIR_TILT)
  const uy = -Math.sin(PAIR_TILT)
  paintBody(pair.look, px, art, centre + ux * offB, centre + uy * offB, rB * s, s)
  paintBody(look, px, art, centre - ux * offA, centre - uy * offA, rA * s, s)
}

function paintBody(look: StarLook, px: Uint8ClampedArray, art: number, cx: number, cy: number, radius: number, k: number): void {
  const fine = k > 1
  const ramp = rampFor(look.tempK)
  const giant = look.kind === 'giant'
  const limbU = limbDarkeningOf(look.tempK, giant)
  for (let y = 0; y < art; y++) {
    for (let x = 0; x < art; x++) {
      const dx = x + 0.5 - cx
      const dy = y + 0.5 - cy
      const d = Math.hypot(dx, dy)
      const i = (y * art + x) * 4
      if (look.kind === 'star' || look.kind === 'giant') {
        const R = radius
        if (d < R) {
          const mu = Math.sqrt(1 - (d / R) * (d / R))
          const grain = speckle(x, y) > 0.84 ? 0.86 : 1
          const cells = fine ? 1 - GRANULE_DEPTH * (granule(x, y) - 0.5) * (giant ? 2 : 1) : 1
          put(px, i, rampColour(ramp, (1 - limbU * (1 - mu)) * SURFACE_LEVEL * grain * cells, x, y), 1)
        } else if (d < R + 5 * k) {
          const halo = (1 - (d - R) / (5 * k)) ** 2 * DIM * 0.6
          put(px, i, paletteRgb(ramp[ramp.length - 2]), halo * (bayer(x, y) > 0.5 ? 1 : 0.6))
        }
      } else if (look.kind === 'white') {
        const edge = paletteRgb(ramp[ramp.length - 2])
        if (d < radius) {
          const limb = fine ? 1 - 0.25 * (d / radius) ** 2 : 1
          put(px, i, rampColour(ramp, SURFACE_LEVEL * WHITE_DWARF_LEVEL * limb, x, y), 1)
        } else if (d < 9 * k) {
          put(px, i, edge, (1 - (d - radius) / (9 * k - radius)) ** 2 * DIM * 0.7)
        }
      } else if (look.kind === 'rogue') {
        if (d < radius) {
          const mu = Math.sqrt(1 - (d / radius) ** 2)
          const cells = fine ? 1 - GRANULE_DEPTH * (granule(x * 0.7, y * 0.7) - 0.5) * 2 : 1
          put(px, i, rampColour(ROGUE_RAMP, ROGUE_LEVEL * (1 - ROGUE_LIMB * (1 - mu)) * cells, x, y), 1)
        }
      } else if (look.kind === 'neutron') {
        if (d < 1.2 * k) {
          put(px, i, [255, 255, 255], 1)
        }
        const along = Math.abs(dx * 0.6 - dy * 0.8)
        const beam = Math.abs(dx * 0.8 + dy * 0.6)
        if (along < 0.7 * k && beam < 16 * k) {
          put(px, i, [170, 200, 255], (1 - beam / (16 * k)) * DIM)
        }
      }
    }
  }
}

export class StarPortrait {
  readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D
  private readonly image: ImageData
  private readonly art: number
  private key = ''

  /* `art` is the frame's size in art pixels, shown at the HUD's unit: the card's portrait, or a smaller picture (the Saved list's). */
  constructor(art: number = CARD_STAR_ART) {
    this.art = art
    this.canvas = document.createElement('canvas')
    this.canvas.className = 'star-portrait'
    this.canvas.setAttribute('role', 'img')
    this.canvas.setAttribute('aria-label', 'Star portrait')
    artCanvas(this.canvas, this.art)
    const ctx = this.canvas.getContext('2d')
    if (ctx === null) {
      throw new Error('2d canvas unavailable')
    }
    this.ctx = ctx
    this.image = ctx.createImageData(this.art, this.art)
  }

  show(look: StarLook): void {
    const pair = look.pair === undefined ? '' : `${look.pair.look.kind}|${look.pair.look.tempK}|${look.pair.look.radius}|${look.pair.close ? 1 : 0}`
    const key = `${look.kind}|${look.tempK}|${look.radius}|${look.kind === 'black' ? holeFeedBucket(look.lambda ?? 0) : ''}|${pair}|${look.comet === undefined ? '' : `${look.comet.key}|${Math.round(look.comet.tailX * 8)}|${Math.round(look.comet.tailY * 8)}|${Math.round(Math.log2(look.comet.rAU + 1) * 8)}`}`
    if (key === this.key) {
      return
    }
    this.key = key
    renderStar(look, this.image.data, this.art)
    this.ctx.putImageData(this.image, 0, 0)
  }
}
