import { equivalentMass, livingIsB, type PairDisplay } from '../systems/pairDisplay'
import { starLight } from '../systems/star'
import type { Framebuffer } from './framebuffer'
import { drawGiant, drawStar } from './stars'

export const COMPANION_SALT = 0x3b9a

/* The radii, up to Z0, of a pair's two suns as they are drawn (starDisc.ts); `b` is 0 where the pair is one star. `giant`: the living one is a giant. */
export interface PairDiscs {
  a: number
  b: number
  giant: boolean
}

export interface PairPoints {
  ax: number
  ay: number
  bx: number
  by: number
}

export function glowMassOf(pair: PairDisplay): number {
  const lumA = pair.mA > 0 ? starLight(pair.mA).lum : 0
  const lumB = pair.mB > 0 ? starLight(pair.mB).lum : 0
  return equivalentMass(lumA + lumB)
}

/* A pair from afar: one star with the light of both. Nearer, pairDraw.ts draws the two. */
export function drawPairDot(fb: Framebuffer, sx: number, sy: number, pair: PairDisplay, discs: PairDiscs, realTime: number, id: number, dim: number, haloDim = dim, lift = 0): void {
  if (discs.giant) {
    drawGiant(fb, sx, sy, discs.a, realTime, id, dim)
    return
  }
  drawStar(fb, sx, sy, discs.a, livingIsB(pair) ? pair.mB : pair.mA, realTime, id, dim, glowMassOf(pair), 1, haloDim, lift)
}
