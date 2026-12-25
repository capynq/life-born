import { hash32 } from '../../../sim/rng'
import { cellAt, stampPole, type Field } from '../land/field'
import { M } from '../mats.constants'
import { pick } from './style'
import type { Fashion } from './shapes.constants'

/* One house to be raised: its ground, its age's fashion, a key that never changes, how far the town's middle lifts it (0 to 1), and how much of it stands yet (0 to 1). */
export interface Body {
  x: number
  y: number
  ux: number
  uy: number
  hw: number
  hd: number
  floor: number
  era: number
  fashion: Fashion
  seed: number
  owner: number
  heart: number
  /* Height factor from the world's gravity. */
  lift: number
  rise: number
  /* The most picture pixels it may stand, and the key its walls are drawn by: one for a whole side of a street where a quarter was built in one go. */
  cap: number
  wallKey: number
  trees: readonly number[]
}

export const unit = (b: Body, k: number): number => hash32(b.seed, k) / 4294967296
export const wallOf = (b: Body): number => pick(b.fashion.walls, hash32(b.wallKey, 11) >>> 4)
export const roofOf = (b: Body): number => pick(b.fashion.roofs, hash32(b.seed, 12) >>> 4)

/* A length up a building still rising: whole storeys come one after another. */
export const upTo = (b: Body, px: number): number => Math.max(1, Math.min(b.cap, Math.round(px * b.lift * Math.min(1, b.rise * 1.12))))
export const roofed = (b: Body): boolean => b.rise > 0.86

/* A point of the house's ground: `a` along the front (-1 to 1), `d` into the depth (1 is the back, since a front looks at its street). */
export const px = (b: Body, a: number, d: number): number => b.x + a * b.hw * b.ux - d * b.hd * b.uy
export const py = (b: Body, a: number, d: number): number => b.y + a * b.hw * b.uy + d * b.hd * b.ux

export function chimney(f: Field, b: Body, at: number, tall: number): void {
  const [x, y] = [px(b, at, 0.2), py(b, at, 0.2)]
  const c = cellAt(f, x, y)
  if (roofed(b) && c >= 0) {
    stampPole(f, { x, y, floor: b.floor }, f.top[c] - b.floor + tall, M.stoneDark, b.owner, 1, M.dark)
  }
}

/* A mast with a sail a few cells wide leaning off it. */
export function mast(f: Field, x: number, y: number, floor: number, tall: number, cloth: number, owner: number): void {
  for (let k = 1; k <= 3; k++) {
    stampPole(f, { x: x + k, y, floor: floor + 2 }, Math.max(1, Math.round(tall - 2 - k * 1.9)), cloth, owner)
  }
  stampPole(f, { x, y, floor }, tall, M.timberDark, owner)
}
