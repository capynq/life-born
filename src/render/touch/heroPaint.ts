import { BAYER4 } from '../dither'
import type { Framebuffer } from '../framebuffer'
import { C } from '../palette'
import { CHARGE, GLOW, LIGHT } from './hero.constants'
import { clothe, tone } from './heroCloth'
import { heroBody, type Limb, type Limbs } from './heroBody'

export interface HeroPose extends Omit<Limbs, 'toX' | 'toY'> {
  /* The middle of him on the picture, his height and how he leans. */
  x: number
  y: number
  size: number
  lean: number
  /* Where he stretches his hand, and the cold light with its strength. */
  toX: number
  toY: number
  lightX: number
  lightY: number
  cold: number
  /* Which way the fire of the disc lies and how strong it is; how much of the stars' light there is. */
  fireX: number
  fireY: number
  fire: number
  star: number
  /* 0 to 1: the light that runs up his arm. */
  charge: number
}

const NONE = 255
/* So far from his middle nothing of him reaches, in his heights. */
const REACH = 0.72
/* The place that is being painted: which way it faces, and its cell. */
const face = { nx: 0, ny: 0, nz: 0, o: 0 }
const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v)
const unit = (v: readonly number[]): number[] => v.map((x) => x / Math.hypot(...v))
const [WX, WY, WZ] = unit(LIGHT.frontWay)

/* The little astronaut from near, painted anew each frame out of round limbs, in palette inks and on a sheet of his own. */
export class HeroPaint {
  /* The sheet's corner on the picture and its side; an ink a cell, or 255 where he is not. */
  left = 0
  top = 0
  side = 0
  ink = new Uint8Array(0)
  glow = new Float32Array(0)
  /* His fingertip and the root of his line on the picture. */
  tipX = 0
  tipY = 0
  packX = 0
  packY = 0
  private near = new Float32Array(0)

  paint(p: HeroPose): void {
    const c = Math.cos(p.lean)
    const s = Math.sin(p.lean)
    const x0 = Math.round(p.x)
    const y0 = Math.round(p.y)
    const half = Math.ceil(p.size * REACH) + 2
    const side = half * 2
    if (this.ink.length < side * side) {
      this.ink = new Uint8Array(side * side)
      this.glow = new Float32Array(side * side)
      this.near = new Float32Array(side * side)
    }
    this.side = side
    this.left = x0 - half
    this.top = y0 - half
    this.ink.fill(NONE, 0, side * side)
    this.glow.fill(0, 0, side * side)
    this.near.fill(-1e9, 0, side * side)
    const dx = (p.toX - x0) / p.size
    const dy = (p.toY - y0) / p.size
    const { limbs, tip } = heroBody({ toX: dx * c + dy * s, toY: dy * c - dx * s, out: p.out, time: p.time, wide: p.wide })
    this.tipX = x0 + (tip[0] * c - tip[1] * s) * p.size
    this.tipY = y0 + (tip[0] * s + tip[1] * c) * p.size
    this.packX = x0 + (0.23 * c + 0.06 * s) * p.size
    this.packY = y0 + (0.23 * s - 0.06 * c) * p.size
    limbs.forEach((limb) => this.limb(limb, p, c, s, half))
    this.edge()
  }

  private limb({ a, b, ra, rb, cloth, part }: Limb, p: HeroPose, c: number, s: number, half: number): void {
    const { size } = p
    const { side, ink, near } = this
    const ax = (a[0] * c - a[1] * s) * size + half
    const ay = (a[0] * s + a[1] * c) * size + half
    const lx = (b[0] * c - b[1] * s) * size + half - ax
    const ly = (b[0] * s + b[1] * c) * size + half - ay
    const long = lx * lx + ly * ly
    const r0 = ra * size
    const r1 = rb * size
    const r = Math.max(r0, r1, 0.7)
    const right = Math.min(side - 1, Math.ceil(Math.max(ax, ax + lx) + r))
    const low = Math.min(side - 1, Math.ceil(Math.max(ay, ay + ly) + r))
    for (let y = Math.max(0, Math.floor(Math.min(ay, ay + ly) - r)); y <= low; y++) {
      for (let x = Math.max(0, Math.floor(Math.min(ax, ax + lx) - r)); x <= right; x++) {
        const px = x + 0.5 - ax
        const py = y + 0.5 - ay
        const t = long < 0.01 ? 0 : clamp((px * lx + py * ly) / long)
        const own = Math.max(0.7, r0 + (r1 - r0) * t)
        const nx = (px - lx * t) / own
        const ny = (py - ly * t) / own
        const flat = nx * nx + ny * ny
        if (flat >= 1) {
          continue
        }
        const nz = Math.sqrt(1 - flat)
        const z = (a[2] + (b[2] - a[2]) * t) * size + nz * own
        const o = y * side + x
        if (z <= near[o]) {
          continue
        }
        near[o] = z
        clothe(cloth, part, t, nx * c + ny * s, ny * c - nx * s, nz)
        face.nx = nx
        face.ny = ny
        face.nz = nz
        face.o = o
        ink[o] = this.light(p, x - half, y - half, z)
      }
    }
  }

