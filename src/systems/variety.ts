import { hash32 } from '../sim/rng'
import type { Composition } from './types'

const SALT_HOT = 0x686f7431
const SALT_HOT_X = 0x686f7432
const SALT_HOT_MASS = 0x686f7433
const SALT_SHORT = 0x75737031
const SALT_SHORT_X = 0x75737032
const SALT_SUB = 0x73756231
const SALT_SUB_MASS = 0x73756232
const UINT32_SCALE = 1 / 4294967296

/* The generator's hot Jupiter rate is the most any host can carry (metal-rich, Sun-like); formation.ts thins it by metals and host mass to about 0.7% of Sun-like stars. */
export const HOT_JUPITER_SPEC_CHANCE = 0.02
export const HOT_JUPITER_X: readonly [number, number] = [0.016, 0.037]
export const HOT_JUPITER_MASS: readonly [number, number] = [100, 1000]
export const HOT_JUPITER_ECC_SCALE = 0.15

/* Real hot Jupiters have no close neighbours, so one that forms clears every slot inside this orbit (about 0.4 AU). Slots beyond it stay, as in the half of real systems that keep outer companions. */
export const HOT_CLEAR_X = 0.15

export const SHORT_PERIOD_CHANCE = 0.05
export const SHORT_PERIOD_X: readonly [number, number] = [0.003, 0.03]
export const SHORT_PERIOD_ECC_SCALE = 0.1

export const SUB_NEPTUNE_MASS: readonly [number, number] = [2, 15]
const SUB_NEPTUNE_CHANCE_BANDS: readonly (readonly [number, number])[] = [
  [0.2, 0.35],
  [0.5, 0.22],
  [1, 0.1],
]

export interface SlotVariant {
  composition: Composition
  x: number
  massEarth: number | null
  eccScale: number
}

function draw(key: number, index: number, salt: number): number {
  return hash32(hash32(key, index), salt) * UINT32_SCALE
}

function between(u: number, range: readonly [number, number]): number {
  return range[0] * Math.pow(range[1] / range[0], u)
}

function subNeptuneChance(x: number): number {
  for (const [edge, chance] of SUB_NEPTUNE_CHANCE_BANDS) {
    if (x < edge) {
      return chance
    }
  }
  return 0
}

/* What a slot becomes instead of its plain draw, from salted hashes so every other slot keeps its spec. Slot 0 may be a hot Jupiter or an ultra-short-period rock (the hottest rocks, lava around dim stars); an inner rocky slot may be a sub-Neptune. */
export function variantOf(key: number, index: number, composition: Composition, x: number): SlotVariant | null {
  if (index === 0 && draw(key, 0, SALT_HOT) < HOT_JUPITER_SPEC_CHANCE) {
    return {
      composition: 'hotJupiter',
      x: between(draw(key, 0, SALT_HOT_X), HOT_JUPITER_X),
      massEarth: between(draw(key, 0, SALT_HOT_MASS), HOT_JUPITER_MASS),
      eccScale: HOT_JUPITER_ECC_SCALE,
    }
  }
  if (composition !== 'rocky') {
    return null
  }
  if (index === 0 && draw(key, 0, SALT_SHORT) < SHORT_PERIOD_CHANCE) {
    return { composition, x: between(draw(key, 0, SALT_SHORT_X), SHORT_PERIOD_X), massEarth: null, eccScale: SHORT_PERIOD_ECC_SCALE }
  }
  if (draw(key, index, SALT_SUB) < subNeptuneChance(x)) {
    return { composition: 'subNeptune', x, massEarth: between(draw(key, index, SALT_SUB_MASS), SUB_NEPTUNE_MASS), eccScale: 1 }
  }
  return null
}
