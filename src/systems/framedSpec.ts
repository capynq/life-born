import { slotStatus } from './lost'
import type { SystemSpec } from './types'

const trimmed = new WeakMap<SystemSpec, SystemSpec>()

/* The spec a view is framed by: a wide giant that never formed, or is gone, widens no view. It is the last slot, so the others keep their places. */
export function withoutLostWide(spec: SystemSpec, mask: number, cut: number, forming: number): SystemSpec {
  const last = spec.planets[spec.planets.length - 1]
  if (last?.wide !== true) {
    return spec
  }
  const status = slotStatus(last, mask, cut, forming)
  if (status === null || status === 'forming') {
    return spec
  }
  let hit = trimmed.get(spec)
  if (hit === undefined) {
    hit = { designation: spec.designation, planets: spec.planets.slice(0, -1), belts: spec.belts }
    trimmed.set(spec, hit)
  }
  return hit
}
