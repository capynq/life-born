import { BANG, COSMIC, EXPANSION, INFLOW, WORLD } from '../config'
import type { ExpansionParams } from './expansion'

export type CosmicConfig = { [K in keyof typeof COSMIC]: number }
export type BangConfig = { [K in keyof typeof BANG]: number }

export function matterScale(): number {
  return WORLD.scale * WORLD.scale
}

export function scaledCosmic(): CosmicConfig {
  const s = WORLD.scale
  const m = matterScale()
  return {
    ...COSMIC,
    dmCount: Math.round(COSMIC.dmCount * m),
    gasCount: Math.round(COSMIC.gasCount * m),
    radius: COSMIC.radius * s,
    minWavelength: COSMIC.minWavelength * s,
    maxWavelength: COSMIC.maxWavelength * s,
  }
}

export function scaledExpansion(): ExpansionParams {
  return { ...EXPANSION, boundaryRadius: EXPANSION.boundaryRadius * WORLD.scale }
}

export function scaledBang(): BangConfig {
  return {
    ...BANG,
    initialDust: Math.round(BANG.initialDust * matterScale()),
    discRadius: BANG.discRadius * WORLD.scale,
  }
}

export function scaledInflowRate(): number {
  return INFLOW.baseRate * matterScale()
}

export function expansionEquilibrium(lambda: number, boundaryStiffness: number, boundaryRadius: number): number {
  return (boundaryStiffness * boundaryRadius) / (boundaryStiffness - lambda)
}
