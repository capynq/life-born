import { hash32 } from '../sim/rng'
import { smoothstep } from './bangFx'
import { noise3, threads } from './deathNoise'
import { BELT, GAP_FRAY, GAP_SOFT, GRAIN, HALO, KNOTS, RAYS_OUT, SPREADS, type Patch, type Wave } from './deathForms.constants'
import { EDGE, NEAR_MIDDLE } from './deathPaint.constants'

/* What the painters of the kinds are put together from. */

export interface Texel {
  value: number
  /* Which of its star's three colours the gas takes (deathColours.ts). */
  hue: number
}

export type Paint = (out: Texel, x: number, y: number, r: number) => void
export type Range = readonly [number, number]

const UINT32 = 4294967296
export const TAU = Math.PI * 2

export const bump = (x: number, at: number, width: number): number => Math.exp(-(((x - at) / width) ** 2))

/* The traits of one painting: each asked for in turn takes the next spread, so the paintings of a kind lie evenly over every range and no two are near each other in all of them. */
export class Traits {
  private asked = 0

  constructor(private readonly seed: number, private readonly number: number) {}

  salt(k: number): number {
    return hash32(this.seed, hash32(this.number, 64 + k))
  }

  share(): number {
    const k = this.asked++
    const v = hash32(this.seed, k) / UINT32 + this.number * SPREADS[k % SPREADS.length] * (1 + Math.floor(k / SPREADS.length))
    return v - Math.floor(v)
  }

  in(range: Range): number {
    return range[0] + (range[1] - range[0]) * this.share()
  }

  has(share: number): boolean {
    return this.share() < share
  }

  angle(): number {
    return TAU * this.share()
  }
}

/* The stronger of two gases shows. */
export function over(out: Texel, value: number, hue: number): void {
  if (value > out.value) {
    out.value = value
    out.hue = hue
  }
}

export const grainAt = (x: number, y: number, salt: number): number => GRAIN.floor + GRAIN.gain * noise3(x * GRAIN.scale, y * GRAIN.scale, 2, salt)

/* Gas that is thicker in some places than in others: from `floor` to `floor + gain`. */
export const patchAt = (x: number, y: number, p: Patch, salt: number, at = p.at): number => p.floor + p.gain * noise3(x * p.scale, y * p.scale, at, salt)

/* How far an outline swings in and out: a wide wave and a fine one on it. */
export const waveAt = (x: number, y: number, [wide, fine]: readonly [Wave, Wave], salt: number): number =>
  wide.size * (noise3(x * wide.scale, y * wide.scale, wide.at, salt) - 0.5) + fine.size * (noise3(x * fine.scale, y * fine.scale, fine.at, salt) - 0.5)

/* Noise by direction alone, -0.5 to 0.5. */
export function byDirection(x: number, y: number, r: number, scale: number, salt: number): number {
  const inv = scale / Math.max(r, NEAR_MIDDLE)
  return noise3(x * inv + 5, y * inv, 1, salt) - 0.5
}

/* Rays that leave a wall, `past` it, up to `reach` long: few or many, long and short, and none on some sides. */
export function raysOut(x: number, y: number, r: number, past: number, reach: number, scale: number, salt: number): number {
  if (past < 0 || past >= reach) {
    return 0
  }
  const patch = smoothstep(RAYS_OUT.patchFrom, RAYS_OUT.patchTo, byDirection(x, y, r, RAYS_OUT.patch, salt ^ 0x5a5a) + 0.5)
  const crest = Math.pow(1 - Math.abs(2 * byDirection(x, y, r, scale, salt)), RAYS_OUT.sharp)
  const length = reach * patch * crest
  return length <= past ? 0 : (1 - past / length) * smoothstep(EDGE, EDGE - RAYS_OUT.fade, r)
}

/* A second, faint shell far outside the first, of gas the star lost long before. */
export function haloAt(x: number, y: number, r: number, from: number, to: number, salt: number): number {
  if (r <= from || r >= to) {
    return 0
  }
  const patch = smoothstep(HALO.from, HALO.to, noise3(x * HALO.patch, y * HALO.patch, 3, salt))
  const wisp = 0.4 + 1.2 * noise3(x * HALO.wisp, y * HALO.wisp, 7, salt)
  const lip = to - 2 * HALO.lip - HALO.wave * (byDirection(x, y, r, 1.5, salt) + 0.5)
  return Math.max(0.45 * smoothstep(from, lip, r) * smoothstep(to, lip, r), bump(r, lip, HALO.lip)) * patch * wisp
}

/* 1 where a shell stands and 0 in the breach on the side `at` points to, with a frayed edge. */
export function breach(x: number, y: number, r: number, at: number, half: number, salt: number): number {
  const turn = Math.abs(Math.atan2(y, x) - at) % TAU
  const off = Math.min(turn, TAU - turn)
  return smoothstep(half - GAP_SOFT, half + GAP_SOFT, off + GAP_FRAY * byDirection(x, y, r, 6, salt))
}

/* Knots of cold gas, each with a tail that streams away from the star. */
export function knotsAt(x: number, y: number, r: number, cells: number, salt: number): number {
  const turn = ((Math.atan2(y, x) / TAU + 0.5) * cells) % cells
  const cell = Math.floor(turn)
  const pick = hash32(salt, cell)
  if ((pick & 0xff) / 255 > KNOTS.kept) {
    return 0
  }
  const middle = 0.3 + (0.4 * ((pick >>> 8) & 0xff)) / 255
  const head = KNOTS.from + ((KNOTS.to - KNOTS.from) * ((pick >>> 16) & 0xff)) / 255
  const along = r - head
  if (along < -KNOTS.head || along > KNOTS.tail) {
    return 0
  }
  const aside = Math.abs(turn - cell - middle) / KNOTS.wide
  const tail = along < 0 ? 1 + along / KNOTS.head : 1 - along / KNOTS.tail
  return Math.max(0, 1 - aside * aside * (1 + 2 * tail)) * tail
}

/* A ring seen from the side, round the axis at `at` along it. */
export function beltAt(along: number, across: number, at: number, size: number, salt: number): number {
  const patch = noise3(along * 5 + at, across * 5, 1, salt)
  return BELT.shine * (0.2 + 1.15 * patch) * bump(Math.hypot((along - at) / BELT.tilt, across) + BELT.wave * (patch - 0.5), size, BELT.width)
}

/* Billows: soft round heads at three sizes, 0 to about 1. */
export function billows(x: number, y: number, z: number, scale: number, salt: number): number {
  const at = (k: number): number => Math.abs(2 * noise3(x * scale * k, y * scale * k, z * scale * k, salt + k) - 1)
  return 1.25 * (0.55 * at(1) + 0.3 * at(2) + 0.15 * at(4))
}

/* Threads that run from the middle out, or with `across` large round it. */
export function streaks(x: number, y: number, r: number, scale: number, across: number, sharp: number, salt: number): number {
  const inv = scale / Math.max(r, NEAR_MIDDLE)
  return threads(x * inv * 0.5, y * inv * 0.5, r * across, 2, salt, salt >>> 7, sharp)
}
