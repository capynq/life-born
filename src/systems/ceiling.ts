import { hasEnvelope } from './formation'
import type { SystemSpec } from './types'

const capped = new WeakMap<SystemSpec, Map<number, SystemSpec>>()

/* The spec with every envelope planet over `ceiling` Earths read as that heavy, 0 for no ceiling. Whoever reads a giant's mass of a made spec reads it through here. */
export function cappedSpec(spec: SystemSpec, ceiling: number): SystemSpec {
  if (!(ceiling > 0)) {
    return spec
  }
  let byCeiling = capped.get(spec)
  if (byCeiling === undefined) {
    byCeiling = new Map()
    capped.set(spec, byCeiling)
  }
  let hit = byCeiling.get(ceiling)
  if (hit === undefined) {
    hit = { designation: spec.designation, planets: spec.planets.map((p) => (hasEnvelope(p) && p.massEarth > ceiling ? { ...p, massEarth: ceiling, madeMass: p.massEarth } : p)), belts: spec.belts }
    byCeiling.set(ceiling, hit)
  }
  return hit
}