  private light(p: HeroPose, x: number, y: number, z: number): number {
    const { nx, ny, nz, o } = face
    const dx = p.lightX - p.x - x
    const dy = p.lightY - p.y - y
    const dz = p.size * 0.12 - z
    const far = Math.max(1, Math.hypot(dx, dy, dz))
    const reach = LIGHT.least + LIGHT.falls / (1 + (far / (p.size * 0.42)) ** 2)
    const cold = Math.max(0, (nx * dx + ny * dy + nz * dz) / far + 0.12) * reach * p.cold * LIGHT.cold
    const star = (LIGHT.star + LIGHT.front * Math.max(0, nx * WX + ny * WY + nz * WZ)) * p.star
    const fire = Math.max(0, nx * p.fireX + ny * p.fireY) ** 2 * (1 - nz) * p.fire * LIGHT.rim * LIGHT.fire
    const q = BAYER4[((y + 512) & 3) * 4 + ((x + 512) & 3)]
    const { cloth, bright, glint } = tone
    const ramp = cold > star + fire * 0.6 ? cloth.cold : fire > star + cold * 0.6 ? cloth.fire : cloth.star
    let much = (star + cold + fire) * bright
    if (p.charge > 0) {
      const at = Math.hypot(x + p.x - this.tipX, y + p.y - this.tipY) / p.size
      const wave = Math.max(0, 1 - Math.abs(p.charge * CHARGE.far - at) / CHARGE.broad)
      if (wave > q) {
        this.glow[o] += wave * GLOW.charge
        return wave > 0.85 ? C.white : wave > 0.45 ? C.ice : C.cyan
      }
    }
    if (glint > 0) {
      const ink = this.glass(p, dx / far, dy / far, dz / far)
      if (ink >= 0) {
        return ink
      }
      much *= 0.62
    }
    if (cold > GLOW.from) {
      this.glow[o] += (cold - GLOW.from) * GLOW.cold
    }
    return ramp[Math.floor(clamp(much * (ramp.length - 1) + (q - 0.5) * 0.7 + 0.5, 0, ramp.length - 1))]
  }

  /* What the glass of his helmet shows of the sky: the point, and the bright line of the disc. */
  private glass(p: HeroPose, lx: number, ly: number, lz: number): number {
    const { nx, ny, nz, o } = face
    const rx = 2 * nz * nx
    const ry = 2 * nz * ny
    const rz = 2 * nz * nz - 1
    const spot = rx * lx + ry * ly + rz * lz
    if (spot > 0.93 && p.cold > 0.05) {
      this.glow[o] += GLOW.glint * p.cold
      return spot > 0.972 ? C.white : C.ice
    }
    if (spot > 0.86 && p.cold > 0.05) {
      return C.cyan
    }
    const band = ry + 0.22 * rx - (rx * lx + ry * ly) * 0.1
    if (p.fire > 0.15 && Math.abs(band + 0.16) < 0.085) {
      return Math.abs(band + 0.16) < 0.04 ? C.starYellow : C.starOrange
    }
    return -1
  }

  /* A dark line round him, so that he stands out before the fire. */
  private edge(): void {
    const { side, ink, near } = this
    for (let y = 1; y < side - 1; y++) {
      for (let x = 1; x < side - 1; x++) {
        const o = y * side + x
        if (near[o] < -1e8 && (near[o - 1] > -1e8 || near[o + 1] > -1e8 || near[o - side] > -1e8 || near[o + side] > -1e8)) {
          ink[o] = C.void
        }
      }
    }
  }

  /* `shown` 0 to 1: the share of his cells that is there. */
  lay(fb: Framebuffer, shown = 1): void {
    const { side, left, top, ink, glow } = this
    for (let y = Math.max(0, -top); y < Math.min(side, fb.height - top); y++) {
      for (let x = Math.max(0, -left); x < Math.min(side, fb.width - left); x++) {
        const o = y * side + x
        if (ink[o] === NONE || (shown < 1 && BAYER4[(y & 3) * 4 + (x & 3)] >= shown)) {
          continue
        }
        const at = (top + y) * fb.width + left + x
        fb.pixels[at] = ink[o]
        /* He stands before what shines behind him. */
        fb.emissive.fill(0, at * 3, at * 3 + 3)
        if (glow[o] > 0) {
          fb.emit(left + x, top + y, C.starWhiteBlue, glow[o])
        }
      }
    }
  }
}
