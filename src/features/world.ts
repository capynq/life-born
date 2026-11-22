import { EXPANSION, WORLD } from '../config'

export function scaledExpansion(): { boundaryRadius: number } {
  return { boundaryRadius: EXPANSION.boundaryRadius * WORLD.scale }
}
