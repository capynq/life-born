import { ART_SCALE } from '../config'
import { Flag, Kind } from '../sim/bodies'
import { GIANT_TEMP_K, limbDarkeningOf } from '../render/closeStarLook'
import { rampFor } from '../render/closeStar'
import { whiteDwarfTempK } from '../render/closeRemnant'
import { discTone } from '../render/closeHoleShade'
import { holeFeedBucket, renderHolePortrait } from '../render/holePortrait'
import { C, PALETTE_RGB } from '../render/palette'
import { colourSuns } from '../systems/star'
import { starTempK } from '../systems/spin'

export const STAR_PORTRAIT_ART = 48
export const STAR_PORTRAIT_CSS = STAR_PORTRAIT_ART * ART_SCALE
const CENTER = STAR_PORTRAIT_ART / 2
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
const DIM = 0.3
const SURFACE_LEVEL = 0.82
const WHITE_DWARF_LEVEL = 0.64
const ROGUE_RAMP = [C.abyss, C.deep, C.slate, C.steel] as const
const ROGUE_LEVEL = 0.7
const ROGUE_LIMB = 0.55
const ROGUE_RADIUS = 12

export type StarPortraitKind = 'star' | 'giant' | 'white' | 'neutron' | 'black' | 'rogue'

export interface StarLook {
  kind: StarPortraitKind
  tempK: number
  radius: number
  lambda?: number
}

const HOLE_PORTRAIT_QUIET_RADIUS = 8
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

export function renderStar(look: StarLook, px: Uint8ClampedArray): void {
  px.fill(0)
  if (look.kind === 'black') {
    renderHolePortrait(px, STAR_PORTRAIT_ART, look.radius, look.lambda ?? 0)
    return
  }
  const ramp = rampFor(look.tempK)
  const giant = look.kind === 'giant'
  const limbU = limbDarkeningOf(look.tempK, giant)
  for (let y = 0; y < STAR_PORTRAIT_ART; y++) {
    for (let x = 0; x < STAR_PORTRAIT_ART; x++) {
      const dx = x + 0.5 - CENTER
      const dy = y + 0.5 - CENTER
      const d = Math.hypot(dx, dy)
      const i = (y * STAR_PORTRAIT_ART + x) * 4
      if (look.kind === 'star' || look.kind === 'giant') {
        const R = look.radius
        if (d < R) {
          const mu = Math.sqrt(1 - (d / R) * (d / R))
          const grain = speckle(x, y) > 0.84 ? 0.86 : 1
          put(px, i, rampColour(ramp, (1 - limbU * (1 - mu)) * SURFACE_LEVEL * grain, x, y), 1)
        } else if (d < R + 5) {
          const halo = (1 - (d - R) / 5) ** 2 * DIM * 0.6
          put(px, i, paletteRgb(ramp[ramp.length - 2]), halo * (bayer(x, y) > 0.5 ? 1 : 0.6))
        }
      } else if (look.kind === 'white') {
        const edge = paletteRgb(ramp[ramp.length - 2])
        if (d < look.radius) {
          put(px, i, rampColour(ramp, SURFACE_LEVEL * WHITE_DWARF_LEVEL, x, y), 1)
        } else if (d < 9) {
          put(px, i, edge, (1 - (d - look.radius) / (9 - look.radius)) ** 2 * DIM * 0.7)
        }
      } else if (look.kind === 'rogue') {
        if (d < look.radius) {
          const mu = Math.sqrt(1 - (d / look.radius) ** 2)
          put(px, i, rampColour(ROGUE_RAMP, ROGUE_LEVEL * (1 - ROGUE_LIMB * (1 - mu)), x, y), 1)
        }
      } else if (look.kind === 'neutron') {
        if (d < 1.2) {
          put(px, i, [255, 255, 255], 1)
        }
        const along = Math.abs(dx * 0.6 - dy * 0.8)
        const beam = Math.abs(dx * 0.8 + dy * 0.6)
        if (along < 0.7 && beam < 16) {
          put(px, i, [170, 200, 255], (1 - beam / 16) * DIM)
        }
      }
    }
  }
}

export class StarPortrait {
  readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D
  private readonly image: ImageData
  private key = ''

  constructor() {
    this.canvas = document.createElement('canvas')
    this.canvas.width = STAR_PORTRAIT_ART
    this.canvas.height = STAR_PORTRAIT_ART
    this.canvas.className = 'star-portrait'
    this.canvas.setAttribute('role', 'img')
    this.canvas.setAttribute('aria-label', 'Star portrait')
    this.canvas.style.width = `${STAR_PORTRAIT_CSS}px`
    this.canvas.style.height = `${STAR_PORTRAIT_CSS}px`
    const ctx = this.canvas.getContext('2d')
    if (ctx === null) {
      throw new Error('2d canvas unavailable')
    }
    this.ctx = ctx
    this.image = ctx.createImageData(STAR_PORTRAIT_ART, STAR_PORTRAIT_ART)
  }

  show(look: StarLook): void {
    const key = `${look.kind}|${look.tempK}|${look.radius}|${look.kind === 'black' ? holeFeedBucket(look.lambda ?? 0) : ''}`
    if (key === this.key) {
      return
    }
    this.key = key
    renderStar(look, this.image.data)
    this.ctx.putImageData(this.image, 0, 0)
  }
}
