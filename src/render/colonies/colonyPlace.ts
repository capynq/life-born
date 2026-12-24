import { cellHash } from '../../surface/lifePaint'
import type { Slices } from '../../surface/slices'
import type { Surface } from '../../surface/types'
import { DEFAULT_TILT } from '../globeLight'
import { APART, CELLS_A_SLICE, COAST, IN_SIGHT, LAT_REACH, LEVEL_SHARE, NOON_ASIDE, PLACES, ROOM_CELLS, SITE_SALT, STEEPEST_SHARE, WORTH } from './colonies.constants'
import { carries, isDry, isWet, type ColonyGround } from './colonyGround'
import { lieSlices } from './colonyLie'

/* Where a colony stands on its globe: the unit vector of its middle, with the ways east and north of it. */
export interface Place {
  cell: number
  /* Turns round the globe and share down it. */
  lon: number
  lat: number
  x: number
  y: number
  z: number
  eastX: number
  eastZ: number
  northX: number
  northY: number
  northZ: number
}

const TAU = 2 * Math.PI

export function placeAt(cell: number, cols: number, rows: number): Place {
  const col = cell % cols
  const lon = (col + 0.5) / cols
  const lat = ((cell - col) / cols + 0.5) / rows
  const a = lon * TAU
  const b = Math.PI / 2 - lat * Math.PI
  return {
    cell, lon, lat,
    x: Math.cos(b) * Math.cos(a), y: Math.sin(b), z: Math.cos(b) * Math.sin(a),
    eastX: -Math.sin(a), eastZ: Math.cos(a),
    northX: -Math.sin(b) * Math.cos(a), northY: Math.cos(b), northZ: -Math.sin(b) * Math.sin(a),
  }
}

/* The cell under a spot `a` east and `b` north of a place, in radii of the globe. */
export function cellUnder(p: Place, a: number, b: number, cols: number, rows: number): number {
  const c = Math.sqrt(Math.max(0, 1 - a * a - b * b))
  const x = p.x * c + p.eastX * a + p.northX * b
  const y = p.y * c + p.northY * b
  const z = p.z * c + p.eastZ * a + p.northZ * b
  const turns = Math.atan2(z, x) / TAU
  const down = 0.5 - Math.asin(Math.max(-1, Math.min(1, y))) / Math.PI
  return Math.min(rows - 1, Math.floor(down * rows)) * cols + Math.min(cols - 1, Math.floor((turns - Math.floor(turns)) * cols))
}

interface Spot {
  cell: number
  rough: number
  worth: number
}

/* The most a cell's ground falls to one of the cells about it. */
function roughAt({ height, cols, rows }: Surface, cell: number): number {
  const col = cell % cols
  const row = (cell - col) / cols
  let most = 0
  for (let r = Math.max(0, row - 1); r <= Math.min(rows - 1, row + 1); r++) {
    for (let c = -1; c <= 1; c++) {
      most = Math.max(most, Math.abs(height[r * cols + ((col + c + cols) % cols)] - height[cell]))
    }
  }
  return most
}

/* The share of the ground about a cell that is dry. */
function roomAt(surface: Surface, cell: number): number {
  const { cols, rows } = surface
  const col = cell % cols
  const row = (cell - col) / cols
  const wide = 1 / Math.sin((Math.PI * (row + 0.5)) / rows)
  let dry = 0
  let all = 0
  for (let r = -ROOM_CELLS; r <= ROOM_CELLS; r += 2) {
    for (let c = -ROOM_CELLS; c <= ROOM_CELLS; c += 2) {
      const at = Math.min(rows - 1, Math.max(0, row + r)) * cols + ((col + Math.round(c * wide) + cols) % cols)
      dry += isDry(surface, at) ? 1 : 0
      all++
    }
  }
  return dry / all
}

function allAbout({ cols, rows }: Surface, cell: number, is: (cell: number) => boolean): boolean {
  const col = cell % cols
  const row = (cell - col) / cols
  for (let r = row - 1; r <= row + 1; r++) {
    for (let c = -1; c <= 1; c++) {
      if (r < 0 || r >= rows || !is(r * cols + ((col + c + cols) % cols))) {
        return false
      }
    }
  }
  return true
}

const byWorth = (a: Spot, b: Spot): number => b.worth - a.worth || a.cell - b.cell

function bandOf({ cols, rows }: Surface): number[] {
  const lowest = Math.ceil(rows * (0.5 + LAT_REACH))
  return Array.from({ length: (2 * lowest - rows) * cols }, (_, k) => k + (rows - lowest) * cols)
}

/* How far from the equator, 0 to 1 at the edge of the band. */
const offMiddle = ({ cols, rows }: Surface, cell: number): number => Math.abs((Math.floor(cell / cols) + 0.5) / rows - 0.5) / LAT_REACH

/* The most level share of the spots, in their own order, and how rough the worst of them is. */
function levelOf(spots: readonly Spot[]): { level: Spot[]; steepest: number } {
  const most = Math.ceil(spots.length * LEVEL_SHARE)
  const roughs = Float64Array.from(spots, (spot) => spot.rough).sort()
  const edge = roughs[most - 1] ?? 0
  let ties = most - roughs.findIndex((rough) => rough === edge)
  return { level: spots.filter(({ rough }) => rough < edge || (rough === edge && ties-- > 0)), steepest: edge || 1 }
}

