import { drawnOrbitRadius, DRAW_SCALE } from './drawn'
import type { SystemSpec } from './types'

export const SYSTEM_REACH_BOUND_WORLD = 16 * DRAW_SCALE

export function systemReachWorld(spec: SystemSpec): number {
  let reach = 0
  for (const p of spec.planets) {
    reach = Math.max(reach, drawnOrbitRadius(p.x * (1 + p.e)))
  }
  for (const belt of spec.belts) {
    reach = Math.max(reach, drawnOrbitRadius(belt.x1))
  }
  return reach
}
