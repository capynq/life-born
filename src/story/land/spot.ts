import type { RigPrep } from '../../render/closeBodyRig'
import { DEFAULT_TILT, globeLightInto, lockedRotation, type GlobeLight } from '../../render/globeLight'
import { lockFor } from '../../render/surfaceSlot'
import { projectGlobeCell } from '../../render/worldGlobe'
import type { Projected } from '../../render/worldMarks'
import { cellAt } from '../../render/worldPortrait'
import { NEUTRAL_LOOK } from '../../surface/look'
import { dayLength } from '../../surface/rotation'
import { orbitSeasonOf } from '../../render/closeFrame'
import { axialTiltRad } from '../../surface/season'
import { planetSeed } from '../../surface/seed'
import { MAP_COLS, MAP_ROWS } from '../../surface/types'

const TAU = 2 * Math.PI
const CT = Math.cos(DEFAULT_TILT)
const ST = Math.sin(DEFAULT_TILT)
export const MAP = { cols: MAP_COLS, rows: MAP_ROWS } as const

/* Large enough that a cell of the disc is less than one of the map. */
const R = 512

/* A world as it hangs before her: how far it has turned and how it is lit. */
export interface Hang {
  spin: number
  light: GlobeLight
  season: number
}

/* The very turn and light its globe is drawn with, for the way to the sun on the screen, the game's own time, and how far it is turned beside its own spin. */
export function hangOf(prep: RigPrep, way: { x: number; y: number }, time: number, turn = 0): Hang {
  const { planet, moon, look = NEUTRAL_LOOK } = prep
  const seed = moon === undefined ? planetSeed(prep.starSeed, prep.seedIndex) : moon.parentSeed
  const lock = moon === undefined ? lockFor(planet, look) : 'free'
  const day = dayLength(planet, moon === undefined ? seed : seed ^ moon.index, lock)
  const season = orbitSeasonOf(planet.period, planet.m0, time)
  const light = globeLightInto({ x: 0, y: 0, z: 1 }, way, DEFAULT_TILT, moon === undefined ? axialTiltRad(seed) : 0, season)
  return { spin: (lock === 'locked' ? lockedRotation(way) : (TAU * time) / day) + turn, light, season }
}

/* The cell of the map at a place of the disc, in radii right and down from its middle; -1 off it. */
export const cellOn = (hang: Hang, u: number, v: number): number => cellAt(u * R - 0.5, v * R - 0.5, 0, 0, R, hang.spin, CT, ST, MAP.cols, MAP.rows)

/* Where a cell stands on the disc, right and down in radii, and how high the sun is over it. */
export function placeOf(hang: Hang, cell: number, out: Projected = { x: 0, y: 0, front: false, lit: 0 }): Projected {
  projectGlobeCell({ R: 1, rotTurns: hang.spin / TAU, lx: hang.light.x, ly: hang.light.y, lz: hang.light.z }, MAP.cols, MAP.rows, 0, cell, out)
  out.x += 0.5
  out.y += 0.5
  return out
}

const TURNS = 64
const nearest = new Map<number, number>()

/* How near to the middle of the disc a cell comes while its world turns, in radii. One by a pole never leaves the rim. */
export function comesTo(cell: number): number {
  const first = cell - (cell % MAP.cols)
  let least = nearest.get(first)
  if (least === undefined) {
    const at = Array.from({ length: TURNS }, (_, k) => placeOf({ spin: (k / TURNS) * TAU, light: { x: 0, y: 0, z: 1 }, season: 0 }, first))
    least = Math.min(...at.filter((k) => k.front).map((k) => Math.hypot(k.x, k.y)))
    nearest.set(first, least)
  }
  return least
}

/* Where the sun stands for one who stands on a cell: its way over the ground (0 east, a quarter turn south) and the sine of its height. */
export function sunOver(hang: Hang, cell: number): { side: number; up: number } {
  const col = cell % MAP.cols
  const row = (cell - col) / MAP.cols
  const lit = (c: number, r: number): number => placeOf(hang, Math.min(MAP.rows - 1, Math.max(0, r)) * MAP.cols + ((c + MAP.cols) % MAP.cols)).lit
  const lat = Math.PI / 2 - ((row + 0.5) / MAP.rows) * Math.PI
  const east = (lit(col + 2, row) - lit(col - 2, row)) / Math.max(0.2, Math.cos(lat)) / 2
  const south = lit(col, row + 2) - lit(col, row - 2)
  return { side: Math.atan2(south, east), up: lit(col, row) }
}
