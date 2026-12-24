import { hash32 } from '../sim/rng'
import { drawnOrbitRadius } from '../systems'
import type { BeltSpec } from '../systems/types'
import type { Framebuffer } from './framebuffer'
import { groundPut } from './groundPut'
import { BELT_LOOK, BELT_TURN, FAMILY_ARC, FAMILY_DEPTH, FAMILY_SHARE, GAP_AT, GAP_HALF, ROCK_LIT_FROM, ROCK_MID_FROM, ROCK_THREE_FROM, ROCK_TWO_FROM, type BeltLook } from './systemSpace.constants'

const TAU = 2 * Math.PI
const UNIT = 1 / 4294967296
const SALT = { gap: 1, familyAt: 10, familyDepth: 20, familyArc: 30, depth: 1000, depth2: 3000, inFamily: 5000, bearing: 7000, bearing2: 9000, size: 11000, shade: 13000 } as const
const LIT_FROM = 0.3
const MID_FROM = -0.4

/* A belt's rocks for one system: distance from the star in world units, bearing, turning rate, size in px and shade, packed for the draw. */
export interface BakedBelt {
  look: BeltLook
  r: Float32Array
  bearing: Float32Array
  turn: Float32Array
  size: Uint8Array
  ink: Uint8Array
}

/* The rocks of one belt, the same for the same seed: some gathered in families, a rocky belt with gaps its giant swept clean. */
export function bakeBelt(seed: number, belt: BeltSpec): BakedBelt {
  const look = BELT_LOOK[belt.kind]
  const at = (salt: number, k = 0): number => hash32(seed, salt + k) * UNIT
  const gaps = GAP_AT.slice(0, look.gaps).map(([from, span], k) => from + span * at(SALT.gap, k))
  const families = Array.from({ length: look.families }, (_, k) => ({ bearing: at(SALT.familyAt, k) * TAU, depth: at(SALT.familyDepth, k), arc: FAMILY_ARC[0] + FAMILY_ARC[1] * at(SALT.familyArc, k) }))
  const rocks: number[][] = []
  for (let i = 0; i < belt.count * look.rocks; i++) {
    const inFamily = at(SALT.inFamily, i) < FAMILY_SHARE
    const family = families[i % families.length]
    const spread = at(SALT.depth, i) + at(SALT.depth2, i)
    const depth = Math.min(1, Math.max(0, inFamily ? family.depth + (spread - 1) * FAMILY_DEPTH : spread / 2))
    if (gaps.some((gap) => Math.abs(depth - gap) < GAP_HALF)) {
      continue
    }
    const x = belt.x0 + (belt.x1 - belt.x0) * depth
    const big = at(SALT.size, i)
    const shade = at(SALT.shade, i)
    rocks.push([
      drawnOrbitRadius(x),
      inFamily ? family.bearing + (at(SALT.bearing, i) + at(SALT.bearing2, i) - 1) * family.arc : at(SALT.bearing, i) * TAU,
      BELT_TURN / Math.pow(x, 1.5),
      big > ROCK_THREE_FROM ? 3 : big > ROCK_TWO_FROM ? 2 : 1,
      shade > ROCK_LIT_FROM ? look.lit : shade > ROCK_MID_FROM ? look.mid : look.dark,
    ])
  }
  return {
    look,
    r: Float32Array.from(rocks, (k) => k[0]),
    bearing: Float32Array.from(rocks, (k) => k[1]),
    turn: Float32Array.from(rocks, (k) => k[2]),
    size: Uint8Array.from(rocks, (k) => k[3]),
    ink: Uint8Array.from(rocks, (k) => k[4]),
  }
}

const belts = new WeakMap<BeltSpec, { seed: number; baked: BakedBelt }>()

function beltOf(seed: number, belt: BeltSpec): BakedBelt {
  const held = belts.get(belt)
  if (held !== undefined && held.seed === seed) {
    return held.baked
  }
  const made = bakeBelt(seed, belt)
  belts.set(belt, { seed, baked: made })
  return made
}

/* A rock of `size` px, 2 or 3, its corners broken by its number `k`, lit from the star it stands (ux, uy) from. */
export function putRock(fb: Framebuffer, x: number, y: number, size: number, k: number, ux: number, uy: number, look: Pick<BeltLook, 'face' | 'lit' | 'mid'>, alpha: number): void {
  const middle = (size - 1) / 2
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      if (size === 3 && i !== 1 && j !== 1 && ((k >> (i + j)) & 1) === 0) {
        continue
      }
      const facing = -((i - middle) * ux + (j - middle) * uy)
      groundPut(fb, x + i, y + j, facing > LIT_FROM ? look.face : facing > MID_FROM ? look.lit : look.mid, alpha)
    }
  }
}

/* A belt round the star at (cx, cy), slowly turning; its bigger rocks are lit on the star's side. */
export function drawBelt(fb: Framebuffer, cx: number, cy: number, ppw: number, seed: number, belt: BeltSpec, t: number, alpha: number): void {
  const b = beltOf(seed, belt)
  const ox = Math.round(cx)
  const oy = Math.round(cy)
  for (let k = 0; k < b.r.length; k++) {
    const angle = b.bearing[k] + t * b.turn[k]
    const ux = Math.cos(angle)
    const uy = Math.sin(angle)
    const x = ox + Math.round(ux * b.r[k] * ppw)
    const y = oy + Math.round(uy * b.r[k] * ppw)
    const size = b.size[k]
    if (size === 1) {
      groundPut(fb, x, y, b.ink[k], alpha)
      continue
    }
    putRock(fb, x, y, size, k, ux, uy, b.look, alpha)
  }
}
