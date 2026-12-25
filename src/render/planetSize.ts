import { ringSpecFor } from '../surface/rings'
import { drawnOrbitRadius, orbitGapWorld, type PlanetSpec, type SystemSpec } from '../systems'
import { bodyRadiusPx, lodGrow, Z0 } from './closeup'
import { moonBoundPx, moonWorldOrbitsPx, planetRadiusPx } from './planetGeometry'
import { CAP_HALVINGS, GROW, HOLD_END_ZOOM, PATH_BEARINGS, PATH_CLEAR_PX, RING_CLASS, RING_CLASS_OTHER, STAR_CLEAR_PX } from './planetSize.constants'

const TAU = 2 * Math.PI

/* What a system's sizes are worked out from, by place in its planets: each world's size at Z0, the room to its nearest neighbour's path and its nearest approach to the star in world units, the largest size its moons allow; and the sizes at the zoom last asked for. */
interface SizeTable {
  base: Float64Array
  room: Float64Array
  near: Float64Array
  moonCap: Float64Array
  zoom: number
  px: Float64Array
}

type Planets = Pick<SystemSpec, 'planets'>

const tables = new WeakMap<readonly PlanetSpec[], SizeTable>()

/* A world's path as its distance from the star at PATH_BEARINGS bearings. */
function pathOf(p: PlanetSpec): Float64Array {
  const path = new Float64Array(PATH_BEARINGS)
  for (let k = 0; k < PATH_BEARINGS; k++) {
    path[k] = drawnOrbitRadius((p.x * (1 - p.e * p.e)) / (1 + p.e * Math.cos((TAU * k) / PATH_BEARINGS - p.omega)))
  }
  return path
}

function pathGap(p: Float64Array, q: Float64Array): number {
  let gap = Infinity
  for (let k = 0; k < PATH_BEARINGS; k++) {
    gap = Math.min(gap, Math.abs(p[k] - q[k]))
  }
  return gap
}

/* The largest a planet may be drawn, up to GROW times its own size, with its moons still where that size has them: no path newly out to a neighbour's orbit, none newly inside its ring. */
function moonCapOf(system: Planets, planet: PlanetSpec, own: number): number {
  if (planet.moons.length === 0) {
    return Infinity
  }
  /* The bound and the gap are read off the planets alone. */
  const spec = system as SystemSpec
  const bound = moonBoundPx(spec, planet.index, Z0)
  const reach = system.planets.some((q) => q.index !== planet.index && q.wide !== true) ? orbitGapWorld(spec, planet.index) * Z0 : Infinity
  const ring = ringSpecFor(planet, RING_CLASS[planet.composition] ?? RING_CLASS_OTHER)
  const atOwn = moonWorldOrbitsPx(own, planet, bound, [])
  const paths: number[] = []
  const strays = (size: number): boolean =>
    moonWorldOrbitsPx(size, planet, bound, paths).some((path, j) => (path >= reach && atOwn[j] < reach) || (ring !== null && path < ring.outer * size && atOwn[j] >= ring.outer * own))
  let kept = own
  let lost = GROW * own
  if (!strays(lost)) {
    return Infinity
  }
  for (let k = 0; k < CAP_HALVINGS; k++) {
    const mid = (kept + lost) / 2
    if (strays(mid)) {
      lost = mid
    } else {
      kept = mid
    }
  }
  return kept
}

function tableOf(system: Planets): SizeTable {
  const { planets } = system
  const held = tables.get(planets)
  if (held !== undefined) {
    return held
  }
  const n = planets.length
  const table: SizeTable = { base: new Float64Array(n), room: new Float64Array(n).fill(Infinity), near: new Float64Array(n), moonCap: new Float64Array(n), zoom: Number.NaN, px: new Float64Array(n) }
  const paths = planets.map(pathOf)
  planets.forEach((p, i) => {
    table.base[i] = planetRadiusPx(p.radiusEarth)
    /* A wide giant is clear of its star at any zoom that shows it, and a late swell would overtake its moons. */
    table.near[i] = p.wide === true ? Infinity : drawnOrbitRadius(p.x * (1 - p.e))
    table.moonCap[i] = moonCapOf(system, p, table.base[i])
    for (let j = 0; j < i; j++) {
      const gap = pathGap(paths[i], paths[j])
      table.room[i] = Math.min(table.room[i], gap)
      table.room[j] = Math.min(table.room[j], gap)
    }
  })
  tables.set(planets, table)
  return table
}

/* Each world is drawn GROW times its size at Z0 as far as its room and its moons allow, never under its own size at the zoom and never past a world that is truly larger. Every term only rises with the zoom, so no world shrinks on the way in. */
function fill(table: SizeTable, zoom: number): void {
  const { base, room, near, moonCap, px } = table
  const own = lodGrow(zoom)
  const starClear = STAR_CLEAR_PX * own
  for (let i = 0; i < base.length; i++) {
    let size = GROW * base[i]
    for (let j = 0; j < base.length; j++) {
      if (base[j] >= base[i]) {
        size = Math.min(size, Math.max(own * base[j], Math.min(room[j] * zoom - PATH_CLEAR_PX, near[j] * zoom - starClear, moonCap[j])))
      }
    }
    px[i] = Math.max(own * base[i], size)
  }
  table.zoom = zoom
}

/* The radius a planet is drawn at, on the map and in the close-up alike, in art pixels: the one size its picture, its rings and moons, its marks and tags, the craft that reach it and the pointer all go by. `system` is its whole system, worlds that are gone or not yet made included, so the size does not change with who is present. */
export function drawnPlanetPx(system: Planets, planet: Pick<PlanetSpec, 'index' | 'radiusEarth'>, zoom: number): number {
  const base = planetRadiusPx(planet.radiusEarth)
  if (zoom >= HOLD_END_ZOOM || system.planets[planet.index]?.radiusEarth !== planet.radiusEarth) {
    return bodyRadiusPx(base, zoom)
  }
  const table = tableOf(system)
  if (table.zoom !== zoom) {
    fill(table, zoom)
  }
  return table.px[planet.index]
}
