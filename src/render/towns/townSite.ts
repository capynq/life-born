import { cellHash } from '../../surface/lifePaint'
import { AGE_LOOK, FLATTEST, LEAST_GRADE, REACH_PER_DOUBLING, SHAPE_SALT, TOWN_REACH } from './towns.constants'

/* One town on a globe: where it stands (a unit vector, with the ways east and north of it), how far it reaches, its brightest light, and the turn and stretch that make it a shape of its own. */
export interface TownSite {
  cell: number
  cls: number
  reach: number
  top: number
  x: number
  y: number
  z: number
  eastX: number
  eastZ: number
  northX: number
  northY: number
  northZ: number
  lon: number
  lat: number
  cos: number
  sin: number
  flat: number
  phase: number
}

export function siteAt(cell: number, cols: number, rows: number, cls: number, grade: number, era: number, top: number, seed: number): TownSite {
  const col = cell % cols
  const row = (cell - col) / cols
  const lon = (col + 0.5) / cols
  const lat = (row + 0.5) / rows
  const a = lon * 2 * Math.PI
  const b = Math.PI / 2 - lat * Math.PI
  const age = AGE_LOOK[Math.max(0, Math.min(AGE_LOOK.length - 1, era))]
  const turn = cellHash(seed ^ SHAPE_SALT, cell) * 2 * Math.PI
  return {
    cell,
    cls,
    reach: TOWN_REACH * (1 + REACH_PER_DOUBLING * Math.max(LEAST_GRADE, grade)) * age.reach,
    top: Math.min(top, age.top),
    x: Math.cos(b) * Math.cos(a),
    y: Math.sin(b),
    z: Math.cos(b) * Math.sin(a),
    eastX: -Math.sin(a),
    eastZ: Math.cos(a),
    northX: -Math.sin(b) * Math.cos(a),
    northY: Math.cos(b),
    northZ: -Math.sin(b) * Math.sin(a),
    lon,
    lat,
    cos: Math.cos(turn),
    sin: Math.sin(turn),
    flat: FLATTEST + (1 - FLATTEST) * cellHash(seed ^ (SHAPE_SALT + 1), cell),
    phase: cellHash(seed ^ (SHAPE_SALT + 2), cell),
  }
}