const ranked = new WeakMap<Surface, readonly Spot[]>()

/* The dry, level spots of the middle latitudes, best first, by the lie of the land and the seed. */
function* spotsOf(surface: Surface): Slices<readonly Spot[]> {
  const hit = ranked.get(surface)
  if (hit !== undefined) {
    return hit
  }
  const { seed } = surface
  const spots: Spot[] = []
  for (const [k, cell] of bandOf(surface).entries()) {
    if (k % CELLS_A_SLICE.dry === 0) {
      yield
    }
    if (allAbout(surface, cell, (at) => isDry(surface, at))) {
      spots.push({ cell, rough: roughAt(surface, cell), worth: 0 })
    }
  }
  yield
  const { level, steepest } = levelOf(spots)
  for (const [k, spot] of level.entries()) {
    if (k % CELLS_A_SLICE.room === 0) {
      yield
    }
    const room = roomAt(surface, spot.cell)
    const off = offMiddle(surface, spot.cell)
    const coast = room >= COAST.least && room <= COAST.most ? WORTH.coast : 0
    spot.worth = WORTH.room * room + coast - WORTH.level * (spot.rough / steepest) - WORTH.middle * off * off + WORTH.chance * cellHash(seed ^ SITE_SALT, spot.cell)
  }
  yield
  level.sort(byWorth)
  ranked.set(surface, level)
  return level
}

/* How rough the ground may be: the world's own, whatever the land was that the spots were ranked on. */
function* steepestOn(surface: Surface): Slices<number> {
  const roughs: number[] = []
  for (const [k, cell] of bandOf(surface).entries()) {
    if (k % CELLS_A_SLICE.dry === 0) {
      yield
    }
    if (isDry(surface, cell)) {
      roughs.push(roughAt(surface, cell))
    }
  }
  yield
  return Float64Array.from(roughs).sort()[Math.floor(roughs.length * STEEPEST_SHARE)] ?? 0
}

const bandSpots = ({ surface }: ColonyGround, on: (cell: number) => boolean, worthOf: (cell: number) => number): Spot[] => bandOf(surface).filter(on).map((cell) => ({ cell, rough: 0, worth: worthOf(cell) })).sort(byWorth)

/* Where a world has no such spot: the most level of the few that carry a building, then the shallowest water. */
const flattest = (g: ColonyGround): Spot[] => bandSpots(g, (cell) => carries(g, cell), (cell) => -roughAt(g.surface, cell))
const shallows = (g: ColonyGround): Spot[] => bandSpots(g, (cell) => isWet(g, cell), (cell) => g.surface.height[cell] - WORTH.middle * offMiddle(g.surface, cell) ** 2 + WORTH.chanceAtSea * cellHash(g.surface.seed ^ SITE_SALT, cell))

/* How squarely a place of a world with one face to its star is seen when the light falls the way that is worst for it. */
function worstView({ x, y, z }: Place): number {
  const round = Math.min(Math.PI, NOON_ASIDE + Math.abs(Math.atan2(z, -x)))
  return Math.hypot(x, z) * Math.cos(round) * Math.cos(DEFAULT_TILT) - y * Math.sin(DEFAULT_TILT)
}

/* Such a world is only ever seen from its lit side, so its first place is the best one always in sight: a good spot, else any ground, else the water; where there is none, the one seen best. */
function* firstInSight(g: ColonyGround, spots: readonly Spot[]): Slices<Place | null> {
  const { cols, rows } = g.surface
  let best: Place | null = null
  for (const listOf of [() => spots, () => flattest(g), () => shallows(g)]) {
    yield
    for (const { cell } of listOf()) {
      const place = placeAt(cell, cols, rows)
      const view = worstView(place)
      if (view >= IN_SIGHT) {
        return place
      }
      if (best === null || view > worstView(best)) {
        best = place
      }
    }
  }
  return best
}

/* Up to three places, each the best left that lies well apart from those before it. */
function pick({ surface: { cols, rows } }: ColonyGround, spots: readonly Spot[], first: Place | null): Place[] {
  const picked = first === null ? [] : [first]
  for (const { cell } of spots) {
    if (picked.length === PLACES.length) {
      break
    }
    const place = placeAt(cell, cols, rows)
    if (picked.every((p) => p.x * place.x + p.y * place.y + p.z * place.z < APART)) {
      picked.push(place)
    }
  }
  return picked
}

/* The first colony and, as it grows, its outposts elsewhere on the globe: always the same ones for the same world. What the world is now only rules a spot out: a sea, a lake, a river, lava, a crater's wall. */
export function* placesOn(g: ColonyGround): Slices<Place[]> {
  const all = yield* spotsOf(yield* lieSlices(g.surface))
  const steepest = yield* steepestOn(g.surface)
  yield
  const spots: Spot[] = []
  for (const [k, spot] of all.entries()) {
    if (k % CELLS_A_SLICE.dry === 0) {
      yield
    }
    if (roughAt(g.surface, spot.cell) <= steepest && allAbout(g.surface, spot.cell, (at) => carries(g, at))) {
      spots.push(spot)
    }
  }
  const first = g.locked ? yield* firstInSight(g, spots) : null
  yield
  for (const listOf of [() => spots, () => flattest(g), () => shallows(g)]) {
    const list = listOf()
    if (list.length > 0) {
      return pick(g, list, first)
    }
  }
  return []
}
