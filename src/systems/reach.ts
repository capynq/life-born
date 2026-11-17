import { displayRadius } from './display'
import type { SystemSpec } from './types'

export const SYSTEM_REACH_BOUND_WORLD = 16

export function systemReachWorld(spec: SystemSpec): number {
  let reach = 0
  for (const p of spec.planets) {
    reach = Math.max(reach, displayRadius(p.x * (1 + p.e)))
  }
  for (const belt of spec.belts) {
    reach = Math.max(reach, displayRadius(belt.x1))
  }
  return reach
}
