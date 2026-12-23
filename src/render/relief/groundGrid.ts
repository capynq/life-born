import { hash32 } from '../../sim/rng'
import type { CellField, NoiseField, RowDirs } from './noiseField'

export const TAU = 2 * Math.PI

/* One level of a world's ground while it is made: height, what stands there (FEATURE), and how it glows. */
export interface GroundGrid {
  width: number
  height: number
  h: Float32Array
  feature: Uint8Array
  glow: Uint8Array
}

/* What stands on a texel beyond the biome the map gives it. Water classes share the byte in the high bits, so a coast that the map and the heights place a little apart still reads right on both sides. */
export const FEATURE = {
  none: 0,
  mare: 1,
  ray: 2,
  cap: 3,
  peak: 4,
  highCrag: 5,
  crag: 6,
  mesa: 7,
  scarp: 8,
  canyon: 9,
  salt: 10,
  crevasse: 11,
  melt: 12,
  bright: 13,
  chaos: 14,
  linea: 15,
  stain: 16,
  seam: 17,
  /* From here on, open ground that shows only where life or a people covers it: how thick a wood or a mat grows (COVER_STEPS) by which field of the patchwork it is (FIELD_KINDS). */
  cover: 18,
} as const

export const COVER_STEPS = 4
export const FIELD_KINDS = 3

export const FEATURE_MASK = 31
export const WATER_DEEP = 32
export const WATER_SHELF = 64

/* A kind of world's ground: its fields in the order they are made, a row of the grid from them, and the marks stamped over the whole level. */
export interface GroundMaker {
  fields: readonly (NoiseField | CellField)[]
  relief: number
  row(g: GroundGrid, r: number, dirs: RowDirs): void
  stamp?(g: GroundGrid): Generator<void>
}

export function unit(seed: number, k: number): number {
  return hash32(seed | 0, k) / 4294967296
}

export function ramp01(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export function blankGrid(width: number): GroundGrid {
  const n = (width * width) / 2
  return { width, height: width / 2, h: new Float32Array(n), feature: new Uint8Array(n), glow: new Uint8Array(n) }
}

/* The size of one texel, in radii of the globe, along a meridian. */
export function texelRad(width: number): number {
  return TAU / width
}
