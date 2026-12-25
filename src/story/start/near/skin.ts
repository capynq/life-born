import { clamp, hash, mix, type RGB } from '../../base/math'
import { MATERIALS, NOTHING } from './near.constants'

/* A place on her: `u` to the nose, `v` to her right, `z` up out of her deck, in halves of her length. */
export type Point = readonly [number, number, number]
export type Surface = (s: number, t: number) => Point

/* What a place of her skin is: its material, how much lighter or darker, and how high it stands out. */
export interface Dab {
  is: number
  tone: number
  high: number
}

/* A skin as numbers, one a point: the material, its tone, and which way it leans along and about the body, 8 bits each. */
export interface Skin {
  w: number
  h: number
  /* How many points of it lie in half her length: seen from afar its small things are left out. */
  fine: number
  data: Uint32Array
}

export type Painter = (dab: Dab, at: Point, s: number, t: number) => void

const ids = new Map<readonly RGB[], number>(MATERIALS.map((m, k) => [m, k]))
export const inkOf = (ramp: readonly RGB[]): number => ids.get(ramp) ?? NOTHING

export const blank = (w: number, h: number, fine: number): Skin => ({ w, h, fine, data: new Uint32Array(w * h).fill(NOTHING) })

const lean = (d: number): number => Math.round(clamp(d, -1, 1) * 127) + 128

/* Paints the lines `from` to `to` of a skin over its surface; `row` keeps the heights of the line before, which with those of the place before make it lean. */
export function paintSkin(skin: Skin, surface: Surface, painter: Painter, row: Float32Array, from: number, to: number): void {
  const { w, h, data } = skin
  const dab: Dab = { is: 0, tone: 0, high: 0 }
  for (let j = from; j < Math.min(h, to); j++) {
    let left = 0
    for (let i = 0; i < w; i++) {
      const s = (i + 0.5) / w
      const t = (j + 0.5) / h
      dab.is = 0
      dab.tone = 0
      dab.high = 0
      painter(dab, surface(s, t), s, t)
      const along = i === 0 ? 0 : left - dab.high
      const about = j === 0 ? 0 : row[i] - dab.high
      left = dab.high
      row[i] = dab.high
      data[j * w + i] = (dab.is | (lean(dab.tone) << 8) | (lean(along) << 16) | (lean(about) << 24)) >>> 0
    }
  }
}

/* Soft noise, 0 to 1, one hill in each field of the size one. */
export function cloudy(x: number, y: number, salt: number): number {
  const i = Math.floor(x)
  const j = Math.floor(y)
  const at = (a: number, b: number): number => hash((i + a) * 7919 + (j + b) * 104729, salt)
  const f = x - i
  const g = y - j
  const u = f * f * (3 - 2 * f)
  const v = g * g * (3 - 2 * g)
  return mix(mix(at(0, 0), at(1, 0), u), mix(at(0, 1), at(1, 1), u), v)
}

export const rough = (x: number, y: number, salt: number): number => cloudy(x, y, salt) * 0.6 + cloudy(x * 2.3, y * 2.3, salt + 1) * 0.28 + cloudy(x * 5.1, y * 5.1, salt + 2) * 0.12

/* A groove across `d`, so wide; 1 in its middle. */
export const line = (d: number, wide: number): number => Math.max(0, 1 - Math.abs(d) / wide)
