import { ART_SCALE } from '../config'
import { Flag, Kind } from '../sim/bodies'
import { GAME_MASS_PER_SUN } from '../systems/star'

export const STAR_PORTRAIT_ART = 48
export const STAR_PORTRAIT_CSS = STAR_PORTRAIT_ART * ART_SCALE
const CENTER = STAR_PORTRAIT_ART / 2
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
const SUN_TEMP_K = 5772
const DIM = 0.3

export type StarPortraitKind = 'star' | 'giant' | 'white' | 'neutron' | 'black'

export interface StarLook {
  kind: StarPortraitKind
  tempK: number
  radius: number
}

export function starLook(kind: number, flags: number, mass: number): StarLook {
  if (kind === Kind.WhiteDwarf) {
    return { kind: 'white', tempK: 14000, radius: 3 }
  }
  if (kind === Kind.NeutronStar) {
    return { kind: 'neutron', tempK: 20000, radius: 1 }
  }
  if (kind === Kind.BlackHole) {
    return { kind: 'black', tempK: 0, radius: 6.5 }
  }
  const suns = Math.min(3, Math.max(0.1, mass / GAME_MASS_PER_SUN))
  if ((flags & Flag.Giant) !== 0) {
    return { kind: 'giant', tempK: 3700 + 300 * Math.log2(1 + suns), radius: 16 }
  }
  return { kind: 'star', tempK: Math.round(SUN_TEMP_K * Math.pow(suns, 0.57)), radius: 9 + 2 * Math.min(suns, 2) }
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

export function renderStar(look: StarLook, px: Uint8ClampedArray): void {
  px.fill(0)
  const base = blackbody(look.tempK)
  for (let y = 0; y < STAR_PORTRAIT_ART; y++) {
    for (let x = 0; x < STAR_PORTRAIT_ART; x++) {
      const dx = x + 0.5 - CENTER
      const dy = y + 0.5 - CENTER
      const d = Math.hypot(dx, dy)
      const i = (y * STAR_PORTRAIT_ART + x) * 4
      if (look.kind === 'star' || look.kind === 'giant') {
        const R = look.radius
        if (d < R) {
          const limb = Math.sqrt(1 - (d / R) * (d / R))
          const grain = speckle(x, y) > 0.84 ? 0.86 : 1
          const level = Math.floor((0.35 + 0.65 * Math.sqrt(limb)) * grain * 4 + bayer(x, y) * 0.9) / 4
          put(px, i, base.map((c) => c * level), 1)
        } else if (d < R + 5) {
          const halo = (1 - (d - R) / 5) ** 2 * DIM * 0.6
          put(px, i, base, halo * (bayer(x, y) > 0.5 ? 1 : 0.6))
        }
      } else if (look.kind === 'white') {
        if (d < look.radius) {
          put(px, i, base, 1)
        } else if (d < 9) {
          put(px, i, base, (1 - (d - look.radius) / (9 - look.radius)) ** 2 * DIM * 0.7)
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
      } else if (d < 6.5) {
        put(px, i, [6, 6, 10], 1)
      } else if (Math.abs(d - 7.6) < 0.6) {
        put(px, i, [255, 214, 150], 0.9 * (1 - Math.abs(d - 7.6) / 0.6))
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
    const key = `${look.kind}|${look.tempK}|${look.radius}`
    if (key === this.key) {
      return
    }
    this.key = key
    renderStar(look, this.image.data)
    this.ctx.putImageData(this.image, 0, 0)
  }
}
