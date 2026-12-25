import { hash32 } from '../sim/rng'
import { BINARY } from '../config'
import { AU_PER_X } from './constants'
import { GAME_MASS_PER_SUN } from './star'
import { CONTACT } from './rareBirth.constants'
import type { PairStageLabel } from './binary'

const UINT32_SCALE = 1 / 4294967296

/* The two radii added up, in x units. */
function touchingX(mA: number, mB: number): number {
  const radius = (mass: number): number => Math.pow(Math.max(0, mass) / GAME_MASS_PER_SUN, CONTACT.radiusExponent)
  return (radius(mA) + radius(mB)) / (AU_PER_X * CONTACT.sunRadiiPerAU)
}

export interface ContactPlan {
  /* Game seconds after birth. */
  after: number
  depth: number
}

/* Whether a close pair born `a0` apart with this total mass will come to share a skin, and when and how deep. */
export function contactPlan(worldSeed: number, id: number, a0: number, total: number): ContactPlan | null {
  if (a0 >= CONTACT.a0Below || total > CONTACT.totalSunsMost * GAME_MASS_PER_SUN) {
    return null
  }
  const h = hash32(hash32(worldSeed, CONTACT.salt), id)
  if (h * UINT32_SCALE >= CONTACT.chance) {
    return null
  }
  const share = (salt: number): number => hash32(h, salt) * UINT32_SCALE
  return {
    after: CONTACT.afterS[0] + (CONTACT.afterS[1] - CONTACT.afterS[0]) * share(1),
    depth: CONTACT.depth[0] + (CONTACT.depth[1] - CONTACT.depth[0]) * share(2),
  }
}

export function contactSeparation(mA: number, mB: number, depth: number): number {
  return touchingX(mA, mB) * (1 - depth)
}

/* How deep two living stars sit in each other, as a share of their two radii: 0 just touching, null for a pair that is apart. Only the contact rule brings a pair inside the tightest birth orbit, so no other pair reads as touching however big its stars. The frame holds the orbit in 32 bits, so the bound is rounded as it is. */
export function contactDepth(pair: { stage: PairStageLabel; mA: number; mB: number; sep: number }): number | null {
  if ((pair.stage !== 'pair' && pair.stage !== 'commonEnvelope') || pair.sep >= Math.fround(BINARY.separation.close.min)) {
    return null
  }
  return Math.max(0, 1 - pair.sep / touchingX(pair.mA, pair.mB))
}
