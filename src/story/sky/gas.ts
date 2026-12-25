import { BAYER, clamp, mix, packed, smooth, type RGB } from '../base/math'
import type { Screen } from '../base/screen'
import { Kind } from '../../sim/bodies'
import { grainTile } from './grain'
import type { Matter } from './matter'
import { CLOUD, COLD, GAS, GRAIN, LEVELS, LIT, NODE, PARTED, RIM, WARMTHS } from './sky.constants'
import { acrossOf, downOf, type SkyView } from './view'

const BELL = 256
const FALL: Float32Array = Float32Array.from({ length: BELL + 1 }, (_, k) => (1 - k / BELL) ** 2)
/* Flat tones from the thinnest gas to the thickest, so that it stays pixel art. */
const TONES = 26

function shadeOf(ramp: readonly RGB[], level: number, channel: number): number {
  const at = clamp(level) * (ramp.length - 1)
  const k = Math.min(ramp.length - 2, Math.floor(at))
  return mix(ramp[k][channel], ramp[k + 1][channel], at - k)
}

/* Colour by warmth, level and place in the dither. */
function inkTable(): Uint32Array {
  const out = new Uint32Array(WARMTHS * LEVELS * 16)
  for (let o = 0; o < out.length; o++) {
    const f = (Math.floor(o / 16 / LEVELS) / (WARMTHS - 1)) * 2
    const level = Math.floor(((Math.floor(o / 16) % LEVELS) / (LEVELS - 1)) * TONES + BAYER[o & 15]) / TONES
    const [a, b, t] = f < 1 ? [COLD, GAS, f] : [GAS, LIT, f - 1]
    const c = [0, 1, 2].map((q) => Math.round(mix(shadeOf(a, level, q), shadeOf(b, level, q), t)))
    out[o] = packed(c[0], c[1], c[2])
  }
  return out
}

const LUMPS = new Map<number, { much: number; wide: number; warmth: number }>([
  [Kind.Dust, { ...CLOUD.dust, warmth: 1 }],
  [Kind.DarkMatter, { ...CLOUD.dark, warmth: 0 }],
  [Kind.Star, { ...CLOUD.star, warmth: 2 }],
  [Kind.Halo, { ...CLOUD.halo, warmth: 1 }],
])

/* A way opened through the gas: through which cell, by which heading, how many cells to each side, and how far open, 0 to 1. */
export interface Lane {
  x: number
  y: number
  way: number
  wide: number
  open: number
}

/* The light of all the gas there is, from where the bodies really are: a soft grid of it, given threads by a grain that lies still in the universe. */
export class Gas {
  private readonly inks = inkTable()
  private readonly grain = grainTile()
  private w = 0
  private h = 0
  private much = new Float32Array(0)
  private warm = new Float32Array(0)

  /* Adds up what lies where, for this view. */
  gather(m: Matter, view: SkyView, w: number, h: number): void {
    const gw = Math.ceil(w / NODE) + RIM * 2
    const gh = Math.ceil(h / NODE) + RIM * 2
    if (gw !== this.w || gh !== this.h) {
      this.w = gw
      this.h = gh
      this.much = new Float32Array(gw * gh)
      this.warm = new Float32Array(gw * gh)
    }
    this.much.fill(0)
    this.warm.fill(0)
    for (let i = 0; i < m.now.count; i++) {
      const lump = LUMPS.get(m.now.kind[i])
      if (lump !== undefined) {
        const x = (w / 2 + acrossOf(view, m.u(i))) / NODE + RIM
        const y = (h / 2 + downOf(view, m.v(i))) / NODE + RIM
        this.lump(x, y, clamp((lump.wide * view.box) / NODE, CLOUD.least, CLOUD.most), lump.much, lump.warmth)
      }
    }
    /* From here on `warm` is the warmth itself, in steps of the table, and `much` how full the light is, 0 to 1. */
    for (let o = 0; o < this.much.length; o++) {
      const m = this.much[o]
      this.warm[o] = m < 0.0001 ? 0 : (this.warm[o] / m / 2) * (WARMTHS - 1)
      this.much[o] = m / (m + CLOUD.full)
    }
  }

