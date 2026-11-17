import { hash32 } from '../sim/rng'
import { generateSystem } from './generate'
import type { SystemSpec } from './types'

export function starSystemSeed(worldSeed: number, starId: number): number {
  return hash32(worldSeed, starId)
}

export function systemOfStar(worldSeed: number, starId: number): SystemSpec {
  return generateSystem(starSystemSeed(worldSeed, starId))
}
