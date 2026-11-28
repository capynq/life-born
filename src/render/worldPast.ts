import { NONE, WORLD } from '../systems/world/config'
import type { Land } from '../systems/world/land'
import { MARK, type PastWorld } from '../systems/world/snapshot'
import { DEFAULT_TILT, TAU } from './globe'
import type { WorldMap, WorldTown } from './worldMap'

/* A home world as one of its snapshots holds it (LB-124 W4b, look back, design 7), as a map the Countries view paints: the owner of every region, fronts hatched and devastation scarred from the marks, and the towns and ruins of that year. Painted on the world's land as the page has it now, in today's colour of each country (the country table keeps the ended ones), with no war pairs (a snapshot keeps none) and no routes. A region it held that today's land cannot hold keeps all its cells, and its towns stand on its middle cell, so no country or capital of the past is lost. */
const R = WORLD.regions
const SCAR = 0.5
let versions = 0

export interface PastCounts {
  countries: number
  cities: number
  ruins: number
}

export function pastCounts(past: PastWorld): PastCounts {
  const owners = new Set<number>()
  for (let r = 0; r < R; r++) {
    if (past.owner[r] !== NONE) {
      owners.add(past.owner[r])
    }
  }
  const ruins = past.towns.filter((t) => t.ruin).length
  return { countries: owners.size, cities: past.towns.length - ruins, ruins }
}

/* A cell of region r to stand a town on: its site, else the middle one of its cells (-1 when it has none). */
function siteOf(land: Land, r: number): number {
  if (land.site[r] >= 0) {
    return land.site[r]
  }
  const cells: number[] = []
  for (let c = 0; c < land.cellRegion.length; c++) {
    if (land.cellRegion[c] === r) {
      cells.push(c)
    }
  }
  return cells.length === 0 ? -1 : cells[cells.length >> 1]
}

export function pastWorldMap(past: PastWorld, now: WorldMap): WorldMap {
  const land = now.land
  const ownerCell = new Uint8Array(land.cellRegion.length).fill(NONE)
  for (let cell = 0; cell < ownerCell.length; cell++) {
    const r = land.cellRegion[cell]
    if (land.habitable[r] !== 1 || land.hab[cell] === 1) {
      ownerCell[cell] = past.owner[r]
    }
  }
  const front = new Uint8Array(R)
  const devast = new Float32Array(R)
  for (let r = 0; r < R; r++) {
    front[r] = past.marks[r] & MARK.front ? 1 : 0
    devast[r] = past.marks[r] & MARK.devast ? SCAR : 0
  }
  const towns: WorldTown[] = past.towns.map((t, i) => ({ id: i, region: t.region, cell: siteOf(land, t.region), size: t.size, era: t.era, purpose: t.purpose, ruin: t.ruin, capital: t.capital, country: t.ruin ? NONE : past.owner[t.region], diedAt: t.ruin ? past.year : -1 })).filter((t) => t.cell >= 0)
  const counts = pastCounts(past)
  return {
    version: --versions,
    civ: now.civ,
    seed: now.seed,
    era: past.era,
    stage: past.stage,
    land,
    ownerCell,
    colour: now.colour,
    devast,
    front,
    wars: new Set(),
    towns,
    routes: [],
    countries: now.countries,
    cities: [],
    alive: counts.countries,
    living: counts.cities,
    ruins: counts.ruins,
    warList: [],
  }
}

/* Where the look-back globe turns (LB-130 smoke): it faces the past countries, their capitals weighed as much as all their land, leaning a little toward the light, and sways about that side instead of turning round, by as much as keeps every capital well inside the near side (its crown whole). A capital too far north or too far from its land for that gets the turn and sway that keep it furthest inside, facing it alone if need be, so a face never shows its countries' far side. */
export interface PastFacing {
  rot: number
  sway: number
}

const LEAN = 0.35
const SWAYS = [0.6, 0.45, 0.3, 0.15, 0] as const
const SWAY_S = 16
/* How far toward the viewer a capital is kept: well inside the disc, so the crown drawn above it is not cut by the rim; the near-side test below asks only that it be in front. */
const WELL_Z = 0.55
const NEAR_Z = 0.1
const CT = Math.cos(DEFAULT_TILT)
const ST = Math.sin(DEFAULT_TILT)

function lonOf(cell: number, cols: number): number {
  return (((cell % cols) + 0.5) / cols) * TAU - Math.PI
}

function latOf(cell: number, cols: number, rows: number): number {
  return Math.PI / 2 - ((Math.floor(cell / cols) + 0.5) / rows) * Math.PI
}

/* Whether a cell is on the near side of a portrait globe turned by `rot` (the portrait's own projection, at its default tilt). */
function depthOf(cell: number, cols: number, rows: number, rot: number): number {
  const lat = latOf(cell, cols, rows)
  return -Math.sin(lat) * ST + Math.cos(lat) * Math.sin(lonOf(cell, cols) - rot) * CT
}

export function nearSide(cell: number, cols: number, rows: number, rot: number): boolean {
  return depthOf(cell, cols, rows, rot) > NEAR_Z
}

function meanLon(cells: readonly number[], weights: readonly number[], cols: number): number {
  let s = 0
  let c = 0
  cells.forEach((cell, k) => {
    s += weights[k] * Math.sin(lonOf(cell, cols))
    c += weights[k] * Math.cos(lonOf(cell, cols))
  })
  return s === 0 && c === 0 ? 0 : Math.atan2(s, c)
}

export function pastFacing(map: WorldMap): PastFacing {
  const { cols, rows } = map.land
  let s = 0
  let c = 0
  let land = 0
  for (let cell = 0; cell < map.ownerCell.length; cell++) {
    if (map.ownerCell[cell] !== NONE) {
      const w = Math.cos(latOf(cell, cols, rows))
      const lon = lonOf(cell, cols)
      s += w * Math.sin(lon)
      c += w * Math.cos(lon)
      land += w
    }
  }
  const capitals = map.towns.filter((t) => t.capital && !t.ruin).map((t) => t.cell)
  const each = capitals.length === 0 ? 0 : Math.max(land, 1) / capitals.length
  for (const cell of capitals) {
    s += each * Math.sin(lonOf(cell, cols))
    c += each * Math.cos(lonOf(cell, cols))
  }
  const centres = [s === 0 && c === 0 ? 0 : Math.atan2(s, c)]
  if (capitals.length > 0) {
    centres.push(meanLon(capitals, capitals.map(() => 1), cols))
  }
  let best: PastFacing = { rot: centres[0] - Math.PI / 2, sway: 0 }
  let bestZ = -Infinity
  for (const centre of centres) {
    for (const lean of [LEAN, 0]) {
      const rot = centre - Math.PI / 2 - lean
      for (const sway of SWAYS) {
        const z = Math.min(Infinity, ...capitals.map((cell) => Math.min(depthOf(cell, cols, rows, rot - sway), depthOf(cell, cols, rows, rot + sway))))
        if (z >= WELL_Z) {
          return { rot, sway }
        }
        if (z > bestZ + 1e-9) {
          bestZ = z
          best = { rot, sway }
        }
      }
    }
  }
  return best
}

/* The facing's turn at a wall-clock time in ms. */
export function pastSpin(face: PastFacing, ms: number): number {
  return face.rot + face.sway * Math.sin((ms / 1000 / SWAY_S) * TAU)
}