  /* The gas of this view gives way on both sides of a lane. */
  part({ x, y, way, wide, open }: Lane): void {
    if (open <= 0 || wide < 1) {
      return
    }
    const c = Math.cos(way)
    const n = Math.sin(way)
    const { w, h, much } = this
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const off = Math.abs(((j - RIM) * NODE - y) * c - ((i - RIM) * NODE - x) * n) / wide
        const heap = PARTED.much * Math.exp(-(((off - PARTED.heap) / PARTED.soft) ** 2))
        much[j * w + i] *= mix(1, smooth(PARTED.bare, 1, off) + heap, open)
      }
    }
  }

  /* How full of light it is about a cell, 0 to 1: she is a shape before it, or lit by it. */
  at(x: number, y: number): number {
    const i = clamp(Math.round(x / NODE) + RIM, 0, this.w - 1)
    const j = clamp(Math.round(y / NODE) + RIM, 0, this.h - 1)
    return this.much[j * this.w + i]
  }

  private lump(x: number, y: number, r: number, a: number, warmth: number): void {
    const { w, h, much, warm } = this
    const left = Math.max(0, Math.ceil(x - r))
    const right = Math.min(w - 1, Math.floor(x + r))
    const end = Math.min(h - 1, Math.floor(y + r))
    const k = BELL / (r * r)
    for (let j = Math.max(0, Math.ceil(y - r)); j <= end; j++) {
      const dy = (j - y) * (j - y)
      for (let i = left; i <= right; i++) {
        const d = ((i - x) * (i - x) + dy) * k
        if (d < BELL) {
          const v = FALL[d | 0] * a
          much[j * w + i] += v
          warm[j * w + i] += v * warmth
        }
      }
    }
  }

  /* Two cells by two at a time: the dither gives each its own tone. `bright` 0 to 1 lets it come up out of the dark. */
  paint(s: Screen, view: SkyView, bright: number): void {
    const { w, much, warm, grain, inks } = this
    const n = GRAIN.tile
    /* Two sizes of the grain, one twice the other, crossfaded as the view closes in. */
    const zoom = Math.log2(Math.max(1, view.box / (n * GRAIN.first)))
    const step = Math.floor(zoom)
    const part = zoom - step
    const wide = (n * GRAIN.first * 2 ** step) / view.box
    const u0 = (view.u * view.box - s.w / 2) * wide
    const v0 = (view.v * view.box - s.h / 2) * wide
    const full = bright * (LEVELS - 1)
    const { px32 } = s
    for (let y = 0; y < s.h; y += 2) {
      const gy = (y + 1) / NODE + RIM
      const j = Math.floor(gy)
      const fy = gy - j
      const row = j * w
      const v1 = ((v0 + y * wide) & (n - 1)) * n
      const v2 = ((v0 * 2 + y * wide * 2) & (n - 1)) * n
      for (let x = 0; x < s.w; x += 2) {
        const gx = (x + 1) / NODE + RIM
        const i = gx | 0
        const fx = gx - i
        const o = row + i
        const top = much[o] + (much[o + 1] - much[o]) * fx
        const m = top + (much[o + w] + (much[o + w + 1] - much[o + w]) * fx - top) * fy
        const g = grain[v1 + ((u0 + x * wide) & (n - 1))] * (1 - part) + grain[v2 + ((u0 * 2 + x * wide * 2) & (n - 1))] * part
        const level = Math.min(LEVELS - 1, (m * (GRAIN.still + GRAIN.gain * g) * full) | 0)
        const cold = warm[o] + (warm[o + 1] - warm[o]) * fx
        const heat = cold + (warm[o + w] + (warm[o + w + 1] - warm[o + w]) * fx - cold) * fy
        const dither = (y & 3) * 4 + (x & 3)
        const to = (Math.min(WARMTHS - 1, (heat + BAYER[dither]) | 0) * LEVELS + level) * 16 + dither
        const at = y * s.w + x
        const wider = x + 1 < s.w
        px32[at] = inks[to]
        if (wider) {
          px32[at + 1] = inks[to + 1]
        }
        if (y + 1 < s.h) {
          px32[at + s.w] = inks[to + 4]
          if (wider) {
            px32[at + s.w + 1] = inks[to + 5]
          }
        }
      }
    }
  }
}
