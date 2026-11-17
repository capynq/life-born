import { BANG, COSMIC, EXPANSION, WORLD } from '../config'
import type { ExpansionParams } from './expansion'

export type CosmicConfig = { [K in keyof typeof COSMIC]: number }
export type BangConfig = { [K in keyof typeof BANG]: number }

export function scaledCosmic(): CosmicConfig {
  const s = WORLD.scale
  return {
    ...COSMIC,
    radius: COSMIC.radius * s,
    minWavelength: COSMIC.minWavelength * s,
    maxWavelength: COSMIC.maxWavelength * s,
  }
}

export function scaledExpansion(): ExpansionParams {
  return { ...EXPANSION, boundaryRadius: EXPANSION.boundaryRadius * WORLD.scale }
}

export function scaledBang(): BangConfig {
  return { ...BANG, discRadius: BANG.discRadius * WORLD.scale }
}

export function expansionEquilibrium(lambda: number, boundaryStiffness: number, boundaryRadius: number): number {
  return (boundaryStiffness * boundaryRadius) / (boundaryStiffness - lambda)
}
